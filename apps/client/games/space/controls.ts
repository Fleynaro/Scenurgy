import { bindLook } from "../drive/look";
import { pauseOnUnlock, releaseDriveLock, requestDriveLock } from "../drive/lock";
import type { SpaceAction, SpaceHandle } from "./host";
import type { FlightCamera } from "./camera";
import type { SpaceInput } from "./physics";

const mapping = new Map<string, SpaceAction>([
  ["KeyW", "forward"],
  ["KeyS", "reverse"],
  ["KeyA", "left"],
  ["KeyD", "right"],
  ["ArrowLeft", "left"],
  ["ArrowRight", "right"],
  ["ArrowUp", "up"],
  ["ArrowDown", "down"],
  ["KeyQ", "rollLeft"],
  ["KeyE", "rollRight"],
  ["Space", "brake"],
  ["ShiftLeft", "boost"],
  ["ShiftRight", "boost"],
  ["KeyF", "fire"],
]);

/** Never reuse a pedal release for a touch or captured pointer. In a
 * right-handed +Z-forward camera, screen left is the model's +X. */
export class FlightInputs {
  private readonly physical = new Set<string>();
  private readonly touch = new Set<SpaceAction>();
  private mouse = false;
  private readonly state = {
    throttle: 0,
    pitch: 0,
    yaw: 0,
    roll: 0,
    brake: false,
    boost: false,
    fire: false,
  };
  /** @param code - Hardware key, independent of locale. @param held - Key edge. */
  key(code: string, held: boolean) {
    if (!mapping.has(code)) return false;
    if (held) this.physical.add(code);
    else this.physical.delete(code);
    return true;
  }
  /** @param action - One on-screen button. @param held - Pointer state. */
  press(action: SpaceAction, held: boolean) {
    if (held) this.touch.add(action);
    else this.touch.delete(action);
  }
  /** @param held - Primary mouse button, only inside pointer lock. */
  click(held: boolean) {
    this.mouse = held;
  }
  clearKeys() {
    this.mouse = false;
    this.physical.clear();
  }
  clear() {
    this.clearKeys();
    this.touch.clear();
  }
  private held(action: SpaceAction) {
    if (this.touch.has(action)) return true;
    for (const key of this.physical) if (mapping.get(key) === action) return true;
    return false;
  }
  /** @returns A reusable, read-only-to-consumers sample for all fixed ticks. */
  sample(): SpaceInput {
    const s = this.state;
    s.throttle = Number(this.held("forward")) - Number(this.held("reverse"));
    s.yaw = Number(this.held("left")) - Number(this.held("right"));
    s.pitch = Number(this.held("down")) - Number(this.held("up"));
    s.roll = Number(this.held("rollRight")) - Number(this.held("rollLeft"));
    s.brake = this.held("brake");
    s.boost = this.held("boost");
    s.fire = this.mouse || this.held("fire");
    return s;
  }
}

/** @param canvas - The only keyboard target. @param input - Session buffer.
 * @param view - Same pointer protocol as driving. @param actions - Game lifecycle.
 * @param enabled - Reject gestures during warm-up, pause and teardown. */
export function bindFlight(
  canvas: HTMLCanvasElement,
  input: FlightInputs,
  view: FlightCamera,
  actions: SpaceHandle,
  enabled: () => boolean,
) {
  const look = bindLook(canvas, view, enabled);
  function key(e: KeyboardEvent) {
    const down = e.type === "keydown";
    if (down && (!enabled() || e.ctrlKey || e.metaKey || e.altKey || e.isComposing)) return;
    if (!input.key(e.code, down)) {
      if (!down || e.repeat) return;
      if (e.code === "KeyC") actions.cycleCamera();
      else if (e.code === "KeyR") actions.reset();
      else return;
    }
    e.preventDefault();
  }
  function down(e: PointerEvent) {
    if (!enabled()) return;
    canvas.focus({ preventScroll: true });
    if (
      e.button === 0 &&
      !e.ctrlKey &&
      e.pointerType === "mouse" &&
      document.pointerLockElement === canvas
    )
      input.click(true);
  }
  function up(e: PointerEvent) {
    if (e.button === 0 || e.type === "pointercancel") input.click(false);
  }
  const clear = () => {
    input.clearKeys();
  };
  const pause = () => {
    actions.pause(true);
  };
  const hidden = () => {
    if (document.hidden) pause();
  };
  canvas.addEventListener("keydown", key);
  canvas.addEventListener("keyup", key);
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("blur", clear);
  window.addEventListener("blur", pause);
  document.addEventListener("visibilitychange", hidden);
  return {
    start() {
      pauseOnUnlock(canvas, pause);
      hidden();
    },
    reset() {
      look.cancel();
      input.clear();
    },
    /** @param value - Capture only on an explicit resume gesture. */
    paused(value: boolean) {
      if (value) releaseDriveLock(canvas);
      else {
        requestDriveLock(canvas);
        pauseOnUnlock(canvas, pause);
      }
    },
    dispose() {
      input.clear();
      look.dispose();
      releaseDriveLock(canvas);
      canvas.removeEventListener("keydown", key);
      canvas.removeEventListener("keyup", key);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("blur", clear);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", hidden);
    },
  };
}
