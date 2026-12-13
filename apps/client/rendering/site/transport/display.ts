import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { roadVisibility, standbyMesh } from "./turn";
import type { Scene } from "@babylonjs/core/scene";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type {
  Cell,
  SiteBatch,
  SiteGeometry,
  SiteMaterial,
  SitePlan,
  SiteStockRegistry,
} from "@scenurgy/settlement-pack";
import type { WorldJournal } from "@scenurgy/world";
import { siteForLock } from "../../../composition/site-installation";
import { openFrontierReader } from "../../../compute/site";
import { frontierPacketBytes, geometryBytes, siteOutputBytes } from "../../../compute/site/packet";
import { upload } from "../batch-upload";
import { frontierBasis } from "../frontier-basis";
import {
  prepareFrontierSolids,
  roadStageCurrent,
  roadStageDrawsCurrent,
  type FrontierSolids,
} from "../frontier-contact";
import type { SiteFrontierHost } from "../frontier-range";
import { belongsToSurvey, type SiteGround } from "../native-ground";
import { needsSectionMask, signedSections } from "../signed-sections";
import { anchoredDisplay, type SignedRoadAnchor } from "./anchor";
import { signedWindowCentre } from "./window";
import { applied, copyDraw, displayCheck, sameDraw, type DisplayRow } from "./display-streams";

/** An existing finite view, its own supported actor and the already supplied
 * empty regional backend. Never create a parallel live view here. */
export interface RoadDisplayHost
  extends Pick<
    SiteFrontierHost,
    "kit" | "catalog" | "request" | "pool" | "telemetry" | "trace" | "current" | "rasterCuts"
  > {
  readonly journal: WorldJournal;
  readonly plan: SitePlan;
  readonly stock: SiteStockRegistry;
  readonly scene: Scene;
  readonly native: Scene;
  readonly local: SiteGround;
  readonly original: SiteGeometry;
  readonly batches: ReadonlyMap<AbstractMesh, SiteBatch>;
  /** Existing scene-owned finishes. No lazy material or shader side effects. */
  readonly finishes: ReadonlyMap<SiteMaterial, PBRMaterial>;
}

const zero: Cell = [0, 0];
const pageBytes = 3 * 1024 * 1024;
const digestBytes = 64 * 2;

/** @param supplied - Optional host restriction, in bytes. @param maximum -
 * Existing hard limit. @returns An independent page ceiling, never a loan
 * from unused space in the other envelope. */
function cap(supplied: number | undefined, maximum: number) {
  const limit = supplied ?? maximum;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > maximum)
    throw Error("Invalid road display budget");
  return limit;
}

/** @param host - Existing render and physical hosts. @param anchor - Recovered
 * group at the same World head. @param cell - Sole nominated signed address.
 * @returns A current, whole finite display and its independent source hashes. */
function survey(host: RoadDisplayHost, anchor: SignedRoadAnchor, cell: Cell) {
  const { scene, native, local, original, plan, journal, kit, batches, finishes } = host;
  const issued = anchoredDisplay(anchor, journal, kit, host);
  const backend = native.getPhysicsEngine(),
    ground = scene.getPhysicsEngine();
  if (
    !issued ||
    host.rasterCuts ||
    plan.size > 32 ||
    !signedWindowCentre(cell) ||
    cell[0] !== anchor.cell[0] ||
    cell[1] !== anchor.cell[1] ||
    scene === native ||
    scene.getEngine() !== native.getEngine() ||
    !(backend instanceof PhysicsEngine) ||
    !(ground instanceof PhysicsEngine) ||
    backend === ground ||
    !batches.size ||
    batches.size !== original.batches.length ||
    batches.size > 10 ||
    finishes.size > 10 ||
    new Set(finishes.values()).size !== finishes.size
  )
    throw Error("Foreign road display");
  const materials = [...finishes];
  const old: DisplayRow[] = [];
  const unseen = new Set(original.batches);
  for (const [mesh, batch] of batches) {
    const finish = finishes.get(batch.material);
    if (!(mesh instanceof Mesh) || !finish || !unseen.delete(batch))
      throw Error("Foreign retained draw");
    old.push({ mesh, batch, finish });
  }
  // The controller's genuine survey receipt is not sufficient by itself:
  // the displayed scene must also carry its actual active physical owners.
  const current = () => {
    if (
      !host.current() ||
      host.original !== original ||
      host.local !== local ||
      host.scene !== scene ||
      host.native !== native ||
      host.journal !== journal ||
      host.kit !== kit ||
      host.stock !== kit.stock ||
      host.catalog !== kit.metadata.lock ||
      host.batches !== batches ||
      host.finishes !== finishes ||
      host.rasterCuts ||
      batches.size !== old.length ||
      original.batches.length !== old.length ||
      finishes.size !== materials.length ||
      materials.some(([slot, lease]) => finishes.get(slot) !== lease) ||
      anchoredDisplay(anchor, journal, kit, host) !== issued ||
      scene.isDisposed ||
      native.isDisposed ||
      !native.useRightHandedSystem ||
      !scene.useRightHandedSystem ||
      native.getPhysicsEngine() !== backend ||
      scene.getPhysicsEngine() !== ground ||
      !belongsToSurvey(local, plan, original) ||
      !local.controller.snapshot()
    )
      return false;
    const bodies = ground.getBodies();
    const domain = local.current();
    return (
      !!domain.covered &&
      bodies.length > 0 &&
      bodies.every((b) => domain.owners.get(b) !== undefined) &&
      old.every(
        (row) =>
          batches.get(row.mesh) === row.batch &&
          finishes.get(row.batch.material) === row.finish &&
          original.batches.includes(row.batch) &&
          applied(row, scene, roadVisibility(row.mesh, true), zero),
      )
    );
  };
  return { current, old, issued, vacant: () => current() && !backend.getBodies().length };
}

/** Prepare ONLY the nominated page at its own origin. No visibility,
 * membership, masks, contact bodies, controllers or epochs are switched.
 * @param host - Exact finite view. @param anchor - Explicit paired receipt.
 * @param cell - Exact page, not a request for a surrounding halo.
 * @param signal - Pending and prepared lease lifetime.
 * @param limits - Optional smaller independent allowances.
 * @returns Disabled optical standby and unbound twin contact inputs. A
 * successful check grants neither display admission nor physical coverage. */
export async function prepareRoadDisplay(
  host: RoadDisplayHost,
  anchor: SignedRoadAnchor,
  cell: Cell,
  signal: AbortSignal,
  limits: { readonly retained?: number; readonly signed?: number } = {},
) {
  return (await assemble(host, anchor, cell, signal, limits)).standby;
}

/** @param host - Exact finite view. @param anchor - Paired registration.
 * @param signal - Initial request only; no ownership after successful return.
 * @param limits - Remaining allowances already net of the finite placement.
 * @returns An internal disabled seed. The private window owner must check
 * the actual native partition separately from its optical verification. */
export async function takeHiddenSeed(
  host: RoadDisplayHost,
  anchor: SignedRoadAnchor,
  signal: AbortSignal,
  limits: { readonly retained: number; readonly signed: number },
) {
  signal.throwIfAborted();
  const life = new AbortController();
  const cancel = () => {
    life.abort();
  };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const offer = await assemble(host, anchor, anchor.cell, life.signal, limits);
    try {
      signal.throwIfAborted();
      return offer.take();
    } catch (error) {
      offer.standby.dispose();
      throw error;
    }
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

/** @param host - Existing display. @param anchor - One exact journal.
 * @param cell - Nomination. @param signal - Actual holder lifetime.
 * @param limits - Independent ceilings. @returns One unbound stage.
 * The one-way transfer stays private: standalone borrowers can only
 * check a vacant backend; only the window owner receives the reader. */
async function assemble(
  host: RoadDisplayHost,
  anchor: SignedRoadAnchor,
  cell: Cell,
  signal: AbortSignal,
  limits: { readonly retained?: number; readonly signed?: number },
) {
  signal.throwIfAborted();
  const { scene, native, original, plan, batches, finishes, pool } = host;
  if (!pool) throw Error("Unavailable road display compute");
  const { current, old, issued, vacant } = survey(host, anchor, cell);
  const check = () => {
    signal.throwIfAborted();
    if (host.pool !== pool || !vacant()) throw Error("Expired road display");
  };
  check();
  const retainedLimit = cap(limits.retained, siteOutputBytes),
    pageLimit = cap(limits.signed, pageBytes);
  if ((await siteForLock(host.catalog)) !== host.kit) throw Error("Foreign road installation");
  check();
  // Do not yield between measuring exposed arrays and copying them.
  const replaced = old.filter((r) => needsSectionMask(r.batch));
  // One immutable comparison copy per source; a replacement earth mesh
  // has independent buffers AND its draw-local collapsed index array.
  const retainedCost =
    2 * geometryBytes(original.batches) +
    digestBytes +
    geometryBytes(replaced.map((r) => r.batch)) +
    replaced.reduce((sum, r) => sum + r.batch.indices.byteLength, 0);
  if (!replaced.length || retainedCost >= retainedLimit)
    throw Error("Retained road display budget");
  const originalMatches = await displayCheck(original.batches, issued.retained);
  check();
  if (!originalMatches(original.batches)) throw Error("Damaged retained display");
  const read = await openFrontierReader(
    pool,
    host.request,
    anchor.field,
    host.telemetry,
    host.trace,
    host.catalog,
  );
  check();
  const { geometry } = await read(anchor.cell, signal);
  check();
  if (!geometry) throw Error("Missing signed road display");
  const signedCost = frontierPacketBytes(geometry) + geometryBytes(geometry.batches) + digestBytes;
  if (signedCost >= pageLimit) throw Error("Signed road display budget");
  const signedMatches = await displayCheck(geometry.batches, issued.signed);
  check();
  if (!originalMatches(original.batches) || !signedMatches(geometry.batches))
    throw Error("Damaged queued display");
  let base: FrontierSolids | undefined, page: FrontierSolids | undefined;
  let disposed = false;
  const allocated: Mesh[] = [];
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    signal.removeEventListener("abort", dispose);
    for (const mesh of allocated) mesh.dispose(true, false);
    page?.dispose();
    base?.dispose();
  };
  const { origin } = frontierBasis(plan, anchor.cell);
  const offset: Cell = [-origin[0], -origin[1]];
  /** @param batch - Charged display stock. @param cut - Standby earth at
   * the negative signed origin. @returns Fresh disabled row, never in the
   * active pick map. In particular, a failed index upload cannot release
   * the live earth's Babylon buffer. */
  const create = (batch: SiteBatch, cut: boolean): DisplayRow => {
    const finish = finishes.get(batch.material);
    if (!finish || finish.getScene() !== scene) throw Error("Missing road finish");
    const mesh = standbyMesh(scene, "standby:" + batch.material);
    allocated.push(mesh);
    mesh.setEnabled(false);
    if (cut) mesh.position.set(offset[0], 0, offset[1]);
    upload(mesh, batch, finish);
    if (cut) {
      const update = signedSections(mesh, batch);
      if (!update) throw Error("Missing retained section");
      update(true);
    }
    return Object.freeze({ mesh, batch, finish });
  };
  try {
    base = await prepareFrontierSolids(
      native,
      anchor.field,
      original,
      signal,
      undefined,
      undefined,
      retainedLimit - retainedCost,
      anchor,
    );
    check();
    page = await prepareFrontierSolids(
      native,
      anchor.field,
      geometry,
      signal,
      anchor.cell,
      undefined,
      pageLimit - signedCost,
      anchor,
    );
    check();
    const retainedBytes = retainedCost + base.bytes,
      signedBytes = signedCost + page.bytes;
    if (
      !page.roadBatches?.length ||
      !page.armsCovered ||
      retainedBytes > retainedLimit ||
      signedBytes > pageLimit ||
      !originalMatches(original.batches) ||
      !signedMatches(geometry.batches)
    )
      throw Error("Incomplete road display");
    const masks = Object.freeze(
      replaced.map(({ mesh, batch }) =>
        Object.freeze({
          previous: mesh,
          ...create(copyDraw(batch), true),
        }),
      ),
    );
    const rows = Object.freeze(
      [...geometry.batches, ...page.roadBatches].map((b) => create(b, false)),
    );
    check();
    /** @param row - Fresh hidden upload. @param cut - Replacement survey.
     * @returns Its material, active-set exclusion and one exact basis survive. */
    const matches = (row: DisplayRow, cut: boolean) =>
      !batches.has(row.mesh) &&
      finishes.get(row.batch.material) === row.finish &&
      applied(row, scene, roadVisibility(row.mesh, false), cut ? offset : zero, cut);
    // Explicit preparation boundary only. Never scan a multi-MiB owner
    // every input tick, and never infer a window permit from this result.
    let taken = false;
    const live = () => !disposed && !signal.aborted && current();
    const verify = () =>
      live() &&
      !!base &&
      !!page &&
      roadStageCurrent(base, native, anchor) &&
      roadStageDrawsCurrent(page, native, anchor) &&
      originalMatches(original.batches) &&
      signedMatches(geometry.batches) &&
      masks.every((r, i) => {
        const old = replaced[i];
        return old && sameDraw(r.batch, old.batch) && matches(r, true);
      }) &&
      rows.every((r) => matches(r, false));
    const standby = Object.freeze({
      base,
      page,
      masks,
      rows,
      retainedBytes,
      signedBytes,
      verify: () => !taken && vacant() && verify(),
      dispose,
    });
    if (!standby.verify()) throw Error("Road display changed during preparation");
    signal.addEventListener("abort", dispose, { once: true });
    return {
      standby,
      take() {
        if (!standby.verify()) throw Error("Expired road display transfer");
        taken = true;
        // Once transferred, a per-request cancellation must NEVER destroy
        // shapes underneath a tentative bank. The new owner first unwinds
        // the contact trial (or pins it through ambiguous native cleanup).
        signal.removeEventListener("abort", dispose);
        return Object.freeze({ ...standby, verify, live, read, geometry });
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
