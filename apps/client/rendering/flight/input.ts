import type { FlightAction } from "@scenurgy/player-sdk";

export type { FlightAction } from "@scenurgy/player-sdk";

/** One quarter of cruising speed makes close passes easier without affecting zoom. */
export const PRECISION_SCALE = 0.25;

const bindings = new Map<string, FlightAction>([
  ["KeyW", "forward"],
  ["KeyS", "back"],
  ["KeyA", "left"],
  ["KeyD", "right"],
  ["KeyE", "up"],
  ["Space", "up"],
  ["KeyQ", "down"],
  ["KeyC", "down"],
  ["ShiftLeft", "boost"],
  ["ShiftRight", "boost"],
  ["AltLeft", "precision"],
  ["AltRight", "precision"],
]);

/** Bind input only while its camera owns this canvas. Capturing claimed events prevents the
 * existing orbit, ground and terrain adapters from acting on the same gesture.
 * @param canvas - Focusable viewport surface, in its owning document.
 * @param look - Receives horizontal and downward drag displacement in CSS pixels.
 * @param pick - Receives viewport CSS coordinates of a completed primary click or tap.
 * @returns Held actions, one-frame taps and an idempotent input release. */
export function bindFlightInput(
  canvas: HTMLCanvasElement,
  look: (dx: number, dy: number) => void,
  pick: (x: number, y: number) => void,
) {
  const lifetime = new AbortController();
  const capture = { capture: true, signal: lifetime.signal };
  const document = canvas.ownerDocument;
  const priorTab = canvas.getAttribute("tabindex");
  const priorTouch = canvas.style.touchAction;
  const keys = new Map<string, FlightAction>();
  const pad = new Set<FlightAction>();
  const taps = new Set<FlightAction>();
  const actions = new Set<FlightAction>();
  let pointerChange = false;
  let pointer:
    | { id: number; startX: number; startY: number; x: number; y: number; dragged: boolean }
    | undefined;

  /** @param event - A gesture owned exclusively by the active flight canvas. */
  function claim(event: Event): void {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  /** Revoke pointer capture before relinquishing the canvas or suspending this input. */
  function releasePointer(): void {
    const id = pointer?.id;
    pointer = undefined;
    if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }

  /** Focus loss drops pending taps as well as held keys so resuming cannot jump the camera. */
  function clear(): void {
    pointerChange = false;
    keys.clear();
    pad.clear();
    taps.clear();
    releasePointer();
  }

  canvas.tabIndex = 0;
  canvas.style.touchAction = "none";
  canvas.addEventListener(
    "keydown",
    (event) => {
      const action = bindings.get(event.code);
      if (!action || event.ctrlKey || event.metaKey || event.getModifierState("AltGraph")) return;
      // Only an Alt pressed inside this flight canvas owns the slow modifier.
      // Browser/OS shortcuts and Alt held before focus are not camera input.
      if (event.altKey && action !== "precision" && !keys.has("AltLeft") && !keys.has("AltRight"))
        return;
      claim(event);
      if (event.repeat || keys.has(event.code)) return;
      keys.set(event.code, action);
      if (action !== "precision") taps.add(action);
    },
    capture,
  );
  canvas.addEventListener(
    "keyup",
    (event) => {
      // Physical keys remain distinct when two aliases for the same action are held together.
      if (keys.delete(event.code)) claim(event);
    },
    capture,
  );
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0 || pointer) return;
      claim(event);
      canvas.focus({ preventScroll: true });
      pointer = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        x: event.clientX,
        y: event.clientY,
        dragged: false,
      };
      canvas.setPointerCapture(event.pointerId);
    },
    capture,
  );
  canvas.addEventListener(
    "pointermove",
    (event) => {
      if (!pointer || pointer.id !== event.pointerId) return;
      claim(event);
      // Retain the maximum excursion: a drag returning to its starting pixel is still a drag.
      if (
        !pointer.dragged &&
        Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) < 5
      )
        return;
      pointer.dragged = true;
      pointerChange = true;
      look(event.clientX - pointer.x, event.clientY - pointer.y);
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    },
    capture,
  );
  canvas.addEventListener(
    "pointerup",
    (event) => {
      if (!pointer || pointer.id !== event.pointerId) return;
      claim(event);
      const tap =
        !pointer.dragged &&
        Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) < 5;
      releasePointer();
      pointerChange = true;
      if (tap) pick(event.clientX, event.clientY);
    },
    capture,
  );
  for (const type of ["lostpointercapture", "pointercancel"] as const) {
    canvas.addEventListener(
      type,
      (event) => {
        if (pointer?.id === event.pointerId) releasePointer();
      },
      capture,
    );
  }
  canvas.addEventListener("click", claim, capture);
  canvas.addEventListener("wheel", claim, { ...capture, passive: false });
  canvas.addEventListener("blur", clear, capture);
  document.defaultView?.addEventListener("blur", clear, { signal: lifetime.signal });
  document.addEventListener("visibilitychange", clear, { signal: lifetime.signal });
  canvas.focus({ preventScroll: true });
  return {
    // Reading this flag must not consume a completed tap. A busy renderer can
    // skip idle repaints while still reacting on the next tick to every input.
    get pending() {
      return pointerChange || keys.size > 0 || pad.size > 0 || taps.size > 0;
    },
    /** @param action - Movement pad action. @param down - True on press, false on release. */
    hold(action: FlightAction, down: boolean): void {
      if (down && !pad.has(action)) {
        pad.add(action);
        if (action !== "precision") taps.add(action);
      } else if (!down) pad.delete(action);
    },
    /** @returns Current actions, valid until the next paint. A short completed tap survives one frame. */
    sample(): ReadonlySet<FlightAction> {
      pointerChange = false;
      actions.clear();
      for (const action of keys.values()) actions.add(action);
      for (const action of pad) actions.add(action);
      for (const action of taps) actions.add(action);
      taps.clear();
      return actions;
    },
    clear,
    /** Remove only these listeners and restore the previous focus and touch attributes. */
    dispose(): void {
      if (lifetime.signal.aborted) return;
      lifetime.abort();
      clear();
      if (priorTab === null) canvas.removeAttribute("tabindex");
      else canvas.setAttribute("tabindex", priorTab);
      canvas.style.touchAction = priorTouch;
    },
  };
}
