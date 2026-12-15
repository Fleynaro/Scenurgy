import type { DriveInput } from "./physics-contract";
import type { PulseAction } from "../city/pulse";

export type Action = "forward" | "reverse" | "left" | "right" | "brake" | "sprint" | "jump";

const keys = new Map<string, Action>([
  ["KeyW", "forward"],
  ["ArrowUp", "forward"],
  ["KeyS", "reverse"],
  ["ArrowDown", "reverse"],
  ["KeyA", "left"],
  ["ArrowLeft", "left"],
  ["KeyD", "right"],
  ["ArrowRight", "right"],
  ["Space", "brake"],
  ["ShiftLeft", "sprint"],
  ["ShiftRight", "sprint"],
]);

/** Physical and touch controls have independent lifetimes. In particular,
 * lifting Up must not release W if the player is holding both keys. */
export class Pedals {
  private readonly down = new Set<string>();
  private readonly buttons = new Set<Action>();
  // A press can begin and end between two solver ticks. Persist the edge,
  // never the impulse: an airborne press must not survive until touchdown.
  private jumpKey = false;
  private jumpTouch = false;
  private readonly sample = { throttle: 0, steering: 0, handbrake: false, brake: 0 };
  /** @param code - Physical keyboard code. @param held - Press or release.
   * @returns Whether the event belongs to the game. */
  key(code: string, held: boolean): boolean {
    if (!keys.has(code)) return false;
    if (code === "Space" && held && !this.down.has(code)) this.jumpKey = true;
    if (held) this.down.add(code);
    else this.down.delete(code);
    return true;
  }
  /** @param action - Touch button name. @param held - Down or lifted/cancelled. */
  press(action: Action, held: boolean) {
    if (action === "jump" && held && !this.buttons.has(action)) this.jumpTouch = true;
    if (held) this.buttons.add(action);
    else this.buttons.delete(action);
  }
  /** @returns One rising edge for the walking controller only. The vehicle
   * still samples held Space as its handbrake until keyup. */
  consumeJump() {
    const jump = this.jumpKey || this.jumpTouch;
    this.jumpKey = this.jumpTouch = false;
    return jump;
  }
  /** Stop accepting stale commands on blur, pauses and respawns. */
  clearKeys() {
    this.jumpKey = false;
    this.down.clear();
  }
  clear() {
    this.clearKeys();
    this.jumpTouch = false;
    this.buttons.clear();
  }
  private held(action: Action) {
    if (this.buttons.has(action)) return true;
    for (const code of this.down) if (keys.get(code) === action) return true;
    return false;
  }
  get sprinting() {
    return this.held("sprint");
  }
  /** @returns One reusable input snapshot shared by a frame's fixed ticks.
   * Looking along +Z in the right-handed renderer, screen-right is −X.
   * Positive yaw moves +Z towards +X, hence A requests positive yaw. */
  read(): DriveInput {
    const power = this.held("forward"),
      reverse = this.held("reverse");
    this.sample.throttle = Number(power) - Number(reverse);
    this.sample.steering = Number(this.held("left")) - Number(this.held("right"));
    this.sample.handbrake = this.held("brake");
    this.sample.brake = Number(power && reverse);
    return this.sample;
  }
}

/** @param canvas - Keyboard focus boundary, not the containing document.
 * @param pedals - One reusable command buffer. @param actions - Host-only actions.
 * @returns Detach every listener when going back to the garage. */
export function bindControls(
  canvas: HTMLCanvasElement,
  pedals: Pedals,
  actions: {
    pause(value: boolean): void;
    paused(): boolean;
    reset(): void;
    cycleCamera(): void;
    interact?(): void;
    arcade?(action: PulseAction): void;
  },
) {
  function keyboard(e: KeyboardEvent) {
    const held = e.type === "keydown";
    if (
      held &&
      (document.activeElement !== canvas ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.isComposing ||
        actions.paused())
    )
      return;
    // Ignore OS repeats even immediately after a mode switch cleared the keys.
    if ((held && e.repeat && e.code === "Space") || pedals.key(e.code, held)) {
      e.preventDefault();
      return;
    }
    if (!held || e.repeat) return;
    if (e.code === "KeyR") actions.reset();
    else if (e.code === "KeyC") actions.cycleCamera();
    else if ((e.code === "KeyF" || e.code === "KeyE") && actions.interact) actions.interact();
    else if (actions.arcade && e.code === "KeyQ") actions.arcade("equip");
    else if (actions.arcade && e.code === "KeyT") actions.arcade("recharge");
    else if (actions.arcade && e.code === "Enter") actions.arcade("pulse");
    else return;
    e.preventDefault();
  }
  const primary = (e: PointerEvent) => {
    if (
      actions.arcade &&
      !actions.paused() &&
      e.button === 0 &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey &&
      document.pointerLockElement === canvas
    ) {
      actions.arcade("pulse");
      e.preventDefault();
    }
  };
  const focus = () => {
    canvas.focus({ preventScroll: true });
  };
  const clear = () => {
    pedals.clearKeys();
  };
  const blur = () => {
    actions.pause(true);
  };
  const visibility = () => {
    if (document.hidden) blur();
  };
  canvas.addEventListener("pointerdown", focus);
  if (actions.arcade) canvas.addEventListener("pointerdown", primary);
  canvas.addEventListener("keydown", keyboard);
  canvas.addEventListener("keyup", keyboard);
  canvas.addEventListener("blur", clear);
  window.addEventListener("blur", blur);
  document.addEventListener("visibilitychange", visibility);
  if (document.hidden) blur();
  else focus();
  return () => {
    pedals.clear();
    canvas.removeEventListener("pointerdown", focus);
    canvas.removeEventListener("pointerdown", primary);
    canvas.removeEventListener("keydown", keyboard);
    canvas.removeEventListener("keyup", keyboard);
    canvas.removeEventListener("blur", clear);
    window.removeEventListener("blur", blur);
    document.removeEventListener("visibilitychange", visibility);
  };
}
