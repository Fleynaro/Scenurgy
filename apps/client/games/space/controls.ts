import { bindLook } from "../drive/look";
import { pauseOnUnlock, releaseDriveLock, requestDriveLock } from "../drive/lock";
import type { SpaceAction, SpaceHandle } from "./host";
import type { FlightCamera } from "./camera";
import type { SpaceInput } from "./physics";

const mapping = new Map<string, SpaceAction>([
  ["KeyW", "forward"],
  ["KeyS", "reverse"],
  // Roll around local +Z; keep mouse pitch and yaw active during a bank.
  ["KeyA", "rollLeft"],
  ["KeyD", "rollRight"],
  ["ArrowLeft", "left"],
  ["ArrowRight", "right"],
  ["ArrowUp", "up"],
  ["ArrowDown", "down"],
  ["KeyQ", "left"],
  ["KeyE", "right"],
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
  // Relative motion is a bounded angular displacement, not a sticky axis.
  // RAF can present several ticks or none; only fixed ticks spend the delta.
  private yawRemaining = 0;
  private pitchRemaining = 0;
  /** @param dx - Rightward viewport fraction. @param dy - Downward fraction.
   * A sweep of half the viewport requests a quarter turn. Saturation is
   * applied in simulation time, not per mouse event or per rendered frame. */
  steer(dx: number, dy: number) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    if (!this.held("left") && !this.held("right")) this.yawRemaining -= dx * Math.PI;
    if (!this.held("up") && !this.held("down")) this.pitchRemaining += dy * Math.PI;
  }
  /** Drop pending motion on focus loss, pause and view-only gestures. */
  centre() {
    this.yawRemaining = this.pitchRemaining = 0;
  }
  /** @param action - Digital axes take precedence even for very short taps. */
  private override(action: SpaceAction) {
    if (action === "left" || action === "right") this.yawRemaining = 0;
    if (action === "up" || action === "down") this.pitchRemaining = 0;
  }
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
    const action = mapping.get(code);
    if (!action) return false;
    if (held) {
      this.override(action);
      this.physical.add(code);
    } else this.physical.delete(code);
    return true;
  }
  /** @param action - One on-screen button. @param held - Pointer state. */
  press(action: SpaceAction, held: boolean) {
    if (held) {
      this.override(action);
      this.touch.add(action);
    } else this.touch.delete(action);
  }
  /** @param held - Primary mouse button, only inside pointer lock. */
  click(held: boolean) {
    this.mouse = held;
  }
  clearKeys() {
    this.centre();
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
  /** @param dt - Admitted simulation seconds; omit to peek without consuming input.
   * @param turnRate - This hull's maximum radians/second, matching Ship.begin.
   * @returns Borrowed input, valid until the next call. */
  sample(dt = 0, turnRate = 1): SpaceInput {
    const s = this.state;
    s.brake = this.held("brake");
    s.boost = !s.brake && this.held("boost");
    const forward = this.held("forward"),
      reverse = this.held("reverse");
    // Boost alone should move a resting ship. Reverse + boost remains reverse;
    // braking wins over all powered motion, including the engine display.
    s.throttle = s.brake ? 0 : Number(forward || (s.boost && !reverse)) - Number(reverse);
    s.yaw = Number(this.held("left")) - Number(this.held("right"));
    s.pitch = Number(this.held("down")) - Number(this.held("up"));
    s.roll = Number(this.held("rollRight")) - Number(this.held("rollLeft"));
    const delta = Math.hypot(this.yawRemaining, this.pitchRemaining);
    if (delta > 0 && dt > 0 && turnRate > 0) {
      const step = turnRate * dt;
      // A large flick on a slow capital ship must not leave seconds of
      // uncommanded rotation. Keep at most 0.42 s of queued stick motion.
      const remaining = Math.min(delta, turnRate * 0.42);
      const fraction = Math.min(1, remaining / step) / delta;
      s.yaw += this.yawRemaining * fraction;
      s.pitch += this.pitchRemaining * fraction;
      // The physics lane normalises the combined stick, including roll.
      // Only deduct the part of the requested turn that was actually sent.
      const spent = Math.min(remaining, step) / Math.max(1, Math.hypot(s.yaw, s.pitch, s.roll));
      const keep = remaining - spent > 1e-9 ? (remaining - spent) / delta : 0;
      this.yawRemaining *= keep;
      this.pitchRemaining *= keep;
    }
    s.fire = this.mouse || this.held("fire");
    return s;
  }
}

/** @param canvas - Owner of this flight's pointer and keyboard. @param input - Session buffer.
 * @param view - Same pointer protocol as driving. @param actions - Game lifecycle.
 * @param enabled - Reject gestures during warm-up, pause and teardown. */
export function bindFlight(
  canvas: HTMLCanvasElement,
  input: FlightInputs,
  view: FlightCamera,
  actions: SpaceHandle,
  enabled: () => boolean,
) {
  let looking = false;
  /** @param held - Hold Z for view-only motion in any camera mode.
   * Never replay a pending mouse turn when transferring ownership. */
  function freeLook(held: boolean) {
    looking = held;
    input.centre();
    view.hold(held);
  }
  const look = bindLook(
    canvas,
    {
      turn(dx, dy) {
        if (looking) view.turn(dx, dy);
        else input.steer(dx, dy);
      },
      zoom(amount) {
        view.zoom(amount);
      },
      hold() {
        // A touch drag can end between two ticks. Leave the angular delta
        // queued on pointer-up; the key, not the drag, owns free look.
      },
      reset() {
        freeLook(false);
        view.reset();
      },
    },
    enabled,
  );
  const doc = canvas.ownerDocument;
  function key(e: KeyboardEvent) {
    const down = e.type === "keydown";
    // Pointer lock and keyboard focus are independent in browsers. Retain
    // flight when focus falls back to body, never hijack form controls.
    const active =
      enabled() &&
      (doc.activeElement === canvas ||
        doc.activeElement === doc.body ||
        doc.activeElement === null);
    if (down && (!active || e.ctrlKey || e.metaKey || e.altKey || e.isComposing)) return;
    if (e.code === "KeyZ") {
      if (!e.repeat && looking !== down) freeLook(down);
      if (active) e.preventDefault();
      return;
    }
    if (!input.key(e.code, down)) {
      if (!down || e.repeat) return;
      if (e.code === "KeyC") actions.cycleCamera();
      else if (e.code === "KeyR") actions.reset();
      else return;
    }
    if (active) e.preventDefault();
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
    freeLook(false);
    input.clearKeys();
  };
  const pause = () => {
    actions.pause(true);
  };
  const hidden = () => {
    if (document.hidden) pause();
  };
  window.addEventListener("keydown", key);
  window.addEventListener("keyup", key);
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
      freeLook(false);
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
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("blur", clear);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", hidden);
    },
  };
}
