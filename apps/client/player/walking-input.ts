/** Sampled local motion. Forward and right are observer-relative, yaw and pitch are radians. */
export interface WalkingIntent {
  readonly forward: number;
  readonly right: number;
  readonly turn: number;
  readonly lookX: number;
  readonly lookY: number;
}

/** @param canvas - The focus-scoped exploration viewport. @param pad - Visible container for directional touch controls.
 * @returns A bounded input source; this adapter cannot update a pose, issue World commands, or assume that a move succeeded. */
export function bindWalkingInput(canvas: HTMLCanvasElement, pad: HTMLElement) {
  const lifetime = new AbortController(),
    { signal } = lifetime;
  const codes = new Map([
    ["KeyW", "forward"],
    ["ArrowUp", "forward"],
    ["KeyS", "back"],
    ["ArrowDown", "back"],
    ["KeyA", "left"],
    ["KeyD", "right"],
    ["ArrowLeft", "turnLeft"],
    ["ArrowRight", "turnRight"],
  ]);
  const keys = new Set<string>(),
    pointers = new Map<number, { direction: string; sampled: boolean }>(),
    pulses = new Set<string>();
  let look: { id: number; x: number; y: number } | undefined;
  let dx = 0,
    dy = 0;
  /** Focus loss, tab suspension and returning to orbit revoke all held input. */
  function clear(): void {
    keys.clear();
    pointers.clear();
    pulses.clear();
    look = undefined;
    dx = dy = 0;
  }
  const key = (e: KeyboardEvent): void => {
    const modified = e.altKey || e.ctrlKey || e.metaKey;
    if (e.type === "keyup") {
      // A modifier may have changed since keydown. Always release our own held
      // key while preserving the browser's handling of unclaimed shortcuts.
      if (keys.delete(e.code) && !modified) e.preventDefault();
      return;
    }
    const value = codes.get(e.code);
    if (pad.hidden || !value || modified) return;
    e.preventDefault();
    if (!e.repeat) {
      keys.add(e.code);
      pulses.add(value);
    }
  };
  canvas.addEventListener("keydown", key, { signal });
  canvas.addEventListener("keyup", key, { signal });
  canvas.addEventListener("blur", clear, { signal });
  window.addEventListener("blur", clear, { signal });
  document.addEventListener("visibilitychange", clear, { signal });
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (pad.hidden || look || e.button !== 0) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (look?.id !== e.pointerId) return;
      dx += e.clientX - look.x;
      dy += e.clientY - look.y;
      look.x = e.clientX;
      look.y = e.clientY;
    },
    { signal },
  );
  const stopLook = (e: PointerEvent): void => {
    if (look?.id === e.pointerId) look = undefined;
  };
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"] as const)
    canvas.addEventListener(event, stopLook, { signal });
  for (const [direction, label] of [
    ["left", "Strafe left"],
    ["forward", "Walk forward"],
    ["back", "Walk back"],
    ["right", "Strafe right"],
  ] as const) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button !== 0) return;
        // Retain canvas focus so a second finger can keep looking while the first moves.
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { direction, sampled: false });
      },
      { signal },
    );
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"] as const)
      button.addEventListener(
        event,
        (e) => {
          const held = pointers.get(e.pointerId);
          // Synthesize one tick only for a completed tap between samples. Cancel
          // and premature capture loss abandon just this contact. The ordinary
          // lostpointercapture following pointerup cannot erase another tap.
          if (e.type === "pointerup" && held && !held.sampled) pulses.add(held.direction);
          pointers.delete(e.pointerId);
        },
        { signal },
      );
    button.addEventListener(
      "click",
      (e) => {
        // Keyboard and assistive-tech activation supply a real one-tick tap without a pointer.
        // Chromium also emits detail=0 on a native touch click. Its pointerType
        // identifies the gesture already consumed on pointerup, including a sampled hold.
        if (e.detail === 0 && !(e instanceof PointerEvent && e.pointerType)) pulses.add(direction);
      },
      { signal },
    );
    pad.append(button);
  }
  return {
    clear,
    /** @returns One fixed tick of input. A short tap between frames survives for one tick,
     * and repeated browser events or multiple fingers cannot multiply the command speed. */
    sample(): WalkingIntent {
      const down = new Set(pulses);
      for (const id of keys) {
        const value = codes.get(id);
        if (value) down.add(value);
      }
      for (const held of pointers.values()) {
        down.add(held.direction);
        held.sampled = true;
      }
      const axis = (plus: string, minus: string) =>
        Number(down.has(plus)) - Number(down.has(minus));
      const result = {
        forward: axis("forward", "back"),
        right: axis("right", "left"),
        turn: axis("turnRight", "turnLeft"),
        lookX: dx * 0.004,
        lookY: -dy * 0.004,
      };
      dx = dy = 0;
      pulses.clear();
      return result;
    },
    /** Release every DOM listener, pending input and local control. */
    dispose(): void {
      lifetime.abort();
      clear();
      pad.remove();
    },
  };
}
