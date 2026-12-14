import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import {
  canonicalHash,
  parseDurableId,
  surfaceCellMetres,
  type SurfaceCell,
  type Vec2,
  type Vec3,
} from "@scenurgy/contracts";
import type { GroundViewpoint } from "@scenurgy/player-sdk";
import type {
  Cell,
  SiteBatch,
  SiteGeometry,
  SiteMaterial,
  SitePlan,
  SiteRequest,
  SiteStockRegistry,
} from "@scenurgy/settlement-pack";
import {
  frontierOrigin,
  frontierSide,
  planSiteFrontier,
  siteFrontierVersion,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import type { ComputePool } from "../../compute/compute-pool";
import { openFrontierReader, springPageReader } from "../../compute/site";
import { issuedSpringField } from "../../compute/site/spring-source";
import { fingerprint, frontierDisplayKeyBytes } from "./display-hash";
import { frontierPacketBytes } from "../../compute/site/packet";
import { enableNativePhysics } from "../../physics/native-scene";
import {
  flightCentre,
  flightWindow,
  guardFlight,
  isFlightCentre,
} from "../../terrain/generation/flight-window";
import type { SiteGround } from "./native-ground";
import { stableRoadLead, walkWindow, type ResidentWindow } from "./walk-window";
import type { FlightEye, FlightRange } from "../flight";
import { frontierContacts, prepareFrontierSolids, type FrontierSolids } from "./frontier-contact";
import { planCompanionField, prepareCompanionPage } from "./companion-page";
import type { SiteCompanionProjection } from "../../composition/site/companion-read";
import { rasterBudget } from "./raster-budget";

export interface SiteFrontierHost {
  /** Host-only display opt-in. Not part of the source request or saved World. */
  readonly rasterCuts?: boolean;
  /** Installed independently, never reconstructed from the incoming packet. */
  readonly kit: SiteInstallation;
  readonly catalog: string;
  readonly seed: string;
  readonly request: SiteRequest;
  /** Fallback transport for a self-contained embedding, not a second browser pool. */
  readonly pool?: Pick<ComputePool, "byteLimit" | "submit">;
  /** Optional shared transport for a private page reader. It cannot grant
   * World or native authority. @param signal - Exact activation lifetime. */
  readonly borrowFrontier?: (signal: AbortSignal) => {
    readonly port: Pick<ComputePool, "byteLimit" | "submitDeferred">;
    release(): void;
  };
  readonly telemetry: Telemetry;
  readonly trace: TraceCarrier;
  readonly status: HTMLElement;
  readonly saved?: GroundViewpoint;
  readonly companions?: SiteCompanionProjection;
  /** @returns Whether the exact committed source still owns the display. */
  current(): boolean;
}

interface DisplayHost extends SiteFrontierHost {
  readonly scene: Scene;
  readonly plan: SitePlan;
  readonly stock: SiteStockRegistry;
  readonly original: SiteGeometry;
  readonly retainedCuts?: { readonly bytes: number; readonly added: number };
  readonly batches: Map<AbstractMesh, SiteBatch>;
  /** @param label - Construction finish. @returns Shared PBR material. */
  material(label: SiteMaterial): PBRMaterial;
  /** Upload one existing mesh page. @param mesh - Disabled target. @param batch - Validated page.
   * @param material - Borrowed PBR lease. */
  upload(mesh: Mesh, batch: SiteBatch, material: PBRMaterial): void;
  /** @param origin - Current logical X/Z translation. Omitted when restoring. */
  present(origin?: Cell): void;
}

const frame = parseDurableId("site:frontier", "");
const owner = parseDurableId("site:ground", "");
const same = (a: SurfaceCell | undefined, b: SurfaceCell) => a?.x === b.x && a.z === b.z;
const pair = ({ x, z }: SurfaceCell): Cell => [x, z];
const noOrigin: Cell = [0, 0];
const blockBytes = 3 * 1024 * 1024;
const pause = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => {
      resolve();
    }),
  );

type ReadBlock = Awaited<ReturnType<typeof openFrontierReader>>;

interface Block {
  readonly solids: FrontierSolids;
  readonly signature: string;
  readonly triangles: number;
  readonly raster?: { readonly bytes: number; readonly added: number };
  /** @param centre - Signed activated display block. @param shift - Exact projected block centre. */
  show(centre: SurfaceCell, shift: Cell): void;
  /** Withdraw optical membership before parking, keeping charged buffers only. */
  hide(): void;
  /** @returns Whether every original mesh still owns the verified bytes. */
  verify(): Promise<boolean>;
  /** Release all charged resources, including partially constructed blocks. */
  dispose(): void;
}

/** @param host - Live renderer resources and retained World.
 * @param field - Host-verified continuation. @param native - Private Havok scene.
 * @param read - Worker channel bound to this exact source.
 * @param cell - One signed block in the original survey pitch. @param signal - Lease fence.
 * @param cooperate - Yield between heavy indexed urban contact batches before native cooking.
 * @returns A disabled visual lease with independently prepared contact geometry. */
async function prepare(
  host: DisplayHost,
  field: SiteFrontier,
  native: Scene,
  read: ReadBlock,
  cell: Cell,
  signal: AbortSignal,
  cooperate: boolean,
) {
  const { geometry } = await read(cell, signal);
  signal.throwIfAborted();
  const input = frontierPacketBytes(geometry);
  const remaining = blockBytes - input - frontierDisplayKeyBytes(geometry);
  const companion =
    host.companions && (await prepareCompanionPage(field, cell, geometry, remaining, signal));
  const solids = await prepareFrontierSolids(
    native,
    field,
    geometry,
    signal,
    cell,
    cooperate ? pause : undefined,
    remaining - (companion?.drawBytes ?? 0),
    undefined,
    companion,
  );
  const meshes = new Map<Mesh, SiteBatch>();
  const dispose = () => {
    for (const mesh of meshes.keys()) {
      host.batches.delete(mesh);
      mesh.dispose();
    }
    meshes.clear();
    solids.dispose();
  };
  try {
    const payload = input + solids.bytes + (companion?.drawBytes ?? 0);
    const signature = await fingerprint(geometry);
    signal.throwIfAborted();
    const length = frontierSide * field.plan.cellSize;
    let triangles = 0;
    const sourceBytes = payload + signature.length * 2;
    const cuts = host.rasterCuts
      ? rasterBudget(field.plan, cell, blockBytes - sourceBytes)
      : undefined;
    if (geometry)
      for (const source of geometry.batches) {
        const b = cuts?.project(source) ?? source;
        const mesh = new Mesh("region:" + cell.join(":") + ":" + b.material, host.scene);
        meshes.set(mesh, b);
        mesh.setEnabled(false);
        host.upload(mesh, b, host.material(b.material));
        triangles += b.indices.length / 3;
      }
    for (const b of companion?.display ?? []) {
      const mesh = new Mesh("companion:" + (b.parts[0]?.owner ?? ""), host.scene);
      meshes.set(mesh, b);
      mesh.setEnabled(false);
      host.upload(mesh, b, host.material(b.material));
      triangles += b.indices.length / 3;
    }
    // Retain the original witness for attribution and replay. Only a local
    // parked-lease check sees the second digest of the optional upload.
    const display = cuts?.batches.length ? await fingerprint(cuts) : undefined;
    signal.throwIfAborted();
    const value: Block = {
      solids,
      signature,
      triangles,
      ...(cuts && { raster: { bytes: cuts.bytes, added: cuts.added } }),
      dispose,
      hide() {
        // Custom Babylon pick predicates can bypass eligibility checks.
        // Disabled pages must *also* leave the authoritative draw/pick map.
        for (const mesh of meshes.keys()) {
          host.batches.delete(mesh);
          mesh.setEnabled(false);
        }
      },
      async verify() {
        if (
          (await fingerprint(geometry)) !== signature ||
          (display !== undefined && (await fingerprint(cuts)) !== display) ||
          meshes.size !== (geometry?.batches.length ?? 0) + (companion?.display.length ?? 0) ||
          (companion && !(await companion.verify()))
        )
          return false;
        for (const [mesh, batch] of meshes) {
          if (
            mesh.isDisposed() ||
            mesh.material !== host.material(batch.material) ||
            mesh.getScene() !== host.scene ||
            mesh.isEnabled() ||
            host.batches.has(mesh) ||
            mesh.getIndices() !== batch.indices ||
            mesh.getVerticesData("position") !== batch.positions ||
            mesh.getVerticesData("normal") !== batch.normals ||
            mesh.getVerticesData("color") !== batch.colors
          )
            return false;
        }
        return true;
      },
      show(centre, shift) {
        for (const [mesh, batch] of meshes) {
          host.batches.set(mesh, batch);
          mesh.unfreezeWorldMatrix();
          mesh.position.set(
            (cell[0] - centre.x) * length + shift[0],
            0,
            (cell[1] - centre.z) * length + shift[1],
          );
          mesh.freezeWorldMatrix();
          mesh.setEnabled(true);
        }
      },
    };
    return {
      value,
      bytes: sourceBytes + (cuts?.bytes ?? 0),
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

/** @param value - Optional observer preference, not a region grant.
 * @param witness - Digest of the restored edition, seed, request and retained survey.
 * @param width - Block pitch in metres. @param half - Survey centre offset in metres.
 * @returns The original bookmark only if a complete window can contain this exact eye. */
export function siteFlightBookmark(
  value: GroundViewpoint | undefined,
  witness: string,
  width: number,
  half: number,
): GroundViewpoint | undefined {
  if (!value?.focus || value.frame !== frame || value.witness !== witness) return;
  const {
    focus,
    yaw,
    pitch,
    centre: [x, y, z],
  } = value;
  if (
    !isFlightCentre(focus) ||
    ![x, y, z, yaw, pitch].every(Number.isFinite) ||
    Math.abs(y) > 100000 ||
    Math.abs(yaw) > Math.PI ||
    Math.abs(pitch) > Math.PI / 2
  )
    return;
  const check = guardFlight(focus, [x, z], width, half);
  return x === check[0] && z === check[1] ? value : undefined;
}

const surveyWitness = (catalog: string, seed: string, request: SiteRequest, plan: SitePlan) =>
  canonicalHash([siteFrontierVersion, catalog, seed, request, plan]);

/** Build an observer preference against the same retained survey digest as G.
 * The page is from a successfully checked lot, never an inferred grant. */
export async function regionalFlightBookmark(
  catalog: string,
  seed: string,
  request: SiteRequest,
  plan: SitePlan,
  cell: Cell,
  subject?: Vec3,
): Promise<GroundViewpoint | undefined> {
  const focus = { x: cell[0], z: cell[1] };
  if (!isFlightCentre(focus)) return;
  const witness = await surveyWitness(catalog, seed, request, plan);
  const width = frontierSide * plan.cellSize,
    half = (plan.size * plan.cellSize) / 2;
  // The committed owner is the natural camera target. Keep the bookmark
  // within the existing footprint guard; it is not another signed source.
  if (subject?.every(Number.isFinite)) {
    const [x, y, z] = subject;
    const elevated = siteFlightBookmark(
      {
        frame,
        witness,
        focus,
        centre: [x + 18, y + 18, z - 22],
        yaw: Math.atan2(-18, 22),
        pitch: Math.atan2(-18, Math.hypot(18, 22)),
      },
      witness,
      width,
      half,
    );
    if (elevated) return elevated;
  }
  const [x, z] = frontierOrigin(plan, cell);
  return siteFlightBookmark(
    { frame, witness, focus, centre: [x, 30, z], yaw: Math.PI / 3, pitch: -Math.PI / 5 },
    witness,
    width,
    half,
  );
}

/** @param host - Open World and original retained rendering.
 * @returns A manual signed flight continuation with a recipe-bound camera bookmark.
 * No worker, second physics scene or excess vegetation is requested until explicit G. */
export async function openFrontier(host: DisplayHost) {
  const { telemetry, status, plan } = host,
    parent = telemetry.extract(host.trace);
  const { kit, stock } = host;
  const spring = issuedSpringField(kit, host.catalog, host.request, plan);
  if (spring && kit.stock !== stock) throw Error("Foreign spring stock");
  // The journal can stay current while an individual projection retires.
  // Never rebuild an equal plan: its separate identity does not own the
  // existing native walker. The WeakMap lookup is O(1), not a new solve.
  const live = () => {
    if (!host.current() || (host.companions && !host.companions.current())) return false;
    if (!spring) return true;
    if (host.stock !== stock || host.kit !== kit || host.plan !== plan) return false;
    try {
      return issuedSpringField(kit, host.catalog, host.request, plan) === spring;
    } catch {
      return false;
    }
  };
  const sourceKey = () => surveyWitness(host.catalog, host.seed, host.request, host.plan);
  const witness = await sourceKey();
  if (spring && !live()) throw Error("Retired spring display");
  const width = frontierSide * plan.cellSize,
    half = (plan.size * plan.cellSize) / 2;
  // The shared residency scheduler indexes 64 m surface cells. Convert the survey's
  // physical pitch only for that decision; all geometry and bookmarks remain in metres.
  const toGrid = (x: number, z: number): Vec2 => [
    ((x + half) * surfaceCellMetres) / width,
    ((z + half) * surfaceCellMetres) / width,
  ];
  const validated = (value?: GroundViewpoint) => siteFlightBookmark(value, witness, width, half);
  let saved = validated(host.saved);
  let origin: Cell | undefined;
  // The low station owns one quad towards +X/+Z, so its centre is half a
  // pitch above the boundary. Recompute once per display, not per frame.
  const extent = ([dx, dz]: Cell) => ({
    x: plan.cellSize / 2 + dx,
    z: plan.cellSize / 2 + dz,
    halfWidth: 2.5 * width,
    halfDepth: 2.5 * width,
  });
  let footprint = extent(noOrigin);
  let session = 0;
  let preparing = false,
    staging = false;
  let onFoot = false;
  let draining: Promise<void> | undefined;
  function activate(entry: FlightEye, local?: SiteGround): ResidentWindow {
    if (spring && !live()) throw Error("Retired spring display");
    if (onFoot || (local && (preparing || staging || origin)))
      throw Error("Occupied regional view");
    onFoot = !!local;
    const lookahead = local ? stableRoadLead(width) : undefined;
    const version = ++session;
    preparing = true;
    const life = new AbortController();
    const current = () => version === session && !life.signal.aborted && live();
    const bookmark = local ? undefined : saved;
    const resume = bookmark && {
      position: bookmark.centre,
      yaw: bookmark.yaw,
      pitch: bookmark.pitch,
    };
    const start = resume ?? entry;
    let wanted =
      bookmark?.focus ??
      flightCentre(toGrid(start.position[0], start.position[2]), [
        Math.sin(start.yaw),
        Math.cos(start.yaw),
      ]);
    let visible: SurfaceCell | undefined, problem: string | undefined;
    let stream: ReturnType<typeof flightWindow<Block>> | undefined;
    let physical: ReturnType<typeof frontierContacts> | undefined;
    let retained: FrontierSolids | undefined;
    let nativeScene: Scene | undefined;
    let opening: Promise<void> | undefined;
    let borrowed: ReturnType<NonNullable<SiteFrontierHost["borrowFrontier"]>> | undefined;
    let transportLimit = 0;
    let concurrency: 1 | 3 = 1;
    /** Retire only this scene's transport. Active terrain or another valid
     * reader may still own the realm and its one exact source memo. */
    const releaseLoan = () => {
      const loan = borrowed;
      borrowed = undefined;
      loan?.release();
    };
    let request = 0,
      trips = 0,
      windows = 0;
    const prior = status.dataset.collisionReady;
    // Exclusive counts. Overlap belongs only to the displayed window;
    // worker retirements remain charged even after a rapid reversal.
    const charges = () => {
      if (!stream || !current()) return;
      const stats = stream.stats();
      Object.assign(status.dataset, {
        frontierLoads: String(stats.providerCalls),
        ...(concurrency > 1 && { frontierTrips: String(trips) }),
        ...(local && {
          frontierForecasts: String(stats.forecasts),
          frontierForecastHits: String(stats.forecastHits),
        }),
        frontierBytes: String(stats.residentBytes),
        frontierUnits: String(stats.visibleUnits),
        frontierPending: String(stats.pendingUnits),
        frontierChargedUnits: String(stats.units),
        frontierPeakRunning: String(stats.peakRunning),
        frontierPeakChargedBytes: String(stats.peakChargedBytes),
        // Conservative sum: count the ENTIRE transport budget alongside
        // the page high-water mark, even when those peaks do not coincide.
        frontierReservationCeiling: String(stats.peakChargedBytes + transportLimit),
        frontierParked: String(stats.parkedUnits),
        frontierParkedBytes: String(stats.parkedBytes),
        frontierTurns: String(stats.turns),
        frontierReused: String(stats.resumed),
      });
    };
    const report = (reason: string, detail: string) => {
      charges();
      preparing = staging = false;
      problem = detail;
      status.dataset.frontierRefusal = reason;
      status.dataset.frontierDetail = detail;
      status.dataset.collisionReady = String(
        physical?.ready !== undefined || (!!local && !visible && !!local.current().covered),
      );
    };
    const shift = async () => {
      if (!stream || !current() || problem) return;
      const target = wanted,
        ticket = ++request;
      if (same(visible, target)) {
        stream.retire();
        charges();
        staging = false;
        status.dataset.frontierStage = "active";
        return;
      }
      staging = true;
      Object.assign(status.dataset, {
        frontierStage: "window",
        frontierTarget: [target.x, target.z].join(","),
      });
      const span = telemetry.start(
        "site.frontier.shift",
        { "scenurgy.block.x": target.x, "scenurgy.block.z": target.z },
        parent,
      );
      let outcome: "ok" | "error" | "cancelled" = "cancelled";
      try {
        const result = await stream.shift(target);
        if (!current() || ticket !== request) return;
        if (result !== "Ready") throw Error("Incomplete continuation");
        const stats = stream.stats();
        charges();
        span.setAttribute("scenurgy.frontier.bytes", stats.residentBytes);
        telemetry.log("debug", "site.frontier.published", span);
        outcome = "ok";
      } catch {
        if (current() && ticket === request) {
          outcome = "error";
          report(
            "UnverifiedWindow",
            physical?.rejection ?? "A terrain block could not be verified.",
          );
          releaseLoan();
        }
      } finally {
        telemetry.finish(span, outcome);
      }
    };
    const begin = async () => {
      const span = telemetry.start("site.frontier.open", {}, parent);
      let ok = false;
      let finishOpening: (() => void) | undefined;
      try {
        // A retired contact preparation may still own the native source
        // even before the first signed page is requested. Waiting activations
        // allocate neither another scene nor their own opening reservation.
        if (draining) {
          status.dataset.frontierStage = "draining";
          await draining;
        }
        if (!current()) return;
        opening = new Promise<void>((resolve) => {
          finishOpening = resolve;
        });
        const native = (nativeScene = new Scene(host.scene.getEngine(), { virtual: true }));
        native.useRightHandedSystem = true;
        status.dataset.frontierStage = "survey";
        if (
          host.companions &&
          (spring ||
            host.companions.site.plan !== plan ||
            host.companions.site.request !== host.request)
        )
          throw Error("Foreign signed companion survey");
        const field = host.companions
          ? planCompanionField(host.companions, host.kit)
          : (spring ?? planSiteFrontier(host.request, plan, host.stock, host.kit));
        if (field.kind === "Unresolved") {
          report(field.reason, field.detail);
          return;
        }
        if (local && !field.ports.some((p) => p.kind === "road")) {
          report("NoRoad", "No verified dry road leaves this survey.");
          return;
        }
        // A signed district can have independently realized neighbouring
        // stock pages. Overlap renderer preparations while retaining the
        // single authenticated packet carrier. A pair leaves more of the
        // packet envelope for each dense page; the third producer can
        // prepare the previous receipt while the pair is being built.
        // Empty landscape and
        // private spring spectators preserve their inexpensive serial path.
        const urban =
          !spring && field.growth !== undefined && (field.plan.districts?.length ?? 0) > 1;
        concurrency = local || urban ? 3 : 1;
        status.dataset.frontierStage = "physics";
        if (!(await enableNativePhysics(native, current))) {
          if (current())
            report("MissingNative", "Native contacts are unavailable for this region.");
          return;
        }
        if (!current()) return;
        status.dataset.frontierStage = "source";
        const root = await prepareFrontierSolids(
          native,
          field,
          host.original,
          life.signal,
          undefined,
          pause,
        );
        if (!current()) {
          root.dispose();
          return;
        }
        retained = root;
        // This window owns only its loan, after verification of its native
        // source. Walking still groups at most three due cells on one carrier;
        // its realm-local source stays on the pool's primary worker.
        borrowed = host.borrowFrontier?.(life.signal);
        const channel = spring ? springPageReader(current) : openFrontierReader;
        const transport = borrowed ? { prepareAfterAdmission: borrowed.port } : host.pool;
        transportLimit = borrowed?.port.byteLimit ?? host.pool?.byteLimit ?? 0;
        if (!transport) throw Error("Missing frontier compute loan");
        const [sourceSignature, read] = await Promise.all([
          fingerprint(host.original),
          channel(
            transport,
            host.request,
            field,
            host.telemetry,
            host.trace,
            host.catalog,
            concurrency !== 1
              ? {
                  maxPageBytes: blockBytes,
                  slots: concurrency,
                  ...(urban && !local && { width: 2 as const }),
                  onDispatch: () => {
                    ++trips;
                  },
                }
              : undefined,
            spring ? kit : undefined,
            borrowed ? current : undefined,
          ),
        ]);
        if (!current()) return;
        physical = frontierContacts(native, field, root, current, local);
        const contacts = physical;
        let complete = 0;
        status.dataset.frontierStage = "window";
        stream = flightWindow<Block>({
          frame,
          owner,
          recipe: witness,
          current,
          // Includes charged native input and the dense broadleaf near tier. Both
          // active and incoming windows remain bounded independently of distance.
          cellBytes: blockBytes,
          maxInFlight: concurrency,
          observe: (name) => telemetry.observe(name, parent),
          async load(cell, signal) {
            charges();
            const result = await prepare(host, field, native, read, pair(cell), signal, urban);
            if (current()) status.dataset.frontierPrepared = String(++complete);
            return result;
          },
          turnaround: {
            hide: (block) => {
              block.hide();
            },
            async verify(hidden) {
              charges();
              // This local reuse is narrower than a content-addressed read.
              // No foreign installation, new session or changed recipe can
              // supply a prepared page. The native gate below is unconditional.
              if (
                !current() ||
                host.scene.isDisposed ||
                native.isDisposed ||
                host.kit !== kit ||
                host.stock !== stock ||
                kit.metadata.lock !== host.catalog ||
                kit.stock !== stock ||
                (await sourceKey()) !== witness
              )
                return false;
              const valid = await Promise.all(hidden.map((block) => block.verify()));
              return valid.every(Boolean);
            },
          },
          admit: (centre, tiles, demand) =>
            contacts.admit(
              pair(centre),
              tiles.map((t) => t.solids),
              demand,
            ),
          show(centre, tiles) {
            if (spring && !current()) throw Error("Retired spring window");
            const checked = contacts.ready;
            if (!checked) throw Error("Lost verified regional contact");
            preparing = staging = false;
            status.dataset.frontierStage = "active";
            origin = checked.origin;
            footprint = extent(checked.shift);
            visible = centre;
            lookahead?.reset();
            host.present(origin);
            for (const block of tiles) block.show(centre, checked.shift);
            Object.assign(status.dataset, {
              frontierActive: "true",
              frontierX: String(centre.x),
              frontierZ: String(centre.z),
              frontierWindows: String(++windows),
              frontierBlocks: String(tiles.length),
              frontierRecipe: witness,
              frontierSource: sourceSignature,
              frontierBodies: String(checked.bodies),
              frontierPremises: String(checked.premises),
              frontierDistricts: JSON.stringify(checked.districtOwners),
              frontierResidents: String(plan.districts?.length ?? 0),
              ...(plan.feeders && { frontierApproaches: String(plan.feeders.length) }),
              frontierRoads: String(checked.roads),
              frontierWater: String(checked.water),
              frontierJoined: String(checked.joined),
              frontierPorts: String(field.ports.length),
              frontierTriangles: String(tiles.reduce((n, b) => n + b.triangles, 0)),
              // The retained lease and active signed pages are separate. Parked
              // pages are not in this view; their charges stay in the scheduler.
              ...(host.rasterCuts && {
                frontierSurveyCutBytes: String(host.retainedCuts?.bytes ?? 0),
                frontierSurveyCutFaces: String(host.retainedCuts?.added ?? 0),
                frontierWindowCutBytes: String(
                  tiles.reduce((n, b) => n + (b.raster?.bytes ?? 0), 0),
                ),
                frontierWindowCutFaces: String(
                  tiles.reduce((n, b) => n + (b.raster?.added ?? 0), 0),
                ),
              }),
              collisionReady: "true",
            });
            // This digest is telemetry, never an activation prerequisite. A retiring
            // hash cannot label a different displayed window or a later flight.
            Reflect.deleteProperty(status.dataset, "frontierSignature");
            const windowNumber = windows;
            void canonicalHash([witness, ...tiles.map((b) => [b.solids.cell, b.signature])]).then(
              (digest) => {
                if (current() && windows === windowNumber)
                  status.dataset.frontierSignature = digest;
              },
              () => {},
            );
          },
          dispose: (block) => {
            block.dispose();
          },
        });
        await shift();
        ok = !problem;
      } catch {
        if (current())
          report(
            "UnverifiedSource",
            "The retained survey or its native contacts could not be verified.",
          );
      } finally {
        try {
          if (!ok) releaseLoan();
          telemetry.finish(span, !current() ? "cancelled" : ok ? "ok" : "error");
        } finally {
          finishOpening?.();
          opening = undefined;
        }
      }
    };
    // The bounded walker still has its original certified ground while
    // the signed window is pending. No signed step is permitted yet.
    if (!local) status.dataset.collisionReady = "false";
    void begin();
    return {
      installed: () => !!visible,
      resident: () => (visible && current() ? physical?.ready : undefined),
      returnToSurvey: () => !!local && current() && !!physical?.returnToSurvey(),
      ...(resume && { resume }),
      reason: () => problem,
      status: () =>
        problem || !current() ? "blocked" : same(visible, wanted) ? "streaming" : "loading",
      guard: (eye) => (visible ? guardFlight(visible, eye, width, half) : eye),
      project(proposed, travel) {
        if (!visible || !origin) {
          return {
            position: start.position,
            origin: [start.position[0] - entry.position[0], start.position[2] - entry.position[2]],
          };
        }
        if (!problem && (travel[0] || travel[1])) {
          const next = flightCentre(toGrid(proposed[0], proposed[2]), travel, wanted);
          if (!same(wanted, next)) {
            wanted = next;
            lookahead?.reset();
            void shift();
          } else if (lookahead && !staging && same(visible, wanted)) {
            // Do not move the caller's target, bind a body, request a camera
            // rebase or interrupt the active walk until real demand arrives.
            const lead = lookahead.ahead(proposed[0], proposed[2], travel);
            if (lead) {
              const ahead = flightCentre(toGrid(...lead), travel, wanted);
              if (!same(ahead, wanted)) {
                const receipt = stream?.forecast(ahead);
                if (receipt) void receipt.then(charges);
              }
            }
          }
        }
        return { position: proposed, origin };
      },
      close(bookmark) {
        if (life.signal.aborted) return;
        if (local) onFoot = false;
        else if (!bookmark) saved = undefined;
        else if (visible && current())
          saved = validated({
            witness,
            frame,
            centre: bookmark.position,
            focus: visible,
            yaw: Math.atan2(Math.sin(bookmark.yaw), Math.cos(bookmark.yaw)),
            pitch: bookmark.pitch,
          });
        preparing = staging = false;
        life.abort();
        releaseLoan();
        ++request;
        physical?.dispose();
        const retired = stream?.close() ?? opening;
        // Keep the paid survey shape alive through synchronous native rollback
        // and asynchronous source preparation. Closing authority is immediate;
        // only the actual opener (not canceled waiters) owns the drain.
        const destroy = () => {
          const source = retained,
            scene = nativeScene;
          retained = nativeScene = undefined;
          try {
            source?.dispose();
          } finally {
            scene?.dispose();
          }
        };
        if (retired) {
          const barrier = retired.finally(destroy);
          draining = barrier;
          void barrier.then(
            () => {
              if (draining === barrier) draining = undefined;
            },
            () => {},
          );
        } else destroy();
        origin = undefined;
        footprint = extent(noOrigin);
        if (live()) {
          host.present();
          for (const key of Object.keys(status.dataset))
            if (key.startsWith("frontier")) Reflect.deleteProperty(status.dataset, key);
          status.dataset.collisionReady = prior ?? "false";
        }
      },
    };
  }
  return {
    get footprint() {
      return footprint;
    },
    expand: (eye: FlightEye): FlightRange => activate(eye),
    walk(local: SiteGround, yaw: number, pitch: number) {
      const pose = local.controller.snapshot();
      if (!live() || !pose || !local.current().covered || !Number.isFinite(yaw + pitch)) return;
      // Walking uses +X as yaw zero; signed flight demand uses +Z. No
      // spectator bookmark, free camera position or pitch speed is applied.
      const initial: FlightEye = { position: pose.centre, yaw: Math.PI / 2 - yaw, pitch };
      return walkWindow(local, activate(initial, local));
    },
    viewpoint: () => saved,
    get origin() {
      return origin ?? noOrigin;
    },
    get staging() {
      return staging;
    },
    get preparing() {
      return preparing;
    },
    get radius() {
      return origin ? width * 2.1 : undefined;
    },
  };
}
