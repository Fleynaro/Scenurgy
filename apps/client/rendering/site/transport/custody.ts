import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Scene } from "@babylonjs/core/scene";
import type { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import type { Vec2, Vec3 } from "@scenurgy/contracts";
import { createSolidRayQuery } from "../../../physics/physical-ray";
import { siteWalker } from "../native-ground";
import { RoadTurnScene, roadTurnLens, roadVisibility, standbyMesh } from "./turn";
import { canonicalHash, parseDurableId, type DurableId } from "@scenurgy/contracts";
import { DetailResidency, type DetailUnit, type DetailLease } from "@scenurgy/generation";
import { siteFrame } from "@scenurgy/settlement-pack/specialists";
import { siteRoot, type Cell, type SiteBatch } from "@scenurgy/settlement-pack";
import { fitFrontierBlocks } from "@scenurgy/settlement-pack/frontier";
import { frontierPacketBytes, geometryBytes, siteOutputBytes } from "../../../compute/site/packet";
import { upload } from "../batch-upload";
import { frontierBasis } from "../frontier-basis";
import {
  frontierContacts,
  prepareFrontierSolids,
  roadStageCurrent,
  type FrontierSolids,
} from "../frontier-contact";
import { surveyContactBytes } from "../native-ground";
import { needsSectionMask } from "../signed-sections";
import { anchoredDisplay, type SignedRoadAnchor } from "./anchor";
import { takeHiddenSeed, type RoadDisplayHost } from "./display";
import { applied, copyDraw, sameDraw, type DisplayRow } from "./display-streams";
import { signedWindowCentre } from "./window";
import { cost, charge, type Cost } from "./custody-bytes";

const blockBytes = 3 * 1024 * 1024;

/** @param host - Existing finite actor and materials.
 * @param at - Exact fixed-basis placement. @param owned - Rollback bag.
 * @param batch - Charged stream; no modification of already drawn data.
 * @returns Hidden upload, not registered for scene inspection. */
function place(host: RoadDisplayHost, at: Cell, owned: Mesh[], batch: SiteBatch): DisplayRow {
  const finish = host.finishes.get(batch.material);
  if (!finish || finish.getScene() !== host.scene) throw Error("Missing road finish");
  const mesh = standbyMesh(host.scene, "standby:" + batch.material);
  owned.push(mesh);
  mesh.setEnabled(false);
  mesh.position.set(at[0], 0, at[1]);
  upload(mesh, batch, finish);
  return Object.freeze({ mesh, batch, finish });
}

/** @param host - Original retained view. @param offset - Exact optical placement.
 * @param rows - Disabled, positioned meshes. @param reference - Untouched inputs.
 * @returns True at an explicit barrier only, including after native callbacks. */
function matches(
  host: RoadDisplayHost,
  offset: Cell,
  rows: readonly DisplayRow[],
  reference: readonly SiteBatch[],
) {
  return (
    rows.length === reference.length &&
    rows.every((row, i) => {
      const expected = reference[i];
      return (
        expected &&
        !host.batches.has(row.mesh) &&
        host.finishes.get(row.batch.material) === row.finish &&
        sameDraw(row.batch, expected) &&
        applied(row, host.scene, roadVisibility(row.mesh, false), offset)
      );
    })
  );
}

interface PaidPage {
  readonly rows: readonly DisplayRow[];
  readonly solids: FrontierSolids;
  readonly cost: Cost;
  valid(): boolean;
  dispose(): void;
}

/** @param host - One live original survey. @param anchor - Its paired issuance.
 * @param signal - Opening operation, not subsequent resource lifetime.
 * @param retainedLimit - Original plus existing actor and complete standby.
 * @param pageLimit - One independent page allowance.
 * @returns Fixed basis, one surveyed copy and a scoped producer. The sole
 * nomination already owns C's worker answer; reuse it and the same verified
 * reader instead of retaining another snapshot or issuing a second request. */
async function prepareRoadPages(
  host: RoadDisplayHost,
  anchor: SignedRoadAnchor,
  signal: AbortSignal,
  retainedLimit: number,
  pageLimit: number,
) {
  const { native, original, plan } = host;
  const { field, cell } = anchor;
  const finite = surveyContactBytes(host.local);
  if (!finite || retainedLimit > siteOutputBytes || pageLimit > blockBytes)
    throw Error("Unavailable road allowance");
  const uncut = original.batches.filter((batch) => !needsSectionMask(batch));
  const extra = finite + geometryBytes(uncut);
  const seed = await takeHiddenSeed(host, anchor, signal, {
    retained: retainedLimit - extra,
    signed: pageLimit,
  });
  const { base, page, masks, geometry, read } = seed;
  const origin = frontierBasis(plan, cell).origin;
  const owned: Mesh[] = [];
  const dispose = () => {
    for (const mesh of owned.splice(0)) mesh.dispose(true, false);
    seed.dispose();
  };
  try {
    signal.throwIfAborted();
    const offset: Cell = [-origin[0], -origin[1]];
    const bytes = geometryBytes(original.batches);
    const cuts = masks.reduce((n, m) => n + m.batch.indices.byteLength, 0);
    const retained = cost(2 * bytes + cuts, finite + base.bytes, bytes, 128, 0);
    const nominated = charge(geometry, page);
    if (
      retained.bytes !== seed.retainedBytes + extra ||
      retained.bytes > retainedLimit ||
      base.bytes !== 2 * finite ||
      nominated.bytes !== seed.signedBytes ||
      nominated.bytes > pageLimit
    )
      throw Error("Mismatched road allowance");
    const placed = uncut.map((batch) => place(host, offset, owned, copyDraw(batch)));
    const valid = () => seed.verify() && matches(host, offset, placed, uncut);
    if (!valid()) throw Error("Stale retained road placement");
    const first: PaidPage = { rows: seed.rows, solids: page, cost: nominated, valid, dispose };
    const check = (lease: AbortSignal) => {
      lease.throwIfAborted();
      if (!seed.live()) throw Error("Expired road custody");
    };

    /** @param at - One signed cell from the private descriptor map.
     * @param lease - Its own reservation, never a borrower's abort signal.
     * @returns A worker page with a separate, capped host-side witness. */
    async function load(at: Cell, lease: AbortSignal): Promise<PaidPage> {
      check(lease);
      if (at[0] === cell[0] && at[1] === cell[1]) return first;
      const { origin: peer, shift } = frontierBasis(plan, at);
      const delta: Cell = [peer[0] - origin[0], peer[1] - origin[1]];
      if (shift.some(Boolean) || delta.some((m) => Math.fround(m) !== m))
        throw Error("Unrepresented road phase");
      const response = (await read(at, lease)).geometry;
      check(lease);
      const draw = response?.batches ?? [];
      const input = frontierPacketBytes(response) + (response ? 128 : 16);
      // Fit the independent reference BEFORE allocating a single contact
      // duplicate. Header-only cells still have a real worker receipt.
      const expected = fitFrontierBlocks(field, [at], pageLimit - input, lease)?.[0];
      if (!expected || !!expected.geometry !== !!response) throw Error("Missing road witness");
      const reference = expected.geometry?.batches ?? [];
      if (
        draw.length !== reference.length ||
        !draw.every((b, i) => {
          const row = reference[i];
          return row && sameDraw(b, row);
        })
      )
        throw Error("Inexact signed worker page");
      const solids = await prepareFrontierSolids(
        native,
        field,
        response,
        lease,
        at,
        undefined,
        pageLimit - input - geometryBytes(reference),
        anchor,
      );
      const uploads: Mesh[] = [];
      const release = () => {
        for (const mesh of uploads.splice(0)) mesh.dispose(true, false);
        solids.dispose();
      };
      try {
        check(lease);
        const measured = charge(response, solids);
        if (
          solids.roadBatches ||
          !solids.armsCovered ||
          measured.bytes > pageLimit ||
          (field.growth?.at(at) && !solids.witness)
        )
          throw Error("Incomplete road peer");
        const drawn = draw.map((b) => place(host, delta, uploads, b));
        const current = () =>
          roadStageCurrent(solids, native, anchor) && matches(host, delta, drawn, reference);
        check(lease);
        if (!current()) throw Error("Stale road peer");
        return { rows: drawn, solids, cost: measured, valid: current, dispose: release };
      } catch (error) {
        release();
        throw error;
      }
    }
    return { base, retained, load, dispose, origin, fixed: [...masks, ...placed] };
  } catch (error) {
    dispose();
    throw error;
  }
}

// One finite display and one virtual backend are exclusive for this scope.
// A second owner cannot evade the two-window cap while the first is idle.
const held = new WeakSet<Scene>();
interface Window {
  readonly centre: Cell;
  readonly lease: DetailLease<PaidPage>;
  readonly pages: PaidPage[];
}
type Physical = ReturnType<typeof frontierContacts>;
type Review = NonNullable<ReturnType<NonNullable<Physical["paired"]>["prepare"]>>;

/** @param host - Exact live survey, including its original contact owner.
 * @param anchor - Paired recovery, not an address or a recipe alone.
 * @param target - Only this one axial step. No rolling prefetch or parking.
 * @param signal - Opening demand only; a returned custody has its own lifetime.
 * @param limits - Optional lower ceilings; never a loan between pages.
 * @returns The first hidden window and a single adjacent preparation slot.
 * No lease, controller, draw or admission capability escapes this owner. */
export async function prepareRoadCustody(
  host: RoadDisplayHost,
  anchor: SignedRoadAnchor,
  target: Cell,
  signal: AbortSignal,
  limits: { readonly retained?: number; readonly page?: number } = {},
) {
  return (await own(host, anchor, target, signal, limits)).custody;
}

/** @param host - Same real finite view required by the hidden preparation.
 * @param anchor - Live paired nomination. @param target - Sole permitted neighbour.
 * @param signal - Initial operation only. @param shadow - Actual private map.
 * @returns A bounded turn owner. Never expose leases, journal, field,
 * mutable draw tables, native body map, controller or promotion callback. */
export async function openRoadTurns(
  host: RoadDisplayHost,
  anchor: SignedRoadAnchor,
  target: Cell,
  signal: AbortSignal,
  shadow: RenderTargetTexture,
) {
  const result = await own(host, anchor, target, signal, {}, shadow);
  if (!result.turn) {
    await result.custody.close();
    throw Error("No road turn");
  }
  return result.turn;
}

async function own(
  host: RoadDisplayHost,
  anchor: SignedRoadAnchor,
  target: Cell,
  signal: AbortSignal,
  limits: { readonly retained?: number; readonly page?: number },
  shadow?: RenderTargetTexture,
) {
  signal.throwIfAborted();
  const { scene, native, journal, kit, pool, local } = host;
  const { cell, field } = anchor;
  const next: Cell = Object.freeze([target[0], target[1]] as const);
  const head = journal.head(),
    view = journal.read();
  const owner = view.byType(siteRoot, undefined, 2)[0]?.id;
  const receipt = anchoredDisplay(anchor, journal, kit, host);
  const original = host.original;
  const engine = native.getPhysicsEngine();
  const ceiling = limits.page ?? blockBytes;
  if (
    !pool ||
    !receipt ||
    !owner ||
    !(engine instanceof PhysicsEngine) ||
    !signedWindowCentre(target) ||
    Math.abs(next[0] - cell[0]) + Math.abs(next[1] - cell[1]) !== 1 ||
    held.has(scene) ||
    held.has(native) ||
    !Number.isSafeInteger(ceiling) ||
    ceiling <= 0 ||
    ceiling > blockBytes
  )
    throw Error("Unavailable paired road custody");
  const backend = engine;
  held.add(scene);
  held.add(native);
  let closed = false,
    preparing = false,
    locked = false;
  let first: Window | undefined, second: Window | undefined;
  let mounted: { window: Window; trial: Review } | undefined;
  let physics: Physical | undefined;
  let lens: ReturnType<typeof roadTurnLens> | undefined;
  let store: Awaited<ReturnType<typeof prepareRoadPages>> | undefined;
  let finishing: Promise<boolean> | undefined;

  // Pure domain check for the lower physical owner. No expensive draw scan
  // in the native ray loop, no trial.current() recursion from bank validity.
  const retired = () => closed;
  const live = () =>
    !closed &&
    host.current() &&
    pool === host.pool &&
    scene === host.scene &&
    native === host.native &&
    native.getPhysicsEngine() === backend &&
    host.original === original &&
    host.local === local &&
    journal === host.journal &&
    head === journal.head() &&
    view === journal.read() &&
    kit === host.kit &&
    kit.stock === host.stock &&
    host.catalog === kit.metadata.lock &&
    anchoredDisplay(anchor, journal, kit, host) === receipt &&
    !closed;

  const descriptors = new Map<DurableId, { cell: Cell; unit: DetailUnit }>();
  const costs = new Set<Cost>();
  const residency = new DetailResidency<PaidPage>(
    {
      lookup: (id) => descriptors.get(id)?.unit,
      async load(unit, token) {
        const entry = descriptors.get(unit.id);
        if (!entry || unit.recipe !== entry.unit.recipe || !store || !live())
          throw Error("Stale road demand");
        const value = await store.load(entry.cell, token);
        costs.add(value.cost);
        return { value, bytes: value.cost.bytes };
      },
      dispose({ value }) {
        value.dispose();
        costs.delete(value.cost);
      },
      observe: () =>
        host.telemetry.observe("generation.detail.prepare", host.telemetry.extract(host.trace)),
    },
    {
      maxUnits: 30,
      maxRunning: 1,
      maxReads: 25,
      maxLeases: 2,
      maxBytes: 30 * ceiling,
    },
  );

  /** A synchronous guard spans reentrant validators and real Havok calls.
   * @param fn - Owner operation. @returns No permit on concurrent entry. */
  function inspect<T>(fn: () => T) {
    if (closed || locked || physics?.paired?.quarantine) return;
    locked = true;
    try {
      return fn();
    } finally {
      locked = false;
    }
  }

  /** @param window - Charged holder. @returns A complete off-list display
   * in its exact basis, with the right number of distinct cells. */
  function intact(window: Window) {
    return live() && window.lease.isReady() && window.pages.every((page) => page.valid()) && live();
  }

  /** @returns Whether every body still belongs to the private prospect.
   * A disappeared public row does not overrule a P1 quarantine. */
  function nativeIntact() {
    if (mounted && !mounted.trial.current()) mounted = undefined;
    if (lens?.selected()) return !physics?.paired?.quarantine && !!physics?.ready;
    return !physics?.paired?.quarantine && (!!mounted || backend.getBodies().length === 0);
  }

  /** @param window - Existing paid demand.
   * @returns Observations only. Every full display check is at an explicit
   * barrier, including after a reentrant native observer can touch a mesh. */
  function snapshot(window: Window) {
    const { centre, pages } = window;
    return Object.freeze({
      centre,
      units: Object.freeze(
        pages.map(({ cost, solids }) => Object.freeze({ cell: solids.cell, cost })),
      ),
      current: () => inspect(() => intact(window) && nativeIntact()) ?? false,
      review: () =>
        inspect(() => {
          if (preparing || mounted || !intact(window)) return;
          const trial = physics?.paired?.prepare(
            centre,
            pages.map((p) => p.solids),
          );
          if (!trial) return;
          const own = { window, trial };
          mounted = own;
          const drop = () => {
            if (mounted !== own) return false;
            mounted = undefined;
            return trial.discard();
          };
          const verify = () => {
            if (mounted !== own) return false;
            try {
              if (intact(window) && trial.current() && !closed) return true;
            } catch {
              // A host validation exception is not evidence of continued custody.
            }
            drop();
            return false;
          };
          if (!verify()) return;
          return Object.freeze({
            pose: trial.pose,
            bodies: trial.bodies,
            origin: trial.origin,
            current: () => inspect(verify) ?? false,
            discard: () => inspect(drop) ?? false,
          });
        }),
    });
  }

  /** @param centre - Fixed, already checked origin. @param demand - Caller
   * request only. @returns Exactly one lease; abort retires this borrower,
   * not the per-unit signals of shared pages. */
  async function acquire(centre: Cell, demand: AbortSignal) {
    demand.throwIfAborted();
    if (!live()) throw Error("Retired road demand");
    const arrival = centre === next;
    const refs: DetailUnit[] = [];
    for (let z = -2; z <= 2; z++)
      for (let x = -2; x <= 2; x++) {
        const item = descriptors.get(key([centre[0] + x, centre[1] + z]));
        if (!item) throw Error("Missing road descriptor");
        refs.push(item.unit);
      }
    const request = residency.acquire(refs, "required");
    if (request.kind !== "Leased") throw Error(request.reason);
    const { lease } = request;
    const release = () => {
      lease.release();
    };
    demand.addEventListener("abort", release, { once: true });
    try {
      if ((await lease.ready) !== "Ready") throw Error("Incomplete road demand");
      const pages = refs.map((ref) => {
        const p = lease.read(ref);
        if (!p || !p.solids.cell || key(p.solids.cell) !== ref.id) throw Error("Foreign road page");
        return p;
      });
      const ready = { centre, pages, lease };
      if (
        new Set(pages).size !== 25 ||
        !intact(ready) ||
        (arrival &&
          (!first ||
            pages.filter((p) => first?.pages.includes(p)).length !== 20 ||
            costs.size !== 30 ||
            !intact(first))) ||
        !nativeIntact()
      )
        throw Error("Failed paired road barrier");
      demand.throwIfAborted();
      return ready;
    } catch (error) {
      release();
      throw error;
    } finally {
      demand.removeEventListener("abort", release);
    }
  }

  /** No resource may be released under a native call, including when an
   * observer closes us. A failed body removal holds both leases until the
   * actual backend is gone. @returns False while pinned; retry after teardown. */
  function close(): Promise<boolean> {
    closed = true;
    return (finishing ??= Promise.resolve().then(async () => {
      mounted = undefined;
      lens?.close();
      physics?.dispose();
      if (physics?.paired?.quarantine && !native.isDisposed) {
        finishing = undefined;
        return false;
      }
      await residency.close();
      store?.dispose();
      store = physics = undefined;
      if (first) first.pages.length = 0;
      if (second) second.pages.length = 0;
      first = second = undefined;
      held.delete(scene);
      held.delete(native);
      return true;
    }));
  }

  /** The private adapter owns both leases. A second reservation reads
   * through the overlap; it cannot acquire the same cook via another host. */
  function turns(
    optical: ReturnType<typeof roadTurnLens>,
    pages: Awaited<ReturnType<typeof prepareRoadPages>>,
    contact: Physical,
    surveyed: Window,
    stats: () => {
      readonly chargedBytes: number;
      readonly pendingTeardown: number;
      readonly units: number;
      readonly leases: number;
    },
  ) {
    const basis = pages.origin;
    let ticket: object | undefined;
    const selected = () => {
      if (!live() || closed) return;
      const row = contact.ready;
      const id = optical.selected();
      if (id && !row) return;
      const ground = row?.ground ?? local;
      const pose = ground.controller.snapshot();
      const domain = ground.current();
      if (
        !pose ||
        !domain.covered ||
        pose.frame !== domain.frame ||
        pose.epoch !== domain.epoch ||
        pose.tick > domain.tick ||
        (id && domain.epoch !== id.epoch) ||
        optical.selected() !== id ||
        retired()
      )
        return;
      const origin = row?.origin ?? ([0, 0] as const);
      const offset = row ? basis : ([0, 0] as const);
      return { id, row, pose, domain, ground, offset, origin };
    };

    /** @param demand - One offer only; cannot revoke an elected handle.
     * @returns The newest attempt's single-use synchronous barrier.
     * Staging may yield, but the definitive carry is measured at election,
     * not when the worker started or when its arrays arrived. */
    async function request(demand: AbortSignal) {
      demand.throwIfAborted();
      const previous = optical.selected();
      if (
        closed ||
        locked ||
        preparing ||
        contact.paired?.quarantine ||
        !optical.idle() ||
        (previous && previous.epoch !== 1)
      )
        throw Error("Unavailable road turn");
      const attempt = {};
      ticket = attempt;
      if (previous && !second) {
        preparing = true;
        let candidate: Window | undefined;
        try {
          candidate = await acquire(next, demand);
          demand.throwIfAborted();
          if (retired() || previous !== optical.selected()) throw Error("Retired road turn");
          second = candidate;
        } catch (error) {
          candidate?.lease.release();
          throw error;
        } finally {
          preparing = false;
        }
      }
      const window = previous ? second : surveyed;
      if (!window || !intact(window)) throw Error("Unmeasured road turn");
      return Object.freeze({
        elect: () =>
          inspect(() => {
            if (ticket !== attempt || !optical.idle() || previous !== optical.selected())
              return false;
            ticket = undefined;
            // A synchronous host validator may cancel this attempt.
            const wanted = () => !demand.aborted;
            const verify = () =>
              wanted() &&
              intact(surveyed) &&
              (window === surveyed || intact(window)) &&
              previous === optical.selected() &&
              !retired() &&
              wanted()
                ? demand
                : undefined;
            if (!verify()) return false;
            const rows = [...pages.fixed, ...window.pages.flatMap((p) => p.rows)];
            try {
              return optical.stage(rows, verify, () =>
                contact.admit(
                  window.centre,
                  window.pages.map((p) => p.solids),
                ),
              );
            } catch {
              // Only the election reaches native publication. A failed
              // setEnabled observer can leave its local bit set, but not
              // transfer effective membership to that candidate.
              return false;
            }
          }) ?? false,
      });
    }
    return Object.freeze({
      request,
      stats,
      close,
      accepts: optical.accepts,
      inspect: optical.inspect,
      /** Detached in both coordinate systems; never move the original
       * walker, nor expose the new one, to synchronize a camera. */
      sample() {
        const state = selected();
        if (!state) return;
        const { pose, domain, origin, offset, id } = state;
        const [x, y, z] = pose.centre;
        return {
          turn: id?.epoch ?? 0,
          painted: optical.painted(),
          frozen: optical.frozen(),
          tick: domain.tick,
          support: pose.support,
          logical: [x + origin[0], y, z + origin[1]] as const,
          local: [x + (origin[0] - offset[0]), y, z + (origin[1] - offset[1])] as const,
        };
      },
      /** Explicit physical query in the same optical coordinates as inspect.
       * A real read uses the selected owner table, never the caller's IDs. */
      ray(from: Vec3, to: Vec3) {
        const state = selected();
        if (!state) return;
        const { row, ground, domain, origin, offset } = state;
        const map = ([x, y, z]: Vec3): Vec3 => [
          x + (offset[0] - origin[0]),
          y,
          z + (offset[1] - origin[1]),
        ];
        const cast = createSolidRayQuery(
          row ? native : scene,
          () => ground.current(),
          512,
          siteWalker.endpointError,
        );
        return cast({
          frame: domain.frame,
          tick: domain.tick,
          epoch: domain.epoch,
          from: map(from),
          to: map(to),
        });
      },
      /** Movement only between completed draws, never from a callback
       * during admission, shadow rendering or interrupted retirement. */
      advance(axes?: Vec2) {
        return inspect(() => {
          if (!optical.idle()) return;
          const state = selected();
          if (!state) return;
          state.ground.advance();
          if (axes) return state.ground.controller.step(state.ground.current(), axes);
          return;
        });
      },
    });
  }

  const key = (at: Cell) => parseDurableId(["road", ...at].join(":"), "/road/cell");
  try {
    // Predeclare this closed 5x6 union only. Digest identities partition
    // the in-memory scheduler; they never mint a World grant.
    for (const [u, v] of [cell, next]) {
      for (let z = -2; z <= 2; z++)
        for (let x = -2; x <= 2; x++) {
          const at: Cell = Object.freeze([u + x, v + z] as const),
            id = key(at);
          if (descriptors.has(id)) continue;
          const recipe = await canonicalHash([
            head.world,
            head.timeline,
            head.catalog,
            head.revision,
            owner,
            siteFrame,
            anchor.witness,
            cell,
            at,
          ]);
          signal.throwIfAborted();
          if (!live()) throw Error("Expired road description");
          descriptors.set(id, {
            cell: at,
            unit: { id, owner, frame: siteFrame, recipe, maxBytes: ceiling, requires: [] },
          });
        }
    }
    store = await prepareRoadPages(
      host,
      anchor,
      signal,
      limits.retained ?? siteOutputBytes,
      ceiling,
    );
    const { base, retained } = store;
    if (!shadow) physics = frontierContacts(native, field, base, live, local, anchor);
    first = await acquire(cell, signal);
    signal.throwIfAborted();
    if (shadow) {
      if (!(scene instanceof RoadTurnScene)) throw Error("Private road scene required");
      lens = roadTurnLens(
        scene,
        shadow,
        host.batches,
        () => live() && (lens?.selected() ? !!physics?.ready : !!local.current().covered),
        (id) => physics?.paired?.rendered(id) ?? false,
      );
      physics = frontierContacts(native, field, base, live, local, anchor, lens.veto);
    }
    if (!live() || !physics?.paired) throw Error("Expired road custody");
    const custody = Object.freeze({
      prior: snapshot(first),
      /** @param demand - One attempt only; after success the handle owns
       * release. A delayed caller abort cannot tear out a mounted input. */
      async adjacent(demand: AbortSignal) {
        if (!first || preparing || second || closed || locked || physics?.paired?.quarantine)
          throw Error("Occupied road custody");
        preparing = true;
        let candidate: Window | undefined;
        try {
          candidate = await acquire(next, demand);
          demand.throwIfAborted();
          if (retired()) throw Error("Retired road custody");
          const incoming = candidate;
          second = incoming;
          return Object.freeze({
            ...snapshot(incoming),
            discard: () =>
              inspect(() => {
                if (second !== incoming || mounted?.window === incoming) return false;
                second = undefined;
                incoming.lease.release();
                incoming.pages.length = 0;
                return true;
              }) ?? false,
          });
        } catch (error) {
          candidate?.lease.release();
          throw error;
        } finally {
          preparing = false;
        }
      },
      /** Exclusive, measured charges. Transfer is a subset of optics.
       * The worker pool ceiling remains independently reserved. */
      stats() {
        const add = (k: keyof Cost) => Array.from(costs).reduce((n, c) => n + c[k], 0);
        const signed = cost(
          add("optics"),
          add("native"),
          add("reference"),
          add("headers"),
          add("transfer"),
        );
        const hold = physics?.paired?.quarantine;
        return Object.freeze({
          ...residency.stats(),
          retained,
          signed,
          transportLimit: pool.byteLimit,
          pendingTeardown: hold?.count ?? 0,
        });
      },
      close,
    });
    const turn = lens && turns(lens, store, physics, first, custody.stats);
    return { custody, turn };
  } catch (error) {
    await close();
    throw error;
  }
}
