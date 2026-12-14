import { acceptDriveMotion, requestDriveLock } from "./lock";
import type { DriveCamera } from "./camera";

/** @param canvas - Only pointers starting inside the scene belong to us.
 * @param view - Presentation, never steering or simulation.
 * @param enabled - False during loading, pause and teardown.
 * @returns Cancel on changes of mode, focus, or session ownership. */
export function bindLook(
  canvas: HTMLCanvasElement,
  view: Pick<DriveCamera, "hold" | "turn" | "zoom" | "reset">,
  enabled: () => boolean,
) {
  let pointer: number | undefined,
    zooming = false,
    dragged = false,
    x = 0,
    y = 0,
    width = 1,
    height = 1;
  function down(e: PointerEvent) {
    // Do not check isPrimary: a first finger can be holding Accelerate.
    if (!enabled() || pointer !== undefined || e.button !== 0 || e.metaKey || e.altKey) return;
    if (canvas.ownerDocument.pointerLockElement === canvas) return;
    dragged = false;
    canvas.setPointerCapture(e.pointerId);
    pointer = e.pointerId;
    zooming = e.ctrlKey;
    x = e.clientX;
    y = e.clientY;
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    view.hold(true);
    e.preventDefault();
  }
  function cancel() {
    if (pointer === undefined) return;
    const id = pointer;
    pointer = undefined;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    view.hold(false);
  }
  function finish(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    cancel();
    // A deliberate mouse click retries a rejected launch. A drag, a
    // Ctrl-zoom or touch gesture must never turn into a capture request.
    if (enabled() && e.type === "pointerup" && e.pointerType === "mouse" && !zooming && !dragged)
      requestDriveLock(canvas);
  }
  function relative(e: MouseEvent) {
    if (!enabled() || canvas.ownerDocument.pointerLockElement !== canvas) return;
    const dx = e.movementX / Math.max(1, canvas.clientWidth),
      dy = e.movementY / Math.max(1, canvas.clientHeight);
    if ((!dx && !dy) || !acceptDriveMotion(canvas, dx, dy)) return;
    if (e.ctrlKey && e.buttons & 1) view.zoom(dy * 2);
    else view.turn(dx, dy);
  }
  function move(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    if (!enabled() || !(e.buttons & 1)) {
      cancel();
      return;
    }
    dragged = true;
    const dx = (e.clientX - x) / width,
      dy = (e.clientY - y) / height;
    x = e.clientX;
    y = e.clientY;
    if (zooming) view.zoom(dy * 2);
    else view.turn(dx, dy);
  }
  function wheel(e: WheelEvent) {
    if (!enabled() || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    const pixels =
      e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1);
    view.zoom(Math.max(-0.25, Math.min(0.25, pixels * 0.0015)));
  }
  function key(e: KeyboardEvent) {
    // Browsers normally reserve Escape. Some also deliver it as a key;
    // request unlock there too and route both paths through the same loss.
    if (e.code === "Escape" && canvas.ownerDocument.pointerLockElement === canvas) {
      e.preventDefault();
      canvas.ownerDocument.exitPointerLock();
      return;
    }
    if (!enabled() || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    if (e.code === "Home") {
      cancel();
      view.reset();
    } else if (e.code === "Equal" || e.code === "NumpadAdd") view.zoom(-0.15);
    else if (e.code === "Minus" || e.code === "NumpadSubtract") view.zoom(0.15);
    else return;
    e.preventDefault();
  }
  canvas.addEventListener("mousemove", relative);
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", finish);
  canvas.addEventListener("pointercancel", finish);
  canvas.addEventListener("lostpointercapture", finish);
  canvas.addEventListener("wheel", wheel, { passive: false });
  canvas.addEventListener("keydown", key);
  canvas.addEventListener("blur", cancel);
  return {
    cancel,
    dispose() {
      cancel();
      canvas.removeEventListener("mousemove", relative);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", finish);
      canvas.removeEventListener("pointercancel", finish);
      canvas.removeEventListener("lostpointercapture", finish);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("keydown", key);
      canvas.removeEventListener("blur", cancel);
    },
  };
}
