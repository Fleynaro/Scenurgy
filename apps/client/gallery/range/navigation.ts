import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vec3 } from "@scenurgy/contracts";
import type { FlightHost } from "./host";
import { PRECISION_SCALE } from "../../rendering/flight/input";

/** @param host - Retained right-handed inspection frame.
 * @param scale - Asset's reference length. Travel remains useful at any model scale.
 * @param launch - A CSS-pixel tap or keyboard reticle converted into a world ray.
 * @param pause - Toggle the simulation clock independently of camera input.
 * @param align - Reframe the fitted eye when a body has drifted.
 * @returns Lease-local controls. There is no document-wide pointer lock. */
export function navigation(
  host: FlightHost,
  scale: number,
  launch: (origin: Vec3, direction: Vec3) => void,
  pause: () => void,
  align: () => void,
) {
  const { camera, canvas, scene, wake } = host;
  const listeners = new AbortController(),
    { signal } = listeners;
  const keys = new Set<string>();
  const moves = [
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD",
    "KeyQ",
    "KeyE",
    "ShiftLeft",
    "ShiftRight",
    "AltLeft",
    "AltRight",
  ];
  const precision = () => keys.has("AltLeft") || keys.has("AltRight");
  const forward = Vector3.Zero(),
    right = Vector3.Zero(),
    motion = Vector3.Zero();
  let press: { id: number; x: number; y: number; drag: boolean } | undefined;

  let stride = scale;
  function fit() {
    keys.clear();
    host.fit();
    // The flight deck occupies the lower strip, unlike a clean gallery PNG.
    // Reserve enough margin for the silhouette without changing authored FOV.
    // Do not push the eye through a wall in authored cabin/interior views.
    // Their movement stride follows the local view, not the entire building.
    if (host.framedEye) stride = Math.min(scale, Math.max(1e-4, camera.radius));
    else camera.radius *= canvas.clientWidth < 810 ? 1.22 : 1.12;
    camera.getViewMatrix(true);
    align();
    camera.minZ = Math.max(1e-6, stride * 0.00012);
    camera.maxZ = Math.max(camera.maxZ, scale * 40);
    wake();
  }
  fit();
  // Preserve the renderer-owned ArcRotateCamera (lighting, sky and probes all
  // observe it). Moving its pivot with the eye converts orbit to true free look.
  function axes() {
    const a = camera.alpha,
      b = camera.beta;
    forward.set(-Math.cos(a) * Math.sin(b), -Math.cos(b), -Math.sin(a) * Math.sin(b));
    right.set(Math.sin(a), 0, -Math.cos(a));
  }
  function move(x: number, y: number, z: number, amount: number) {
    axes();
    motion.copyFrom(forward).scaleInPlace(z);
    right.scaleAndAddToRef(x, motion);
    motion.y += y;
    motion.normalize().scaleInPlace(amount);
    camera.target.addInPlace(motion);
    camera.getViewMatrix(true);
    wake();
  }
  function tick(dt: number) {
    const axis = (positive: string, negative: string) =>
      Number(keys.has(positive)) - Number(keys.has(negative));
    const x = axis("KeyD", "KeyA"),
      y = axis("KeyE", "KeyQ"),
      z = axis("KeyW", "KeyS");
    if (!x && !y && !z) return false;
    const speed = precision()
      ? stride * 0.24 * PRECISION_SCALE
      : keys.has("ShiftLeft") || keys.has("ShiftRight")
        ? scale * 1.1
        : stride * 0.24;
    move(x, y, z, dt * speed);
    return true;
  }
  function fire(x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
    const ray = scene.createPickingRay(x, y, Matrix.Identity(), camera);
    const d = ray.direction,
      o = ray.origin;
    launch([o.x, o.y, o.z], [d.x, d.y, d.z]);
  }
  function release() {
    keys.clear();
    if (press && canvas.hasPointerCapture(press.id)) canvas.releasePointerCapture(press.id);
    press = undefined;
  }
  window.addEventListener("blur", release, { signal });
  document.addEventListener("visibilitychange", release, { signal });
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.getModifierState("AltGraph") ||
        (event.altKey &&
          !["AltLeft", "AltRight"].includes(event.code) &&
          (!precision() || !moves.includes(event.code))) ||
        (event.code === "Space" &&
          event.target instanceof Element &&
          event.target.closest("input,select,button,textarea,a"))
      )
        return;
      if (moves.includes(event.code)) keys.add(event.code);
      else if (event.repeat) return;
      else if (event.code === "KeyF") fit();
      else if (event.code === "Space") fire();
      else if (event.code === "KeyP") pause();
      else return;
      event.preventDefault();
      wake();
    },
    { signal },
  );
  window.addEventListener(
    "keyup",
    (event) => {
      keys.delete(event.code);
    },
    { signal },
  );
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      move(
        0,
        0,
        1,
        -stride *
          Math.min(0.1, Math.max(-0.1, event.deltaY * (event.deltaMode === 0 ? 0.00043 : 0.012))),
      );
    },
    { signal, passive: false },
  );
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      press = { id: event.pointerId, x: event.clientX, y: event.clientY, drag: false };
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (event) => {
      if (!press || press.id !== event.pointerId) return;
      const dx = event.clientX - press.x,
        dy = event.clientY - press.y;
      if (!press.drag && Math.hypot(dx, dy) <= 4) return;
      press.drag = true;
      press.x = event.clientX;
      press.y = event.clientY;
      const factor = 1.7 / Math.max(1, canvas.clientHeight);
      camera.alpha += dx * factor;
      camera.beta = Math.max(0.008, Math.min(Math.PI - 0.008, camera.beta - dy * factor));
      axes();
      camera.target.copyFrom(camera.position);
      forward.scaleAndAddToRef(camera.radius, camera.target);
      camera.getViewMatrix(true);
      wake();
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerup",
    (event) => {
      if (!press || press.id !== event.pointerId) return;
      const click =
        !press.drag && Math.hypot(event.clientX - press.x, event.clientY - press.y) <= 4;
      press = undefined;
      if (click) {
        const rect = canvas.getBoundingClientRect();
        fire(event.clientX - rect.left, event.clientY - rect.top);
      }
    },
    { signal },
  );
  canvas.addEventListener(
    "lostpointercapture",
    () => {
      press = undefined;
    },
    { signal },
  );
  canvas.addEventListener("pointercancel", release, { signal });
  canvas.focus({ preventScroll: true });
  return {
    fit,
    tick,
    nudge: (sign: number) => {
      move(0, 0, 1, stride * 0.05 * sign);
    },
    dispose: () => {
      release();
      listeners.abort();
    },
  };
}
