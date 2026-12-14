import { surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell, Vec2 } from "@scenurgy/contracts";
import { terrainFrame, terrainOwner } from "@scenurgy/nature-pack/elevation/terrain-design";
import type { GroundViewpoint } from "@scenurgy/player-sdk";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import type { ComputePool } from "../../compute/compute-pool";
import type { FlightEye, FlightRange } from "../../rendering/flight";
import {
  flightCellBytes,
  flightCellCount,
  flightCentre,
  flightWindow,
  guardFlight,
} from "../generation/flight-window";
import { decodeLandscapeTile, landscapeJobKey } from "../generation/landscape-wire";
import type { LandscapeWork } from "../generation/landscape-wire";
import type { FlightLandscape } from "../generation/landscape-work";
import type { TerrainAuthority } from "../terrain-region";
import { flightOverview } from "./flight-overview";
import { terrainInspector } from "./inspection";
import { flightGrove } from "./flight-grove";
import { flightCover } from "./flight-cover";
import type { FlightCover } from "./flight-cover";
import type { CanopyQuality } from "./flight-grove";
import { uploadLandscape } from "./landscape-lease";
import type { LandscapeLease, LandscapeResources } from "./landscape-lease";
import type { TreeTileLease } from "./tree-lease";

/** A linked flight can use the small credit lane. Legacy/independent ports
 * retain direct submissions until they implement that contract. */
export type TerrainFlightCompute = Pick<ComputePool, "submit"> &
  Partial<Pick<ComputePool, "parallelism" | "submitDeferred">>;

/** Per-World projection context; owned by the original terrain viewer. */
interface RangeHost extends Omit<LandscapeResources, "inspection" | "observe"> {
  readonly source: TerrainAuthority;
  readonly landscape: FlightLandscape;
  /** Explicit projection edition for fresh visits only. */ readonly canopy?: CanopyQuality;
  /** Fresh opt-in. A real older bookmark always retains that earlier contract. */
  readonly cover?: boolean;
  /** Opt into the branching visual projection for new visits only. */
  readonly branching?: boolean;
  readonly compute: TerrainFlightCompute;
  readonly telemetry: Telemetry;
  readonly trace: TraceCarrier;
  readonly status: Pick<HTMLElement, "dataset" | "textContent">;
  readonly saved?: GroundViewpoint;
  /** @returns Whether this exact World, timeline, writer, catalog and revision remain live. */
  current(): boolean;
  /** Stop scheduling orbit work before expansion requests the same worker. */
  pause(): void;
  /** Withdraw the physical and visual claims of the old window when the first full set is ready. */
  hide(): void;
  /** Re-enter ordinary projection, rebuilding and re-verifying native contact. */
  restore(): void;
  /** @param visible - Completed, enabled and rebased stand leases, never prepared tiles. */
  presentTrees(visible: readonly TreeTileLease[]): void;
  /** Retire a highlighted surface before translating its source mesh. */
  clearSelection(): void;
}

const zero: SurfaceCell = { x: 0, z: 0 };
const same = (a: SurfaceCell | undefined, b: SurfaceCell) => a?.x === b.x && a.z === b.z;
const W = surfaceCellMetres;

/** @param saved - Optional camera metadata; not an actor or a demand for world mutation.
 * @param recipe - Independently resolved recipe of the restored parent.
 * @returns A valid logical camera. Reject unsupported witnesses and numeric extremes before
 * any range activation, rather than teleport to the nearest representable position. */
export function flightBookmark(
  saved: GroundViewpoint | undefined,
  recipe: string,
): GroundViewpoint | undefined {
  if (!saved || saved.witness !== recipe || saved.frame !== terrainFrame) return;
  const [x, y, z] = saved.centre;
  if (
    ![x, y, z, saved.yaw, saved.pitch].every(Number.isFinite) ||
    Math.abs(y) > 100000 ||
    Math.abs(saved.yaw) > Math.PI ||
    Math.abs(saved.pitch) > Math.PI / 2 ||
    Math.max(Math.abs(x), Math.abs(z)) > (2 ** 31 - 4) * W
  )
    return;
  if (saved.focus) {
    const guarded = guardFlight(saved.focus, [x, z]);
    if (
      guarded[0] !== x ||
      guarded[1] !== z ||
      !same(saved.focus, flightCentre([saved.focus.x * W, saved.focus.z * W], [0, 0]))
    )
      return;
  }
  return { ...saved, centre: [x, y, z], ...(saved.focus && { focus: { ...saved.focus } }) };
}

/** @param host - One pinned continuation and its original browser session.
 * @returns Optional flight control, inspector and compact checkpoint bookmark. The last
 * validated eye is portable to a fresh continuation timeline; no GPU, mesh or tile history
 * is retained. Loading a save alone never allocates the expansion or moves a camera. */
export function terrainRange(host: RangeHost) {
  const { source, landscape, telemetry, status } = host;
  const parent = telemetry.extract(host.trace);
  const forests: TreeTileLease[] = [];
  let origin: SurfaceCell | undefined;
  let active = false;
  // A validated previous edition reopens with its exact vegetation, even
  // after the host enables richer trees. A foreign witness grants neither.
  const old = flightBookmark(host.saved, landscape.recipe);
  const modern = flightBookmark(host.saved, landscape.canopyRecipe);
  const recent = flightBookmark(host.saved, landscape.coverRecipe);
  const wooded = flightBookmark(host.saved, landscape.woodlandRecipe);
  const woodedGround = flightBookmark(host.saved, landscape.woodlandCoverRecipe);
  const branching = !!wooded || !!woodedGround || (!host.saved && host.branching === true);
  let occupied = !!recent || !!woodedGround || (!host.saved && host.cover === true);
  let saved = old ?? modern ?? recent ?? wooded ?? woodedGround;
  // The UI may select a presentation before the first extended visit.
  // Neither an imported nor a freshly remembered camera may be rebound.
  const available = () => !host.saved && !saved && !active && host.current();
  const choice = {
    label: "Ground cover",
    hint: "New terrain · view only",
    read: () => (available() ? occupied : undefined),
    set(enabled: boolean) {
      if (!available()) return;
      occupied = enabled;
      return occupied;
    },
  };
  let patches: FlightCover["lease"] | undefined;
  const inspection = terrainInspector(
    forests,
    () => origin ?? zero,
    () => patches,
  );
  const observe = (name: string) => telemetry.observe(name, parent);
  const resources = { ...host, inspection, observe };

  /** @param entry - Camera at explicit activation. @returns A session with one desired centre,
   * a bounded transfer pipeline and one active display, independent of input rate. */
  function expand(entry: FlightEye): FlightRange {
    active = true;
    let live = true;
    const current = () => live && host.current();
    // Pin the choice once. A retained UI callback cannot change an
    // in-flight job, a validated projection or its eventual bookmark.
    const quality = old
      ? undefined
      : (host.canopy ?? (modern || occupied || branching ? "compact" : undefined));
    const terrainRecipe = occupied
      ? landscape.coverRecipe
      : quality
        ? landscape.canopyRecipe
        : landscape.recipe;
    const recipe = branching
      ? occupied
        ? landscape.woodlandCoverRecipe
        : landscape.woodlandRecipe
      : terrainRecipe;
    host.pause();
    const resume = saved && { position: saved.centre, yaw: saved.yaw, pitch: saved.pitch };
    const start = resume ?? entry;
    let position: Vec2 = [start.position[0], start.position[2]];
    const parallelism = host.compute.submitDeferred ? (host.compute.parallelism ?? 1) : 1;
    const compute: Pick<ComputePool, "submit"> = {
      /** @param job - A single signed cell or one of its serial stock proofs.
       * @returns The typed worker result, waiting for shared credit without
       * misclassifying transient saturation as invalid terrain. */
      submit(job) {
        const { key, priority, reserveBytes, signal, transfer, portable, ...work } = job;
        if (
          !host.compute.submitDeferred ||
          !signal ||
          transfer?.length ||
          reserveBytes > flightCellBytes
        )
          return host.compute.submit(job);
        // No detached inputs are owned here: the ordinary cell, tree and
        // cover requests carry metadata only. Only signed landscape cell
        // recipes may use another realm; stock has a separate serialized gate.
        return host.compute.submitDeferred({
          key,
          priority,
          reserveBytes,
          signal,
          small: true,
          ...(portable && { portable }),
          prepare(credit) {
            credit.throwIfAborted();
            if (!current()) throw Error("Retired landscape source");
            return work;
          },
        });
      },
    };
    const flightResources = { ...resources, compute };
    const grove = quality ? flightGrove(flightResources, quality, branching) : undefined;
    const understorey = occupied && quality ? flightCover(flightResources, quality) : undefined;
    const authority = understorey && {
      landscape: landscape.landscape,
      coverRecipe: landscape.coverRecipe,
      observe,
    };
    const projection = {
      ...flightResources,
      ...(grove && { grove }),
      ...(understorey && { understorey }),
    };
    // Worker cells are independently materializable. Upload and shared stock
    // staging are not: simultaneous attempts could duplicate the same species
    // install or race the Babylon scene. Each of the at most two leased cells
    // retains its reservation through this short ordered handoff.
    let uploadTail = Promise.resolve();
    const upload: typeof uploadLandscape = (resources, tile, expected, signal) => {
      const staged = uploadTail.then(() => {
        signal.throwIfAborted();
        if (!current()) throw Error("Retired landscape source");
        return uploadLandscape(resources, tile, expected, signal);
      });
      uploadTail = staged.then(
        () => {},
        () => {},
      );
      return staged;
    };
    const overview = flightOverview(start, resume !== undefined);
    let blocked = false;
    let visible: SurfaceCell | undefined;
    let pending: { readonly centre: SurfaceCell; retired: boolean } | undefined;
    let wanted =
      saved?.focus ??
      flightCentre(
        [start.position[0], start.position[2]],
        [Math.sin(start.yaw), Math.cos(start.yaw)],
      );
    let windows = 0;
    const stream = flightWindow<LandscapeLease>({
      owner: terrainOwner,
      frame: terrainFrame,
      recipe,
      current,
      observe,
      maxInFlight: parallelism,
      async load(cell, signal) {
        if (!current()) throw Error("Retired landscape source");
        const input: LandscapeWork = {
          kind: "terrain.landscape",
          version: 1,
          seed: source.seed,
          catalog: source.catalog,
          pin: source.pin,
          recipe: terrainRecipe,
          cell,
          ...(understorey && !landscape.retained(cell) && { soilVersion: 1 as const }),
          trace: host.trace,
        };
        const tile = await compute.submit({
          key: landscapeJobKey(input),
          priority: 10,
          portable: true,
          input,
          signal,
          reserveBytes: flightCellBytes,
          decode: (value) => decodeLandscapeTile(value, input, landscape.coverRecipe, authority),
          observe: () => observe("terrain.flight.dispatch"),
        });
        if (!current()) throw Error("Retired landscape transfer");
        if (!visible && !resume) {
          overview.observe(cell, tile.positions);
          if (tile.water) overview.observe(cell, tile.water.positions);
          if (tile.cave) overview.observe(cell, tile.cave.positions);
        }
        return upload(projection, tile, landscape.forest(cell)?.expected(cell), signal);
      },
      ...(grove &&
        !understorey && {
          turnaround: {
            // One adjacent fringe only. The common residency still accounts
            // for every owner and reclaims it before a nonmatching shift.
            canPark: (leaves: readonly LandscapeLease[], bytes: number) =>
              leaves.length <= Math.sqrt(flightCellCount) &&
              bytes <= flightCellBytes &&
              leaves.every((leaf) => leaf.verifyParked !== undefined),
            hide: (leaf: LandscapeLease) => {
              leaf.hide();
            },
            async verify(fringe: readonly LandscapeLease[]) {
              // Prepare one bounded readback at a time; close/supersede cannot
              // grant a parked GPU handle authority from an obsolete source.
              for (const leaf of fringe)
                if (!current() || !(await leaf.verifyParked?.())) return false;
              return current();
            },
          },
        }),
      ...(grove && {
        admit: (centre: SurfaceCell, tiles: readonly LandscapeLease[]) =>
          grove.admit(centre, position, tiles) &&
          (!understorey || understorey.admit(centre, position, tiles)),
      }),
      show(centre, tiles) {
        host.clearSelection();
        if (!visible) host.hide();
        origin = visible = centre;
        forests.length = 0;
        if (grove) forests.push(grove.present());
        patches = understorey?.present(centre);
        let triangles = 0,
          caveTriangles = 0,
          waterTriangles = 0,
          waterMeshes = 0;
        for (const tile of tiles) {
          tile.show(centre);
          if (tile.trees) forests.push(tile.trees);
          triangles += tile.triangles;
          caveTriangles += tile.caveTriangles;
          waterTriangles += tile.waterTriangles;
          if (tile.waterTriangles > 0) waterMeshes++;
        }
        host.presentTrees(forests);
        // Status is derived from installed leases, never from how many jobs were requested.
        Object.assign(status.dataset, {
          flightStreaming: "true",
          flightWindows: String(++windows),
          flightRecipe: recipe,
          ...(patches && {
            coverDraws: String(patches.drawMeshes),
            coverInstances: String(patches.instanceCount),
            coverTriangles: String(patches.triangles),
          }),
          ...(grove && {
            flightCanopy: grove.quality,
            ...(branching && { treeProfile: "branching" }),
            canopyDraws: String(grove.lease.drawMeshes),
            canopyInstances: String(grove.lease.instanceCount),
            canopyTriangles: String(grove.lease.triangles),
          }),
          flightX: String(centre.x),
          flightZ: String(centre.z),
          residentTiles: String(tiles.length),
          visualReady: "true",
          triangles: String(triangles),
          flightCaveTriangles: String(caveTriangles),
          treeInstances: String(forests.reduce((n, t) => n + t.instanceCount, 0)),
          treeTriangles: String(forests.reduce((n, t) => n + t.triangles, 0)),
          treeDrawMeshes: String(forests.reduce((n, t) => n + t.drawMeshes, 0)),
          waterMeshes: String(waterMeshes),
          waterTriangles: String(waterTriangles),
        });
        status.textContent = "Terrain streaming · spectator view";
      },
      dispose: (tile) => {
        tile.dispose();
      },
    });
    /** Report actual visible and parked lease charges after settlement, not
     * the prior successful window's amounts when verification loses a fringe. */
    function recordCharges() {
      const stats = stream.stats();
      status.dataset.flightLoads = String(stats.providerCalls);
      status.dataset.flightBytes = String(stats.residentBytes);
      status.dataset.flightUnits = String(stats.units);
      status.dataset.flightParked = String(stats.parkedUnits);
      status.dataset.flightParkedBytes = String(stats.parkedBytes);
      status.dataset.flightPeakPreparing = String(stats.peakRunning);
      return stats;
    }
    /** Drain one scalar, never a FIFO of input events. Needed strips make non-preemptive
     * progress; only an exact return to installed coverage withdraws the in-flight shift. */
    async function reconcile() {
      if (!current() || pending || blocked) return;
      while (current() && !same(visible, wanted)) {
        const request = { centre: wanted, retired: false };
        pending = request;
        const span = telemetry.start(
          "terrain.flight.handoff",
          { "scenurgy.tile.x": request.centre.x, "scenurgy.tile.z": request.centre.z },
          parent,
        );
        let outcome: "ok" | "cancelled" | "error" = "cancelled";
        try {
          const result = await stream.shift(request.centre);
          if (!current()) return;
          if (request.retired) continue;
          if (result !== "Ready") throw Error("Incomplete landscape window");
          const stats = recordCharges();
          span.setAttribute("scenurgy.terrain.resident_tiles", stats.units);
          span.setAttribute("scenurgy.terrain.resident_bytes", stats.residentBytes);
          telemetry.log("debug", "terrain.flight.window-ready", span);
          outcome = "ok";
        } catch {
          if (!current()) return;
          if (request.retired) continue;
          blocked = true;
          recordCharges();
          outcome = "error";
          status.textContent = "Terrain extension unavailable";
          telemetry.log("warn", "terrain.flight.unavailable", span);
          return;
        } finally {
          pending = undefined;
          telemetry.finish(span, outcome);
        }
      }
    }
    void reconcile();
    return {
      ...(resume && { resume }),
      status: () =>
        blocked || !current()
          ? "blocked"
          : pending?.retired === false || !same(visible, wanted)
            ? "loading"
            : "streaming",
      guard(eye) {
        if (!visible) return eye;
        const safe = guardFlight(visible, eye);
        return pending && !pending.retired ? guardFlight(pending.centre, safe) : safe;
      },
      project(proposed, travel) {
        if (!visible) {
          // Hold the initial pose until a complete neighbourhood arrives. Even when resuming
          // at a distant bookmark, leave the original orbit film in its old local frame.
          return {
            position: start.position,
            origin: [start.position[0] - entry.position[0], start.position[2] - entry.position[2]],
          };
        }
        const eye: Vec2 = [proposed[0], proposed[2]];
        position = eye;
        // While stationary a resumed strafe must not be replaced by the gaze direction.
        // It is the last displayed centre, not the command in flight, that was archived.
        const next =
          travel[0] === 0 && travel[1] === 0 ? wanted : flightCentre(eye, travel, wanted);
        if (!same(wanted, next)) {
          wanted = next;
          // A covered reversal needs neither the old target nor another load. Revoke
          // it before cleanup can return reentrantly; its real worker charge remains
          // with the stream until the old receipt settles. Still-needed shifts are
          // not preempted by rapid input, so the sole worker can make progress.
          if (
            pending &&
            !pending.retired &&
            same(visible, next) &&
            !same(visible, pending.centre)
          ) {
            pending.retired = true;
            stream.retire();
          }
          void reconcile();
        }
        return {
          position: [eye[0], overview.project(proposed[1]), eye[1]],
          origin: [visible.x * W, visible.z * W],
        };
      },
      close(bookmark) {
        if (!live) return;
        if (!bookmark) saved = undefined;
        else if (visible && current())
          saved = flightBookmark(
            {
              frame: terrainFrame,
              witness: recipe,
              centre: bookmark.position,
              focus: visible,
              yaw: Math.atan2(Math.sin(bookmark.yaw), Math.cos(bookmark.yaw)),
              pitch: bookmark.pitch,
            },
            recipe,
          );
        live = active = false;
        origin = undefined;
        forests.length = 0;
        void stream.close();
        grove?.lease.dispose();
        understorey?.dispose();
        patches = undefined;
        status.dataset.flightStreaming = "false";
        for (const key of [
          "flightCanopy",
          "treeProfile",
          "canopyDraws",
          "canopyInstances",
          "canopyTriangles",
          "coverDraws",
          "coverInstances",
          "coverTriangles",
          "flightCaveTriangles",
          "flightWindows",
          "flightX",
          "flightZ",
          "flightRecipe",
          "flightBytes",
          "flightLoads",
          "flightUnits",
          "flightParked",
          "flightParkedBytes",
          "flightPeakPreparing",
        ])
          Reflect.deleteProperty(status.dataset, key);
        host.restore();
      },
    };
  }
  return {
    expand,
    inspection,
    choice,
    /** Only the atomically installed centre participates in camera-relative effects.
     * A requested or loading window is not yet the origin of any displayed geometry. */
    get visibleOrigin(): SurfaceCell | undefined {
      return origin;
    },
    get active() {
      return active;
    },
    viewpoint: () => saved,
  };
}
