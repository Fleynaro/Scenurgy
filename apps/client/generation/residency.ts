import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";
import { LIMITS } from "@scenurgy/generation-pack/authoring";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { terraceViews, type TerraceViews } from "./terrace-views";
import { FacadePreview, type WarmDraw } from "./facades";
import { observer } from "./cameras";
import type { surfaces } from "./materials";
import type { FoliageImage, SurfaceImage } from "./foliage-textures";
import type { FrameData } from "./gateway";
import { offset, surveyRunway } from "./follow";
import { entryPathFixture, PERIOD_LIGHT_PROVIDER } from "./street-lighting";

type Group = { part: ProjectedMesh; instances: Instance[] };
type Binding = Map<AbstractMesh, Group>;
export interface WindowLease {
  readonly terraceViews?: ReadonlyMap<Instance["meshes"], Instance["meshes"]>;
  readonly survey?: { revision: number; instances: readonly Instance[] };
  /** Optional visual-only XZ reach and Y clearance. */
  readonly runway: ReturnType<typeof surveyRunway>;
  /** Submitted geometry and native mip chains, not driver allocation. */
  readonly bytes: number;
  /** Mipmapped surface image bytes in the admitted draw set; excludes the separate entry tables. */
  readonly surfaceTextureBytes: number;
  /** Mipmapped allocations avoided among distinct, exact foliage images in this same set. */
  readonly reusedFoliageTextureBytes: number;
  readonly images: ReadonlySet<SurfaceImage>;
  readonly origin: ReturnType<typeof offset>;
  readonly binding: Binding;
  readonly templates: Map<ProjectedMesh, Mesh>;
  readonly casters: Mesh[];
  readonly center: Vector3;
  readonly size: Vector3;
  readonly span: number;
  readonly triangles: number;
  readonly retained: number;
}

interface Ready {
  readonly window: WindowLease;
  readonly overlapBytes: number;
  readonly retained: Mesh[];
  readonly departed: AbstractMesh[];
}

type Step = number | "wait" | "drain";
type Upload = Generator<Step, Ready>;

/**
 * Count submitted vertex payload separately from time. Typed arrays and video
 * memory do not have equal cost, and a very fast driver can enqueue substantial
 * work in milliseconds. A shared atlas is counted separately, by identity.
 */
function payload(part: ProjectedMesh, copies: number): number {
  return (
    part.positions.byteLength +
    part.indices.byteLength +
    (part.normals?.byteLength ?? part.positions.byteLength) +
    (part.colors?.byteLength ?? 0) +
    (part.courseWidth?.byteLength ?? 0) +
    (part.courseProfile?.byteLength ?? 0) +
    (part.surfaceMap?.uv.byteLength ?? 0) +
    (part.detail?.strength ? (part.flow ?? part.positions).byteLength : 0) +
    (copies > 1 ? 64 * copies : 0)
  );
}

// The same 96 MiB packet admission applies per projection. Bound the
// additional *overlap* as well: a pair of windows at most, not two copies
// of each retained page. This is an upload ledger, not a VRAM measurement;
// shared stage targets, shader programs and browser overhead are separate.
const OVERLAP_LIMIT = 2 * LIMITS.residentBytes;

function mipBytes(map: NonNullable<ProjectedMesh["surfaceMap"]>): number {
  let { width, height } = map;
  let total = map.rgba.byteLength;
  while (width > 1 || height > 1) {
    width = Math.max(1, width >> 1);
    height = Math.max(1, height >> 1);
    total += width * height * 4;
  }
  return total;
}

/** Babylon checks the camera's own render pass when drawing. Precompile
 * there, not in an unobserved default pass or the previous shadow pass. */
function drawable(mesh: Mesh, shadows?: ShadowGenerator): boolean {
  const engine = mesh.getEngine();
  const prior = engine.currentRenderPassId;
  try {
    engine.currentRenderPassId = mesh.getScene().activeCamera?.renderPassId ?? prior;
    if (!mesh.isReady(true)) return false;
    // Disabled candidates must not enter the old shadow list. Warm the
    // incoming casters explicitly instead of discovering them on first draw.
    const target = shadows?.getShadowMap();
    if (target && shadows) {
      for (const pass of target.renderPassIds) {
        engine.currentRenderPassId = pass;
        for (const sub of mesh.subMeshes) {
          const transparent = sub.getMaterial()?.needAlphaBlendingForMesh(mesh) ?? false;
          if (!shadows.isReady(sub, mesh.hasThinInstances, transparent)) return false;
        }
      }
    }
    return true;
  } finally {
    engine.currentRenderPassId = prior;
  }
}

/** One resumable plan shared by first mount and streaming. Only new
 * templates are writable. A bounded survey substitution can start only
 * after all uploads. Observer and binding remain authoritative. */
function* build(
  frame: FrameData,
  create: ReturnType<typeof surfaces>,
  fresh: Mesh[],
  old?: WindowLease,
  shadows?: ShadowGenerator,
  preview?: FacadePreview,
  darkness?: number,
): Upload {
  const origin = offset(frame.center),
    toLocal = observer(frame.center);
  const images = new Set<SurfaceImage>();
  const foliageOrigins = new Map<FoliageImage, Set<Uint8Array>>();
  let bytes = 0,
    surfaceTextureBytes = 0,
    reusedFoliageTextureBytes = 0,
    overlapBytes = old?.bytes ?? 0;
  const groups = new Map<ProjectedMesh, Instance[]>();
  const binding: Binding = new Map();
  const templates = new Map<ProjectedMesh, Mesh>();
  const casters: Mesh[] = [],
    retained: Mesh[] = [];
  const low = new Vector3(Infinity, Infinity, Infinity),
    high = low.negate();
  const translation = new Vector3(
    old ? old.origin[0] - origin[0] : 0,
    0,
    old ? old.origin[1] - origin[1] : 0,
  );
  const warming: WarmDraw[] = [];
  let ceiling = -Infinity;
  let triangles = 0,
    count = 0;
  const backdrop = [...(frame.surround ?? []), ...(frame.apron ? [frame.apron] : [])];
  const horizon = new Set(backdrop.flatMap((i) => i.meshes));
  const courts: TerraceViews = new Map();
  const drawList = [...frame.instances, ...backdrop];
  for (const [index, item] of drawList.entries()) {
    const parts = index < frame.instances.length && frame.lod < 2
      ? terraceViews(item, courts, old?.terraceViews)
      : item.meshes;
    for (const native of parts) {
      const part =
        item.providerId === PERIOD_LIGHT_PROVIDER
          ? create.periodFlame(native, item, darkness)
          : entryPathFixture(item)
            ? create.entryLens(native, item)
            : native;
      const previous = groups.get(part);
      if (previous) previous.push(item);
      else groups.set(part, [item]);
      triangles += part.indices.length / 3;
      if (++count % 128 === 0) yield 0;
    }
  }
  if (!groups.size)
    throw Error("No visible objects on this page. Fit your features or request another page.");
  for (const [part, instances] of groups) {
    const caster =
      !horizon.has(part) && (part.opacity ?? 1) >= 0.98 && !part.unlit && !part.background;
    const draw = payload(part, instances.length);
    const map = part.surfaceMap;
    const source = create.surfaceImage(part);
    const image = map && source && !images.has(source) ? mipBytes(map) : 0;
    const entry = part.entryCourses;
    const atlas = entry && !images.has(entry) ? entry.byteLength : 0;
    bytes += draw + image + atlas;
    surfaceTextureBytes += image;
    // Count only a second distinct incoming source in this draw set. A cached
    // canonical image from a departed window is not itself a saving here.
    if (map && source && !(source instanceof Uint8Array)) {
      let origins = foliageOrigins.get(source);
      if (!origins) foliageOrigins.set(source, (origins = new Set()));
      if (origins.size && !origins.has(map.rgba)) reusedFoliageTextureBytes += mipBytes(map);
      origins.add(map.rgba);
    }
    if (source) images.add(source);
    if (entry) images.add(entry);
    const candidate = old?.templates.get(part);
    const prior = candidate && old?.binding.get(candidate)?.instances;
    let mesh: Mesh;
    if (
      candidate &&
      prior &&
      prior.length === instances.length &&
      prior.every((item, k) => {
        const next = instances[k];
        // An impact creates a new occurrence object. If its per-draw
        // geometry and exact placement survived, only rebind picking.
        // A changed pose or instance order still needs fresh matrices.
        return item === next || (next?.params?.interior === true &&
          next.at === item.at && next.yaw === item.yaw && next.id === item.id &&
          next.providerId === item.providerId && next.classId === item.classId);
      })
    ) {
      mesh = candidate;
      retained.push(mesh);
    } else {
      const incoming =
        draw +
        (source && old?.images.has(source) ? 0 : image) +
        (entry && old?.images.has(entry) ? 0 : atlas);
      overlapBytes += incoming;
      if (overlapBytes > OVERLAP_LIMIT)
        throw RangeError(
          "Window upload exceeds the overlap budget. Reduce extent or native detail.",
        );
      mesh = create(part);
      fresh.push(mesh);
      if (old) mesh.setEnabled(false);
      const first = instances[0];
      if (!first) throw Error("Empty template group");
      if (instances.length === 1) {
        mesh.position = toLocal(first.at);
        mesh.rotation.y = first.yaw;
      } else {
        const transforms = new Float32Array(16 * instances.length);
        for (const [k, item] of instances.entries()) {
          Matrix.RotationY(item.yaw)
            .setTranslation(toLocal(item.at))
            .copyToArray(transforms, k * 16);
        }
        mesh.thinInstanceSetBuffer("matrix", transforms, 16, true);
        mesh.thinInstanceEnablePicking = true;
      }
      // The gallery daylight cube lives in group 0, only half a far
      // plane away along each axis. It writes no depth but, as an alpha
      // test draw, can overwrite already-drawn opaque terrain behind it.
      // Paint *all* land and stock together, after the sky and stars.
      mesh.renderingGroupId = 1;
      mesh.isPickable = !horizon.has(part);
      mesh.receiveShadows = !part.unlit && !horizon.has(part);
      mesh.freezeWorldMatrix();
      const shadow = caster ? shadows : undefined;
      if (old) warming.push([mesh, shadow]);
      yield incoming;
    }
    if (caster) casters.push(mesh);
    binding.set(mesh, { part, instances });
    templates.set(part, mesh);
    // Y is invariant under our XZ rebase. Include survey and thin-instance
    // bounds in the visual clearance, but never expand the native shadow fit.
    const box = mesh.getBoundingInfo().boundingBox;
    ceiling = Math.max(ceiling, box.maximumWorld.y);
    if (!horizon.has(part)) {
      // A retained mesh is still drawn at the OLD offset. Fit shadows
      // for the incoming window in advance without moving the live mesh.
      if (mesh === candidate) {
        low.minimizeInPlace(box.minimumWorld.add(translation));
        high.maximizeInPlace(box.maximumWorld.add(translation));
      } else {
        low.minimizeInPlace(box.minimumWorld);
        high.maximizeInPlace(box.maximumWorld);
      }
    }
    if (++count % 64 === 0) yield 0;
  }
  const departed: AbstractMesh[] = [];
  if (old) for (const mesh of old.binding.keys()) if (!binding.has(mesh)) departed.push(mesh);

  if (preview && old) yield* preview.prioritize(old, binding, warming);
  // WebGL can compile asynchronously. One pass over the not-yet-ready
  // draws per frame, never a busy spin. Do not publish a partially built
  // window if a shader cannot become ready.
  for (let pass = 0; warming.length; pass++) {
    if (pass >= 600) throw Error("The next window's materials did not compile.");
    yield pass ? "wait" : "drain";
    let write = 0;
    for (const pair of warming) {
      if (!drawable(...pair)) warming[write++] = pair;
      else preview?.ready(pair[0]);
      if (++count % 4 === 0) yield 0;
    }
    warming.length = write;
  }
  const center = high.add(low).scale(0.5),
    size = high.subtract(low);
  const span = Math.max(1, size.x, size.y, size.z);
  return {
    retained,
    departed,
    overlapBytes,
    window: {
      ...(frame.surround && {
        survey: { revision: frame.stats.revision, instances: frame.surround },
      }),
      ...(courts.size && { terraceViews: courts }),
      runway: surveyRunway(frame, ceiling),
      bytes,
      surfaceTextureBytes,
      reusedFoliageTextureBytes,
      images,
      origin,
      binding,
      templates,
      casters,
      center,
      size,
      span,
      triangles,
      retained: retained.length,
    },
  };
}

/** @param frame - First approved window. @param create - Scene factory.
 * @returns Cooperative access to the same initial upload as install().
 * The owner releases its whole scene on cancellation. A cold start has
 * no outgoing frame, so only costs (never warmup requests) can be yielded. */
export function* initialWindow(
  frame: FrameData,
  create: ReturnType<typeof surfaces>,
): Generator<number, WindowLease> {
  const work = build(frame, create, []);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value.window;
    yield typeof step.value === "number" ? step.value : 0;
  }
}

/** @param frame - Initial admitted window; no previous scene exists yet.
 * @param create - Scene-owned surface factory.
 * @returns The initial render and picking lease. */
export function install(frame: FrameData, create: ReturnType<typeof surfaces>): WindowLease {
  // First mount is already covered by the loading screen. A failed mount
  // tears down the entire scene, including any partially created meshes.
  const work = build(frame, create, []);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value.window;
  }
}

/** CPU wall time on the presentation thread, not GPU completion time. */
export interface UploadStats {
  slices: number;
  workMs: number;
  longestMs: number;
  largestBytes: number;
  overlapBytes: number;
  elapsedMs: number;
  /** First complete foreground façade relative to this upload, not generation. */
  firstFacadeMs?: number;
  facades?: number;
}
interface Pending {
  readonly stats: UploadStats;
  readonly started: number;
  readonly frame: FrameData;
  readonly from: WindowLease;
  readonly fresh: Mesh[];
  readonly work: Upload;
  readonly preview?: FacadePreview;
  readonly resolve: (frame: FrameData) => void;
  readonly reject: (failure: unknown) => void;
  waiting?: boolean;
  needsDrain?: boolean;
  ready?: Ready;
}

const SLICE_MS = 3;
const SLICE_STEPS = 64;
const SLICE_BYTES = 2 * 1024 * 1024;

/**
 * One incoming window per scene. The active window and its input mapping
 * remain authoritative through generation, allocation and compilation.
 * Disposal of the hidden outgoing meshes is incremental, and takes priority
 * over the next upload: quick reversals cannot queue three GPU windows.
 */
export class WindowStream {
  private ticket = 0;
  private last: UploadStats | undefined;

  /** The last committed preparation only; failed or cancelled work is not a scene. */
  get stats(): Readonly<UploadStats> | undefined {
    return this.last;
  }
  private pending: Pending | undefined;
  private retirement: Generator<void> | undefined;

  /** @param create - Same factory as the scene's first mount.
   * @param now - Monotonic clock, injectable for deterministic pacing tests.
   * @param shadows - The stage’s one static shadow pass, if present. */
  constructor(
    private readonly create: ReturnType<typeof surfaces>,
    private readonly now: () => number = () => performance.now(),
    private readonly shadows?: ShadowGenerator,
    private readonly darkness?: (frame: FrameData) => number,
  ) {}

  /** @param request - Work already dispatched to the bounded Worker pool.
   * @param from - The still visible presentation.
   * @param immediate - Start one normal bounded slice at worker handoff. Only
   * used for interactive building edits. Never issue shader queries here.
   * @returns Acceptance signal after staging and shader readiness. */
  async prepare(request: Promise<FrameData>, from: WindowLease, immediate = false): Promise<FrameData> {
    this.cancel();
    const stamp = this.ticket;
    const frame = await request;
    if (stamp !== this.ticket) throw new DOMException("Cancelled window", "AbortError");
    return new Promise((resolve, reject) => {
      const fresh: Mesh[] = [];
      const origin = offset(frame.center);
      const dx = from.origin[0] - origin[0],
        dz = from.origin[1] - origin[1];
      const preview =
        frame.radius &&
        frame.horizon &&
        frame.map.mode === "exterior" &&
        from.survey?.revision === frame.stats.revision &&
        (dx || dz)
          ? new FacadePreview(new Vector3(dx, 0, dz))
          : undefined;
      this.pending = {
        ...(preview && { preview }),
        stats: {
          slices: 0,
          workMs: 0,
          longestMs: 0,
          largestBytes: 0,
          overlapBytes: 0,
          elapsedMs: 0,
        },
        started: this.now(),
        frame,
        from,
        fresh,
        work: build(frame, this.create, fresh, from, this.shadows, preview, this.darkness?.(frame)),
        resolve,
        reject,
      };
      // A slow frame can be hundreds of milliseconds away. Spend at most
      // the usual 3 ms admission budget now, with the GPU fence closed.
      if (immediate) this.pump(false, false);
    });
  }

  private *retire(meshes: readonly AbstractMesh[]) {
    for (const mesh of meshes) {
      mesh.dispose();
      yield;
    }
    yield* this.create.sweep();
  }

  /** Revoke a late Worker delivery, in-flight upload or prepared speculation.
   * A partial candidate is never selectable and can be released lazily. */
  cancel() {
    this.ticket++;
    const pending = this.pending;
    this.pending = undefined;
    if (!pending) return;
    pending.preview?.restore();
    if (pending.fresh.length) this.retirement = this.retire(pending.fresh);
    pending.reject(new DOMException("Cancelled window", "AbortError"));
  }

  /** Only actual, completely warmed native substitutions. */
  get previewCount() {
    return this.pending?.preview?.count ?? 0;
  }

  /** No second readiness retry in the same frame, even on an idle host. */
  get canUseSpareTime() {
    const job = this.pending;
    return !!this.retirement || !!(job && !job.ready && !job.waiting && !job.needsDrain);
  }

  /** Do not start synchronous driver queries behind a backlog of draws. */
  get needsDrain() {
    return this.pending?.needsDrain ?? false;
  }

  /** One call per render opportunity, including when movement has stopped.
   * Check time, steps and submitted payload after every indivisible draw.
   * A slow GL call or an oversized single mesh can overshoot the target.
   * @param idle - No scene draw, held input or inertia on this tick.
   * @param clear - No presentation fences outstanding for shader warmup. */
  pump(idle = false, clear = true) {
    if (this.pending?.needsDrain) {
      if (!clear) return;
      this.pending.needsDrain = false;
    }
    if (!this.retirement && (!this.pending || this.pending.ready)) return;
    const start = this.now();
    // Give spare time to a stationary scene. An active camera always uses
    // the tighter limit; stationary slices still yield for the next input.
    const until = start + SLICE_MS * (idle ? 2 : 1);
    let bytes = 0;
    const stats = this.pending?.stats;
    try {
      for (let i = 0; i < SLICE_STEPS; i++) {
        if (this.retirement) {
          if (this.retirement.next().done) this.retirement = undefined;
        } else {
          const pending = this.pending;
          if (!pending || pending.ready) return;
          try {
            pending.waiting = false;
            const step = pending.work.next();
            if (step.done) {
              pending.ready = step.value;
              pending.stats.overlapBytes = step.value.overlapBytes;
              pending.stats.elapsedMs = this.now() - pending.started;
              pending.resolve(pending.frame);
              return;
            }
            if (step.value === "drain") {
              // No older draw is outstanding when the queue is already
              // clear. Stay in this slice, retaining the time and step caps.
              pending.needsDrain = true;
              if (!clear || i + 1 >= SLICE_STEPS || this.now() >= until) return;
              // Consume the clearance in this task only. If the slice ended
              // above, the next task must check the presentation queue anew.
              pending.needsDrain = false;
              continue;
            } else if (step.value === "wait") {
              pending.waiting = true;
              return;
            } else bytes += step.value;
          } catch (error) {
            pending.preview?.restore();
            this.pending = undefined;
            this.retirement = this.retire(pending.fresh);
            pending.reject(error);
            return;
          }
        }
        if (bytes >= SLICE_BYTES || this.now() >= until) return;
      }
    } finally {
      if (stats) {
        const current = this.pending;
        if (current?.preview?.count) {
          stats.firstFacadeMs ??= current.ready ? stats.elapsedMs : this.now() - current.started;
          stats.facades = current.preview.count;
        }
        const ms = this.now() - start;
        stats.slices++;
        stats.workMs += ms;
        stats.longestMs = Math.max(stats.longestMs, ms);
        stats.largestBytes = Math.max(stats.largestBytes, bytes);
      }
    }
  }

  /** @param frame - Exact candidate returned by prepare.
   * @returns Only clearance data; it is not an active camera or pick lease. */
  preparedRunway(frame: FrameData) {
    return this.pending?.frame === frame ? this.pending.ready?.window.runway : undefined;
  }

  /** @param frame - Exact object whose matching ticket flight accepted.
   * @returns A complete picking table, in the same tick as the observer shift. */
  commit(frame: FrameData): WindowLease {
    const job = this.pending;
    if (!job?.ready || job.frame !== frame) throw Error("Window is not ready to publish.");
    job.preview?.restore();
    const { window: next, departed, retained } = job.ready;
    const dx = job.from.origin[0] - next.origin[0],
      dz = job.from.origin[1] - next.origin[1];
    // Local building edits leave the observer origin unchanged. Skip a
    // synchronous world-matrix rebuild for every other draw in the city.
    if (dx || dz) for (const mesh of retained) {
      mesh.position.x += dx;
      mesh.position.z += dz;
      // freezeWorldMatrix() recomputes once even for a frozen mesh. An
      // explicit unfreeze would immediately repeat that work for the old pose.
      mesh.freezeWorldMatrix();
    }
    for (const mesh of departed) mesh.setEnabled(false);
    for (const mesh of job.fresh) mesh.setEnabled(true);
    this.pending = undefined;
    this.last = job.stats;
    if (departed.length) this.retirement = this.retire(departed);
    return next;
  }
}
