import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { FractureShard } from "@scenurgy/asset-runtime";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { sampling } from "../../gallery/rendering/quality";
import { surfaces } from "../../generation/materials";
import type { SpaceRequest } from "../space-launch";
import type { SpaceEvent, SpacePose, Vec3 } from "./physics";
import type { FlightLod } from "./flight-lod";
import { contactBudget, type ScreenContact, type LocalView } from "./surface-contact";
import type { CutResult, Scar } from "./damage-stock";
import { BreachView } from "./breach/view";
import type { impactResidue } from "../impact-residue";

type Draw = ReturnType<typeof surfaces>;
type Display = {
  replace(index: number, meshes: readonly GalleryMesh[], lod?: FlightLod): Promise<boolean>;
};
type Point = readonly [number, number, number];

function vector({ x, y, z }: Vec3) {
  return new Vector3(x, y, z);
}
function tuple(v: Vector3): Point {
  return [v.x, v.y, v.z];
}
function orientation({ rotation: r }: SpacePose) {
  return new Quaternion(r.x, r.y, r.z, r.w);
}

/** @param e - Previously accepted occurrence cue.
 * @param pose - Body pose from this exact tick, before camera rebasing.
 * @param center - Authoring pivot used by all distance tiers.
 * @returns Local brush coordinates, invariant under formation drift. */
export function localScar(e: SpaceEvent, pose: SpacePose, center: Point) {
  const inverse = orientation(pose).conjugate();
  const p = vector(e.position)
    .subtractInPlace(vector(pose.position))
    .applyRotationQuaternion(inverse);
  const n = vector(e.direction).applyRotationQuaternion(inverse);
  // Pair events point from each body into the other; paint events point out.
  if (e.kind === "bump") n.negateInPlace();
  return { point: tuple(p.addInPlaceFromFloats(...center)), outward: tuple(n) };
}

/** One local piece becomes inertial at visual release. Subsequent movement
 * of the contact cannot carry already released pieces along with it. */
function chip(source: FractureShard, pose: SpacePose, center: Point) {
  const rotation = orientation(pose);
  const origin = Vector3.FromArray(source.position)
    .subtractInPlace(Vector3.FromArray(center))
    .applyRotationQuaternion(rotation)
    .addInPlace(vector(pose.position));
  const drift = Vector3.FromArray(source.velocity)
    .applyRotationQuaternion(rotation)
    .addInPlace(vector(pose.velocity));
  return { source, rotation, origin, drift, age: 0 };
}

interface Particle extends ReturnType<typeof chip> {
  mesh: ReturnType<Draw>;
}

/** Lazy visual adapter: never stall the fixed-step clock on a provider,
 * geometry edits, readback or a backlog of GPU uploads. */
export class DamageView {
  cuts = 0;
  status: "idle" | "pending" | CutResult["status"] = "idle";
  private readonly fixed = new Map<number, "static" | "unavailable">();
  private stopped = false;
  private worker: Worker | undefined;
  private pending = false;
  private readonly queue: Scar[] = [];
  private readonly revisions = new Map<number, GalleryMesh[]>();
  private readonly make: Draw;
  private readonly vents: BreachView;
  private readonly waiting: ReturnType<typeof chip>[] = [];
  private readonly live: Particle[] = [];
  private samples: readonly SpacePose[] = [];
  private sweep: ReturnType<Draw["sweep"]> | undefined;

  /** @param scene - Existing scene, not a second engine.
   * @param quality - Reuse the game's material budget for chips.
   * @param request - Selection including overrides, not a default lookalike.
   * @param fleet - Stable occurrence pivots across all LOD swaps.
   * @param display - Owner of atomic, cancellable replacement uploads.
   * @param approved - Only a committed visual revision can consume integrity.
   * @param onStatic - Recheck a known rigid visual with no fracture metadata.
   * @param onFailure - Report an unavailable edit instead of swallowing it. */
  constructor(
    scene: Scene,
    quality: ReturnType<typeof sampling>,
    private readonly request: SpaceRequest,
    private readonly fleet: { readonly ships: readonly { readonly center: Point }[] },
    private readonly display: Display,
    private readonly approved?: (
      index: number,
      site: Extract<CutResult, { status: "cut" }>["site"],
    ) => void,
    private readonly onStatic?: (index: number, ray: LocalView) => void,
    private readonly onFailure?: () => void,
  ) {
    this.make = surfaces(scene, quality);
    this.vents = new BreachView(scene);
  }

  get breaches() {
    return this.vents.clock.active;
  }

  get flamePatches() {
    return this.vents.flamePatches;
  }

  get fragments() {
    return this.live.length;
  }

  /** Bound accepted cues, including those already travelling on screen.
   * A busy worker throttles new visuals instead of swallowing their edits. */
  get free() {
    return this.stopped ? 0 : contactBudget - this.queue.length;
  }
  /** @param contact - Screen-confirmed local ray to check on current stock.
   * @returns False only when temporarily saturated. Never keep an old mesh
   * reference merely to replay a delayed visual. */
  enqueue({ index, ray }: ScreenContact) {
    if (this.stopped || this.samples[index]?.disabled || this.samples[index]?.shield) return true;
    const selection = this.request.contacts[index - 1];
    if (!selection) return true;
    if (!this.free) return false;
    this.queue.push({
      index,
      selection,
      geometry: this.request.quality,
      bump: false,
      ray,
    });
    this.next();
    return true;
  }

  /** @param e - Remote damage cue; cockpit and occupied pilot stay together.
   * @param poses - Simulation, not display interpolation. @param lod - Mounted drawing. */
  accept(e: SpaceEvent, poses: readonly SpacePose[], lod?: FlightLod) {
    if (e.kind !== "bump" || !this.free) return;
    const index = poses.findIndex((p) => p.id === e.id);
    const p = poses[index],
      ship = this.fleet.ships[index],
      selection = this.request.contacts[index - 1];
    if (index < 1 || !p || p.disabled || !ship || !selection) return;
    this.queue.push({
      index,
      selection,
      geometry: this.request.quality,
      bump: true,
      ...(lod && { lod }),
      ...localScar(e, p, ship.center),
    });
    this.samples = poses;
    this.next();
  }

  /** One in-flight revision, including the GPU stage. Discard obsolete
   * contacts here, rather than compiling more surfaces for a retired hull. */
  private next() {
    if (this.pending) return;
    let cue = this.queue.shift();
    while (cue && (this.samples[cue.index]?.disabled || this.fixed.has(cue.index))) {
      const skipped = this.fixed.get(cue.index);
      if (skipped && !this.samples[cue.index]?.disabled) {
        this.status = skipped;
        if (skipped === "static" && !cue.bump) this.onStatic?.(cue.index, cue.ray);
      }
      cue = this.queue.shift();
    }
    if (!cue) return;
    this.pending = true;
    this.status = "pending";
    try {
      const worker = (this.worker ??= new Worker(new URL("./damage.worker.ts", import.meta.url), {
        type: "module",
      }));
      const edit = cue;
      worker.onerror = worker.onmessageerror = () => {
        this.fail(worker);
      };
      worker.onmessage = ({ data }: MessageEvent<CutResult>) => {
        void this.publish(worker, edit, data).catch(() => {
          this.fail(worker);
        });
      };
      worker.postMessage(cue);
    } catch {
      this.fail(this.worker);
    }
  }

  /** @param worker - Ignore late events from previous flights/resets. */
  private fail(worker: Worker | undefined) {
    if (worker !== this.worker) return;
    this.status = "unavailable";
    this.stopped = true;
    this.onFailure?.();
    worker?.terminate();
    this.worker = undefined;
    this.pending = false;
    this.queue.length = 0;
    this.revisions.clear();
  }

  /** @param worker - Also the cancellation token for async staging.
   * @param cue - Original local cue for this exact occurrence.
   * @param result - The current worker's next revision in issue order. */
  private async publish(worker: Worker, cue: Scar, result: CutResult) {
    if (worker !== this.worker) return;
    const i = cue.index;
    if (result.status === "unavailable" || result.status === "static") {
      // One provider can be rigid or fail independently. Other occurrences
      // keep both their queued edits and the worker's existing revisions.
      this.fixed.set(i, result.status);
      this.status = result.status;
      if (result.status === "unavailable") this.onFailure?.();
      else if (!cue.bump && !this.samples[i]?.disabled) this.onStatic?.(i, cue.ray);
      this.pending = false;
      this.next();
      return;
    }
    this.status = "miss";
    if (result.status === "cut" && !this.samples[i]?.disabled) {
      const stock = this.revisions.get(i) ?? [];
      for (const { index, mesh } of result.draws) stock[index] = mesh;
      this.revisions.set(i, stock);
      this.status = "pending";
      const displayed = await this.display.replace(
        i,
        stock.filter((m) => m.indices.length > 0),
        result.lod,
      );
      if (worker !== this.worker) return;
      const pose = this.samples[i],
        ship = this.fleet.ships[i];
      if (displayed && pose && !pose.disabled && ship) {
        this.status = "cut";
        this.cuts++;
        if (!cue.bump) this.approved?.(i, result.site);
        // Keep effect admission behind the same visibility barrier as the
        // cut. A worker reply alone can be obsolete or not mounted yet.
        if (result.aperture) this.vents.clock.add(i, result.aperture);
        // Never displace a live piece to admit an effect. Whole sections
        // must keep all their draws; skip an oversubscribed effect instead.
        if (this.waiting.length + this.live.length + result.pieces.length <= 16)
          for (const piece of result.pieces) this.waiting.push(chip(piece, pose, ship.center));
      } else this.status = "miss";
    }
    this.pending = false;
    this.next();
  }

  /** @param samples - Latest display pose per occurrence, including terminal.
   * @param origin - Current floating origin.
   * @param dt - Presented elapsed seconds (zero while paused).
   * @param emit - Bounded inertial smoke stream owned by the viewport. */
  frame(
    samples: readonly SpacePose[],
    origin: Vec3,
    dt: number,
    emit?: ReturnType<typeof impactResidue>["emit"],
  ) {
    this.samples = samples;
    this.vents.frame(samples, this.fleet.ships, origin, dt, emit);
    if (!this.live.length && !this.waiting.length && !this.sweep) return;
    // Sweep takes a snapshot of texture users. Do not continue an older
    // snapshot across a new upload which can reclaim one of its finishes.
    if (this.waiting.length && this.sweep) this.sweep = this.make.sweep();
    for (const p of this.waiting) p.age += dt;
    for (let i = 0; i < 2 && this.waiting.length; i++) {
      const next = this.waiting.shift();
      if (!next) break;
      if (next.age >= next.source.lifetime) continue;
      const mesh = this.make(next.source.mesh);
      mesh.isPickable = false;
      mesh.rotationQuaternion = next.rotation.clone();
      this.live.push({ ...next, age: next.age - dt, mesh });
    }
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i];
      if (!p) continue;
      const { source, mesh } = p;
      p.age += dt;
      const left = source.lifetime - p.age;
      if (left <= 0) {
        mesh.dispose();
        this.live.splice(i, 1);
        this.sweep = this.make.sweep();
        continue;
      }
      mesh.position.set(p.origin.x - origin.x, p.origin.y - origin.y, p.origin.z - origin.z);
      p.drift.scaleAndAddToRef(p.age, mesh.position);
      const [x, y, z] = source.spin;
      p.rotation.multiplyToRef(
        Quaternion.RotationYawPitchRoll(y * p.age, x * p.age, z * p.age),
        (mesh.rotationQuaternion ??= Quaternion.Identity()),
      );
      mesh.scaling.setAll(Math.min(1, left * 3));
    }
    if (this.sweep?.next().done) this.sweep = undefined;
  }

  /** Immediately invalidate even a queued worker reply or staged GPU promise.
   * The display owner resets its own pristine stock and cancels its uploads. */
  reset() {
    this.vents.reset();
    this.worker?.terminate();
    this.worker = undefined;
    this.pending = false;
    this.revisions.clear();
    this.queue.length = this.waiting.length = this.cuts = 0;
    this.samples = [];
    for (const { mesh } of this.live) mesh.dispose();
    this.live.length = 0;
    this.sweep = undefined;
    this.status = "idle";
    this.fixed.clear();
    this.stopped = false;
    Array.from(this.make.sweep());
  }

  /** Called before scene teardown. */
  dispose() {
    this.reset();
    this.vents.dispose();
  }
}
