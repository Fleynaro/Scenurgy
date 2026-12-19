import { buildingContact } from "./building-contact";
import { LIMITS } from "@scenurgy/generation-pack/authoring";
import type { XZ } from "@scenurgy/generation-pack";
import type { FrameData } from "../../generation/gateway";
import { windowBounds } from "../../generation/window";
import type { DriveGround, GroundBlock, GroundPoint } from "./contact";
import { BlockGrid, obstacles, type EnvelopeCache } from "./obstacles";
import { SurfaceGrid } from "./surface";
import { pickSpawn } from "./spawn";

/** Deliberately exclude sky, apron and horizon. The frame includes complete
 * occurrences selected by the gateway, including protruding adjacent owners. */
export type GroundFrame = Pick<FrameData, "center" | "radius" | "instances">;
interface Snapshot {
  surfaces: SurfaceGrid;
  blocks: BlockGrid;
  /** Skip additional deck lookups on exterior-only windows. */
  interiors: boolean;
}

/** One game-local physics window. Preparing a speculative neighbour is
 * reversible and leaves every tyre and camera probe on the previous lease. */
export class ResidentGround implements DriveGround {
  private active: Snapshot | undefined;
  private pending: { frame: GroundFrame; snapshot: Snapshot } | undefined;
  private readonly removed = new Set<string>();
  private cache: EnvelopeCache = new WeakMap();
  private ticket = 0;
  /** @param frame - Optional first foreground during a loading screen. Use
   * prepare/commit for presentation-paced handoffs. */
  constructor(frame?: GroundFrame) {
    if (frame) this.replace(frame);
  }

  /** @returns Only scalar counters, never mutable cells or borrowed packets. */
  get stats() {
    const a = this.active;
    return {
      faces: a?.surfaces.faces ?? 0,
      references: a?.surfaces.references ?? 0,
      blocks: a?.blocks.count ?? 0,
      removed: this.removed.size,
    };
  }

  /** @param frame - Admitted native frame, not an untrusted save.
   * @returns Bounded checkpoints. Stale iterators cannot publish even if
   * resumed after cancellation. Only one staged candidate per session. */
  prepare(frame: GroundFrame): Generator<void> {
    this.cancel();
    return this.stage(frame, this.ticket);
  }

  /** @param frame - Same-window replacement; terrain and roads remain immutable.
   * @param item - Verified native remnant already substituted in the candidate.
   * @returns A cancellable staged index. Never remove live support in place. */
  *prepareBreach(frame: GroundFrame, item: GroundFrame["instances"][number]): Generator<void> {
    this.cancel();
    const token = this.ticket,
      active = this.active;
    if (!active || !frame.instances.includes(item)) throw Error("Stale building lease");
    const members = yield* buildingContact(item);
    if (!members) throw Error("Missing building contacts");
    const blocks = yield* active.blocks.withoutBuilding(item.id);
    for (const [i, body] of members.entries()) {
      if (!(i % 32)) yield;
      if (token !== this.ticket) return;
      blocks.add(body);
    }
    if (token === this.ticket) this.pending = { frame, snapshot: { ...active, blocks } };
  }

  /** @param frame - Exact source identity. @param token - Revoked on cancel. */
  private *stage(frame: GroundFrame, token: number): Generator<void> {
    if (token !== this.ticket) return;
    const { center, radius, instances } = frame;
    if (
      ![0, 1].includes(radius) ||
      ![center.x, center.z].every(
        (n) => Number.isSafeInteger(n) && Math.abs(n) + radius <= LIMITS.pageIndex,
      ) ||
      instances.length > LIMITS.instancesPerPage * (LIMITS.visiblePages + LIMITS.dependencyPages)
    )
      throw RangeError("Drive foreground out of bounds.");
    const bounds = windowBounds(center, radius);
    const surfaces = new SurfaceGrid(bounds),
      blocks = new BlockGrid(bounds);
    let allowance = 32,
      interiors = false;
    // Gateway ordering is stable but depends on the old window centre.
    // Stable ids break ties where triangles, barriers or active bodies meet.
    const sorted = instances.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    for (const item of sorted) {
      if (item.classId === "survey") continue;
      for (const mesh of item.meshes) {
        for (const step of surfaces.add(item, mesh)) {
          yield step;
          if (token !== this.ticket) return;
        }
      }
      for (const body of obstacles(item, this.cache)) {
        if (body) {
          blocks.add(body);
          interiors ||= "building" in body;
        }
        if (!body || --allowance === 0) {
          allowance = 32;
          yield;
          if (token !== this.ticket) return;
        }
      }
      if (--allowance === 0) {
        allowance = 32;
        yield;
        if (token !== this.ticket) return;
      }
    }
    this.pending = { frame, snapshot: { surfaces, blocks, interiors } };
  }

  /** @param frame - Same object just staged, only after iteration completes.
   * No partial/fallback installation on a stale or cancelled handoff. */
  commit(frame: GroundFrame) {
    const ready = this.pending;
    if (!ready || ready.frame !== frame) throw Error("Drive foreground is not ready.");
    this.active = ready.snapshot;
    this.pending = undefined;
  }

  /** @param frame - Immediate whole-window installation during loading only. */
  replace(frame: GroundFrame) {
    const work = this.prepare(frame);
    while (!work.next().done) {
      /* Loading owns this synchronous interval. */
    }
    this.commit(frame);
  }

  /** Revokes only candidate work; keeps active support available. */
  cancel() {
    this.ticket++;
    this.pending = undefined;
  }

  /** @param id - Exact authored breakaway owner reported by the physics session.
   * @returns False at the shared 256-occurrence cap. Never evict a live id. */
  release(id: string) {
    if (this.removed.has(id)) return true;
    if (this.removed.size >= 256) return false;
    this.removed.add(id);
    return true;
  }

  /** @param halfWidth - Vehicle X radius. @param halfLength - Vehicle Z radius.
   * @param preferred - Optional absolute search origin. @param height - Roof height
   * of the installed rig in metres. @returns Safe pose if found. */
  spawn(halfWidth: number, halfLength: number, preferred?: XZ, height?: number) {
    if (!this.active) return;
    return pickSpawn(this, this.active.surfaces, halfWidth, halfLength, preferred, height);
  }

  /** @inheritdoc */
  covers(x: number, z: number, radius: number) {
    if (!this.active || !(radius >= 0)) return false;
    const { min, max } = this.active.surfaces.bounds;
    return x - radius >= min.x && z - radius >= min.z && x + radius < max.x && z + radius < max.z;
  }

  /** @inheritdoc */
  sample(x: number, z: number, referenceY?: number) {
    const active = this.active;
    let support: GroundPoint | undefined = active?.surfaces.sample(x, z, referenceY);
    // Keep cars/spawn on the ordinary street unless a prior elevation makes
    // a specific tread reachable. Collision and standing use the very same
    // member, so removing that member cannot leave an invisible floor.
    if (!active?.interiors || referenceY === undefined) return support;
    this.nearby(x, z, 0.0001, (b) => {
      if (
        !b.walkTread ||
        !("building" in b) ||
        b.yMax > referenceY + 0.27 + 1e-5 ||
        b.yMax <= (support?.y ?? -Infinity)
      )
        return;
      const dx = x - b.x,
        dz = z - b.z,
        c = Math.cos(b.yaw),
        s = Math.sin(b.yaw);
      if (
        Math.abs(dx * c - dz * s) > b.halfWidth + 1e-5 ||
        Math.abs(dx * s + dz * c) > b.halfLength + 1e-5
      )
        return;
      support = { x, y: b.yMax, z, nx: 0, ny: 1, nz: 0, kind: "walk", structural: true };
    });
    return support;
  }
  /** @inheritdoc */
  nearby(
    x: number,
    z: number,
    radius: number,
    visit: (body: GroundBlock) => void,
    includeSheets = false,
  ) {
    this.active?.blocks.nearby(x, z, radius, this.removed, visit, includeSheets);
  }

  /** Release live and staged cells and the session-local knockdown set. */
  dispose() {
    this.cancel();
    this.active = undefined;
    this.cache = new WeakMap();
    this.removed.clear();
  }
}
