import type { Camera } from "@babylonjs/core/Cameras/camera";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import type { PickingInfo } from "@babylonjs/core/Collisions/pickingInfo";
import "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { OperationObservation } from "@scenurgy/telemetry";
import { bindFlightInput, PRECISION_SCALE } from "./input";
import type { Vec2, Vec3 } from "@scenurgy/contracts";
import type { FlightExpansion, FlightSession, FlightView } from "@scenurgy/player-sdk";
import { markFlightPick } from "./selection";
import type { FlightPick } from "./selection";

export type { FlightAction, FlightSession, FlightView } from "@scenurgy/player-sdk";
export type { FlightPick };

/** Stable low-cardinality diagnostic names for explicit player actions. */
export type FlightPhase = "renderer.flight.enter" | "renderer.flight.pick" | "renderer.flight.exit";
/** Host-parented optional observation, independent of the lifetime of native objects. */
export type FlightObserver = (phase: FlightPhase) => Pick<OperationObservation, "finish">;

/** The camera keeps logical metres in binary64 even when a renderer changes its local origin. */
export interface FlightEye {
  readonly position: Vec3;
  /** Yaw about +Y, pitch positive up. Both are radians. */
  readonly yaw: number;
  readonly pitch: number;
}

/** A disposable presentation-only handoff. The provider decides if a previously saved eye
 * still belongs to this edition and how far one can move while the next strip is pending. */
export interface FlightRange {
  /** @returns Optional checked explanation for a refused extension. */ reason?():
    | string
    | undefined;
  /** A checked continuation camera, if any. Never used by other views or ordinary flight. */
  readonly resume?: FlightEye;
  /** @returns Current state of this range; only the session can return to bounded flight. */
  status(): Exclude<ReturnType<FlightExpansion["status"]>, "off">;
  /** @param eye - Proposed logical X/Z. @returns The independently clamped
   * axes of current coverage. This is a pure query before predicting demand. */
  guard(eye: Vec2): Vec2;
  /** @param eye - Proposed X/Z for a free camera only, not traversal.
   * @returns Optional wider visual bounds; never used to admit picks or collisions. */
  observerGuard?(eye: Vec2): Vec2;
  /** @param proposed - Admitted point on the movement ray. @param travel - Horizontal
   * motion before clipping (gaze on the initial stationary frame).
   * @returns Safe logical eye and the current X/Z presentation origin, both in metres. */
  project(proposed: Vec3, travel: Vec2): { readonly position: Vec3; readonly origin: Vec2 };
  /** @param bookmark - Last logical eye on leave; undefined on an explicit camera reset.
   * Release all range-owned requests and graphics and restore the original projection. */
  close(bookmark?: FlightEye): void;
}

/**
 * Clip one movement segment, not each coordinate separately. Sliding along
 * a stalled window would keep integrating pitched descent while horizontal
 * travel was blocked, so arbitrary worker delays could put the eye underground.
 * @param range - Provider of the currently safe XZ rectangle.
 * @param from - Previous eye, before changing the renderer's local origin.
 * @param velocity - Attempted metres this frame. Omitted on an idle rebase.
 * @param lift - Explicit up/down component, normalized with the other controls.
 * @returns First edge crossing plus independent lift. Discard the remainder:
 * there is no stored movement to replay at the next successful handoff.
 */
function admitStep(range: FlightRange, from: Vector3, velocity?: Vector3, lift = 0): Vec3 {
  const x = from.x + (velocity?.x ?? 0),
    y = from.y + (velocity?.y ?? 0),
    z = from.z + (velocity?.z ?? 0);
  const [safeX, safeZ] = range.observerGuard?.([x, z]) ?? range.guard([x, z]);
  if (!velocity || (safeX === x && safeZ === z)) return [safeX, y, safeZ];
  // A cardinal ray can have a residual sin(π). Never shorten the rest of
  // the segment for that rounding residue; still use the exact safe axis.
  const negligible =
    Number.EPSILON *
    Math.max(Math.abs(velocity.x), Math.abs(velocity.z), Math.abs(velocity.y - lift));
  const stop = (a: number, b: number, edge: number, delta: number) =>
    a === b || b === edge || Math.abs(delta) <= negligible
      ? 1
      : Math.max(0, Math.min(1, (edge - a) / (b - a)));
  const tx = stop(from.x, x, safeX, velocity.x),
    tz = stop(from.z, z, safeZ, velocity.z);
  const t = Math.min(tx, tz);
  return [
    tx === t ? safeX : from.x + (safeX - from.x) * (t / tx),
    t === 1 ? y : from.y + lift + (velocity.y - lift) * t,
    tz === t ? safeZ : from.z + (safeZ - from.z) * (t / tz),
  ];
}

/** The renderer supplies only scale and its own mapping from native geometry to inspected data. */
interface FlightOptions<T> {
  /** Existing presentable scene and its single persistent engine. */
  readonly scene: Scene;
  /** A presenting host may tick controls each animation callback, even when
   * the GPU cannot yet accept another frame. Other hosts remain automatic. */
  readonly manual?: boolean;
  /** Canvas owning the full-viewport framebuffer. */
  readonly canvas: HTMLCanvasElement;
  /** Positive measured scene extent in metres, used for travel speed and clipping. */
  readonly span: number;
  /** @returns False if the current camera has exclusive regional ownership. */
  readonly mayEnter?: () => boolean;
  /** @param eye - Logical camera at explicit activation. @returns Scoped demand owner. */
  readonly expand?: (eye: FlightEye) => FlightRange;
  /** Optional renderer-parented diagnostics for handoffs and completed selections. */
  readonly observe?: FlightObserver;
  /** @param mesh - A visible, enabled mesh. @returns Whether it is current displayed content. */
  readonly accepts: (mesh: AbstractMesh) => boolean;
  /** @param hit - Closest native surface. @returns Live attribution, or null after invalidation. */
  readonly resolve: (hit: PickingInfo) => FlightPick<T> | null;
}

/** Bare TargetCameras have no input manager at runtime. For a managed camera, pausing the
 * manager directly preserves the original configuration and the orbit's inertial state.
 * @param camera - The previously active camera. @returns Its exact input reattachment, if needed. */
function pauseNativeInputs(camera: { readonly inputs?: Camera["inputs"] }): () => void {
  const inputs = camera.inputs;
  if (!inputs?.attachedToElement) return () => {};
  const noPreventDefault = inputs.noPreventDefault;
  inputs.detachElement();
  return () => {
    inputs.attachElement(noPreventDefault);
  };
}

/** Bind a lazy presentation-only camera to the existing scene. Walking, streaming requests,
 * simulation and World writes remain with the renderer and its host.
 * @param options - Measured scale, attached viewport and projection-specific picking callbacks.
 * @returns Reusable capability with one active camera and at most one highlight. */
export function createFlightView<T>(
  options: FlightOptions<T>,
): FlightView<T> & { readonly hasInput: boolean; advance: (present: boolean) => boolean } {
  let advance: ((present: boolean) => boolean) | undefined;
  const { scene, canvas, span } = options;
  if (!Number.isFinite(span) || span <= 0) throw new RangeError("Invalid flight extent");
  let current: FlightSession | undefined;
  let controls: ReturnType<typeof bindFlightInput> | undefined;
  let disposed = false;
  const sceneEnd = scene.onDisposeObservable.addOnce(() => {
    disposed = true;
    current?.exit();
  });

  /** Camera ownership and picks complete even if a diagnostic exporter throws. Only player
   * actions cross this boundary, so idle paints, movement and pointer drags emit no spans.
   * @param phase - Stable operation. @param run - Synchronous renderer operation.
   * @param reason - Bounded classification of its result. @returns The renderer result. */
  function measured<R>(phase: FlightPhase, run: () => R, reason: (result: R) => string): R {
    let observation: Pick<OperationObservation, "finish"> | undefined;
    try {
      observation = options.observe?.(phase);
    } catch {
      // A detached diagnostic host cannot veto an independently live scene.
    }
    if (!observation) return run();
    let outcome: "ok" | "error" = "error",
      classification = "Failed";
    try {
      const result = run();
      classification = reason(result);
      outcome = "ok";
      return result;
    } finally {
      try {
        observation.finish(outcome, classification);
      } catch {
        /* Camera work has already run. */
      }
    }
  }

  /** @param onPick - Listener bound to this entry only. @returns The new camera lease. */
  function enter(onPick: (value: T | null) => void): FlightSession {
    if (disposed || scene.isDisposed) throw new Error("Flight viewport released");
    if (options.mayEnter?.() === false) throw Error("Active pedestrian window");
    current?.exit();
    const previous = scene.activeCamera;
    if (!previous) throw new Error("Flight needs an active viewport camera");
    previous.getViewMatrix(true);
    const origin = previous.globalPosition.clone();
    const direction = previous.getForwardRay().direction;
    const entryYaw = Math.atan2(direction.x, direction.z);
    const entryPitch = Math.atan2(direction.y, Math.hypot(direction.x, direction.z));
    const camera = new TargetCamera("flight inspection", origin.clone(), scene, false);
    camera.fov = previous.fov;
    camera.fovMode = previous.fovMode;
    camera.layerMask = previous.layerMask;
    camera.minZ = Math.max(0.002, Math.min(previous.minZ, span * 0.0003, 0.06));
    camera.maxZ = Math.max(previous.maxZ, span * 12);
    const handedness = scene.useRightHandedSystem ? -1 : 1;
    let yaw = entryYaw,
      pitch = entryPitch,
      exited = false;
    camera.rotation.set(-pitch, yaw, 0);
    const resumeInputs = pauseNativeInputs(previous);
    scene.activeCamera = camera;
    let marker: AbstractMesh | undefined;
    let detachSource: (() => void) | undefined;

    /** Source replacement also releases the selected value, including async LOD or tile retirement. */
    function removeMarker(): void {
      detachSource?.();
      detachSource = undefined;
      if (marker && !marker.isDisposed()) marker.dispose();
      marker = undefined;
    }

    /** Release both sides of the selection once; a retired session owns no subsequent UI state. */
    function clearSelection(): void {
      if (!marker) return;
      removeMarker();
      onPick(null);
    }

    /** @param clientX - Screen-space CSS x. @param clientY - Screen-space CSS y. */
    function pick(clientX: number, clientY: number): "Outside" | "Hit" | "Miss" {
      const rect = canvas.getBoundingClientRect();
      const u = (clientX - rect.left) / rect.width,
        v = (clientY - rect.top) / rect.height;
      if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return "Outside";
      const engine = scene.getEngine();
      // Babylon removes hardware scaling internally. Normalizing to the real drawing buffer
      // also handles CSS resizing and renderers that independently cap their pixel budget.
      const scaling = engine.getHardwareScalingLevel();
      const hit = scene.pick(
        u * engine.getRenderWidth() * scaling,
        v * engine.getRenderHeight() * scaling,
        (mesh) =>
          mesh !== marker &&
          mesh.isEnabled() &&
          mesh.isVisible &&
          mesh.visibility > 0 &&
          (mesh.layerMask & camera.layerMask) !== 0 &&
          options.accepts(mesh),
        false,
        camera,
      );
      const source = hit.pickedMesh;
      const selected = hit.hit && source && hit.pickedPoint ? options.resolve(hit) : null;
      removeMarker();
      if (source && selected) {
        marker = markFlightPick(hit, selected);
        if (marker) {
          const observer = source.onDisposeObservable.addOnce(clearSelection);
          detachSource = () => source.onDisposeObservable.remove(observer);
          onPick(selected.value);
          return "Hit";
        }
      }
      onPick(null);
      return "Miss";
    }

    let visualChange = false;
    const input = bindFlightInput(
      canvas,
      (dx, dy) => {
        yaw += handedness * dx * 0.004;
        // Stay short of the vertical singularity so dragging across a pole cannot flip the right axis.
        const limit = Math.PI / 2 - 0.001;
        pitch = Math.max(-limit, Math.min(limit, pitch - dy * 0.004));
        if (options.manual) visualChange = true;
        else camera.rotation.set(-pitch, yaw, 0);
      },
      (x, y) => {
        // Selection is against the last submitted camera, not the newer
        // logical eye. A long press can finish after the last idle redraw.
        visualChange = true;
        measured(
          "renderer.flight.pick",
          () => pick(x, y),
          (result) => result,
        );
      },
    );
    controls = input;
    const engine = scene.getEngine();
    const velocity = Vector3.Zero();
    let range: FlightRange | undefined;
    const logical = origin.clone();
    const eye = (): FlightEye => ({ position: logical.asArray(), yaw, pitch });
    let travel: Vec2 = [Math.sin(yaw), Math.cos(yaw)];
    let presenting = true;
    const project = (step?: Vector3, lift = 0) => {
      if (!range) {
        if (step) logical.addInPlace(step);
        if (presenting) camera.position.copyFrom(logical);
        return;
      }
      const frame = range.project(admitStep(range, logical, step, lift), travel);
      logical.set(...frame.position);
      if (presenting)
        camera.position.set(logical.x - frame.origin[0], logical.y, logical.z - frame.origin[1]);
    };
    const stop = (remember: boolean) => {
      if (!range) return;
      const prior = range;
      range = undefined;
      prior.close(remember ? eye() : undefined);
      clearSelection();
    };
    const home = () => {
      input.clear();
      yaw = entryYaw;
      pitch = entryPitch;
      logical.copyFrom(origin);
      camera.position.copyFrom(origin);
      camera.rotation.set(-pitch, yaw, 0);
    };
    const expansion: FlightExpansion | undefined = options.expand && {
      status: () => range?.status() ?? "off",
      reason: () => range?.reason?.(),
      toggle: () => {
        if (exited || !options.expand) return;
        if (range) {
          stop(true);
          home();
          return;
        }
        clearSelection();
        range = options.expand(eye());
        if (range.resume) {
          logical.set(...range.resume.position);
          yaw = range.resume.yaw;
          pitch = range.resume.pitch;
          camera.rotation.set(-pitch, yaw, 0);
        }
        travel = [Math.sin(yaw), Math.cos(yaw)];
        project();
      },
    };
    const tick = () => {
      const held = input.sample();
      const forward = Number(held.has("forward")) - Number(held.has("back"));
      const side = Number(held.has("right")) - Number(held.has("left"));
      const lift = Number(held.has("up")) - Number(held.has("down"));
      if (!(forward || side || lift)) {
        // An asynchronous handoff can change origin under an idle camera.
        if (range) {
          travel = [0, 0];
          project();
        }
        return;
      }
      const sin = Math.sin(yaw),
        cos = Math.cos(yaw),
        horizontal = Math.cos(pitch);
      // RH views face local -Z, LH views +Z. The horizontal right vector must follow the
      // projection's screen X in both conventions. Vertical input always uses scene +Y.
      velocity.set(
        forward * sin * horizontal + side * handedness * cos,
        forward * Math.sin(pitch) + lift,
        forward * cos * horizontal - side * handedness * sin,
      );
      const seconds = Math.min(0.05, Math.max(0, engine.getDeltaTime() / 1000));
      // Precision takes priority when both modifiers are held.
      const rate = held.has("precision") ? PRECISION_SCALE : held.has("boost") ? 4 : 1;
      const distance = seconds * span * 0.35 * rate;
      const scale = distance / Math.max(1, velocity.length());
      velocity.scaleInPlace(scale);
      if (range) travel = [velocity.x, velocity.z];
      project(velocity, lift * scale);
    };
    // The default flight path remains bound to the Babylon draw. The
    // vector viewer has a separate animation clock: sample controls once
    // per tick and keep the pick camera on the last presented pose.
    const update = options.manual ? null : scene.onBeforeRenderObservable.add(tick);
    if (options.manual)
      advance = (present) => {
        const { x, y, z } = logical;
        presenting = present;
        try {
          tick();
        } finally {
          presenting = true;
        }
        const changed = visualChange || logical.x !== x || logical.y !== y || logical.z !== z;
        if (present && visualChange) {
          camera.rotation.set(-pitch, yaw, 0);
          visualChange = false;
        }
        return changed;
      };
    current = {
      ...(expansion && { expansion }),
      position: () => logical.asArray(),
      hold: (action, down) => {
        if (!exited) input.hold(action, down);
      },
      reset: () => {
        if (exited) return;
        stop(false);
        home();
      },
      clearSelection,
      exit: () => {
        if (exited) return;
        measured(
          "renderer.flight.exit",
          () => {
            exited = true;
            current = undefined;
            controls = undefined;
            stop(true);
            input.dispose();
            if (update) scene.onBeforeRenderObservable.remove(update);
            advance = undefined;
            const restore = !disposed && scene.activeCamera === camera && !previous.isDisposed();
            if (restore) {
              scene.activeCamera = previous;
              resumeInputs();
            } else if (scene.activeCamera === camera) {
              // Disposing Babylon's active camera automatically activates the first remaining one.
              // Revoke it explicitly on viewport closure so teardown cannot resurrect an old camera.
              scene.activeCamera = null;
            }
            camera.dispose();
            clearSelection();
            return restore ? "Restored" : "Released";
          },
          (result) => result,
        );
      },
    };
    return current;
  }
  return {
    advance: (present) => advance?.(present) ?? false,
    get hasInput() {
      return controls?.pending ?? false;
    },
    get active() {
      return current !== undefined;
    },
    enter: (onPick) =>
      measured(
        "renderer.flight.enter",
        () => enter(onPick),
        () => "Entered",
      ),
    clearSelection: () => current?.clearSelection(),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      scene.onDisposeObservable.remove(sceneEnd);
      current?.exit();
    },
  };
}
