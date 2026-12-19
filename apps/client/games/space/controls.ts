import { bindLook } from "../drive/look";
import { pauseOnUnlock, releaseDriveLock, requestDriveLock } from "../drive/lock";
import type { SpaceAction, SpaceHandle } from "./host";
import type { FlightCamera } from "./camera";
import type { SpaceInput } from "./physics";

import { classicKeys, type FlightScheme } from "./scheme";

// Prevent browser Alt shortcuts; accept only the manoeuvre bindings that
// have meaning during a held roll. Focus guarding still leaves normal
// browser shortcuts alone when the user is outside the flight viewport.
const manoeuvre = new Set<string>([
  "KeyW", "KeyA", "KeyD", "KeyF", "KeyB", "KeyC", "KeyV", classicKeys.look,
  ...classicKeys.brake, ...classicKeys.boost,
]);
const mapping = new Map<string, SpaceAction>([
  ["KeyW", "forward"],
  // Roll around local +Z; keep mouse pitch and yaw active during a bank.
  ["KeyA", "rollLeft"],
  ["KeyD", "rollRight"],
  ["KeyF", "fire"],
]);

/** Never reuse a pedal release for a touch or captured pointer. In a
 * right-handed +Z-forward camera, screen left is the model's +X. */
export class FlightInputs {
  /** @param _legacyScheme - Accepted for old callers; always Classic now. */
  constructor(_legacyScheme?: FlightScheme) {}

  get lookKey() {
    return classicKeys.look;
  }
  private action(code: string): SpaceAction | undefined {
    for (const key of classicKeys.boost) if (key === code) return "boost";
    for (const key of classicKeys.autoRoll) if (key === code) return "autoRoll";
    for (const key of classicKeys.brake) if (key === code) return "brake";
    return mapping.get(code);
  }

  private readonly physical = new Set<string>();
  private readonly touch = new Set<SpaceAction>();
  private mouse = false;
  private trickPresses = 0;
  private trickBlocked = false;
  private trickBrakeEdge = false;
  private readonly trick = { presses: 0, blocked: false };
  // Relative motion is a bounded angular displacement, not a sticky axis.
  // RAF can present several ticks or none; only fixed ticks spend the delta.
  private yawRemaining = 0;
  private pitchRemaining = 0;
  /** @param dx - Rightward viewport fraction. @param dy - Downward fraction.
   * @param bank - Displayed camera twist, radians in the transported frame.
   * Convert each gesture once, when it arrives. If the craft rolls while a
   * flick is being consumed, its outstanding angle must not turn in a spiral. */
  steer(dx: number, dy: number, bank = 0) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(bank)) return;
    const c = Math.cos(bank),
      s = Math.sin(bank);
    this.pitchRemaining += (c * dy + s * dx) * Math.PI;
    this.yawRemaining += (s * dy - c * dx) * Math.PI;
  }
  /** Drop pending motion on focus loss, pause and view-only gestures. */
  centre() {
    this.yawRemaining = this.pitchRemaining = 0;
  }
  private readonly state: {
    -readonly [K in keyof SpaceInput]: SpaceInput[K];
  } = {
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
    const action = this.action(code);
    if (!action) return false;
    const before = this.rolling;
    if (held) this.physical.add(code);
    else this.physical.delete(code);
    if (action === "autoRoll") this.rollEdge(before);
    if (held && action === "brake") this.cancelTrickEdge();
    return true;
  }
  /** @param action - One on-screen button. @param held - Pointer state. */
  press(action: SpaceAction, held: boolean) {
    const before = this.rolling;
    if (held) this.touch.add(action);
    else this.touch.delete(action);
    if (action === "autoRoll") this.rollEdge(before);
    if (held && action === "brake") this.cancelTrickEdge();
  }
  private cancelTrickEdge() {
    this.trickPresses = 0;
    this.trickBrakeEdge = true;
  }
  private rollEdge(before: boolean) {
    if (!before && this.rolling && !this.trickBlocked && !this.held("brake"))
      this.trickPresses = Math.min(2, this.trickPresses + 1);
  }
  /** View-only input cannot arm or replay a scripted roll. */
  blockTricks(blocked: boolean) {
    this.trickBlocked = blocked;
    this.trickPresses = 0;
  }
  /** @param held - Primary mouse button, only inside pointer lock. */
  click(held: boolean) {
    this.mouse = held;
  }
  clearKeys() {
    this.centre();
    this.mouse = false;
    this.trickPresses = 0;
    this.trickBrakeEdge = false;
    this.physical.clear();
  }
  clear() {
    this.clearKeys();
    this.touch.clear();
    this.trickBlocked = false;
  }
  private held(action: SpaceAction) {
    if (this.touch.has(action)) return true;
    for (const key of this.physical) if (this.action(key) === action) return true;
    return false;
  }
  /** @returns Whether the powered roll button is physically or virtually held. */
  get rolling() {
    return this.held("autoRoll");
  }
  /** @param dt - Admitted simulation seconds; omit to peek without consuming input.
   * @param turnRate - This hull's maximum radians/second, matching Ship.begin.
   * @returns Borrowed input, valid until the next call. */
  sample(dt = 0, turnRate = 1): SpaceInput {
    const s = this.state;
    s.brake = this.held("brake");
    // Keep the held boost key visible to the reserve even while braking.
    // Holding brake must not accidentally make the gauge start charging.
    s.boostHeld = this.held("boost");
    s.boost = !s.brake && s.boostHeld;
    s.autoRoll = this.rolling;
    this.trick.presses = s.brake || this.trickBlocked ? 0 : this.trickPresses;
    this.trick.blocked = this.trickBlocked || this.trickBrakeEdge;
    s.trick = this.trick;
    if (s.brake || dt > 0) this.trickPresses = 0;
    if (dt > 0) this.trickBrakeEdge = false;
    s.throttle = Number(!s.brake && this.held("forward"));
    s.yaw = s.pitch = 0;
    s.roll = Number(this.held("rollRight")) - Number(this.held("rollLeft"));
    const delta = Math.hypot(this.yawRemaining, this.pitchRemaining);
    if (s.brake) this.centre();
    else if (delta > 0 && dt > 0 && turnRate > 0) {
      const step = turnRate * dt;
      // A large flick on a slow capital ship must not leave seconds of
      // uncommanded rotation. Keep at most 0.42 s of queued stick motion.
      const remaining = Math.min(delta, turnRate * 0.42);
      const fraction = Math.min(1, remaining / step) / delta;
      s.yaw += this.yawRemaining * fraction;
      s.pitch += this.pitchRemaining * fraction;
      const keep = remaining - step > 1e-9 ? (remaining - step) / delta : 0;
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
  walking?: () => Pick<import("./boarding-walk").HangarWalk, "turn" | "key" | "clear"> | undefined,
) {
  let looking = false;
  /** @param held - Hold Z for view-only motion in any camera mode.
   * Never replay a pending mouse turn when transferring ownership. */
  function freeLook(held: boolean) {
    looking = held;
    input.centre();
    input.blockTricks(held);
    view.hold(held);
  }
  const look = bindLook(
    canvas,
    {
      turn(dx, dy) {
        const deck = walking?.();
        if (deck) deck.turn(dx, dy);
        else if (looking) view.turn(dx, dy);
        else input.steer(dx, dy, view.screenBank);
      },
      zoom(amount) {
        if (!walking?.()) view.zoom(amount);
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
    const altButton = classicKeys.autoRoll.some((code) => code === e.code);
    const manoeuvring = input.rolling && manoeuvre.has(e.code);
    if (down && (!active || e.ctrlKey || e.metaKey || e.isComposing ||
      (e.altKey && !altButton && !manoeuvring))) return;
    if (down && e.repeat) {
      if (e.code === "Space" || altButton || manoeuvring) e.preventDefault();
      return;
    }
    const deck = walking?.();
    if (deck) {
      if (deck.key(e.code, down)) { if (active) e.preventDefault(); }
      else if (down && e.code === "KeyR") { actions.reset(); e.preventDefault(); }
      return;
    }
    if (e.code === input.lookKey) {
      if (looking !== down) freeLook(down);
      if (active) e.preventDefault();
      return;
    }
    if (!input.key(e.code, down)) {
      if (!down) return;
      if (e.code === "KeyC" || e.code === "KeyV") actions.cycleCamera();
      else if (e.code === "KeyB") actions.cycleEmitter();
      else if (e.code === "KeyR") actions.reset();
      else return;
    }
    if (active) e.preventDefault();
  }
  function down(e: PointerEvent) {
    if (!enabled()) return;
    canvas.focus({ preventScroll: true });
    if (
      !walking?.() &&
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
    walking?.()?.clear();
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
      walking?.()?.clear();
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
