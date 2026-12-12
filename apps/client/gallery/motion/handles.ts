import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { MotionVec } from "@scenurgy/asset-sdk";

/** @param world - Metres in the isolated gallery scene. @param transform - Active camera VP.
 * @param width - Viewport width in CSS pixels. @param height - Height in CSS pixels.
 * @returns Screen coordinates and original clip depth after the perspective divide.
 * Preserve the native depth convention rather than assuming [0,1] vs [-1,1]. */
export function project(world: MotionVec, transform: Matrix, width: number, height: number) {
  const p = Vector3.TransformCoordinates(Vector3.FromArray(world), transform);
  return { x: ((1 + p.x) * width) / 2, y: ((1 - p.y) * height) / 2, z: p.z };
}

/** @param x - CSS pixel relative to viewport. @param y - Downward CSS pixel.
 * @param depth - Saved projected depth of the original marker.
 * @param width - Same CSS width as projection. @param height - CSS height.
 * @param inverse - Inverse of the original view-projection matrix.
 * @returns Position on the plane parallel to the image through the original target.
 * The transform at pointer-down is fixed, so camera inertia cannot introduce drift. */
export function unproject(
  x: number,
  y: number,
  depth: number,
  width: number,
  height: number,
  inverse: Matrix,
): MotionVec {
  const p = Vector3.TransformCoordinates(
    new Vector3((2 * x) / width - 1, 1 - (2 * y) / height, depth),
    inverse,
  );
  return [p.x, p.y, p.z];
}

/** @param host - Viewport containing the WebGL canvas.
 * @param id - Admitted track identity.
 * @param pause - Suspend playback while manipulating geometry.
 * @param pin - Submit a world-space target transaction on release or keyboard nudge.
 * @returns A focusable marker. Only its own button captures pointer events, preserving
 * native camera controls elsewhere. No score edits occur during a drag. */
export function handle(
  host: HTMLElement,
  id: string,
  pause: () => void,
  pin: (id: string, at: MotionVec) => void,
) {
  const node = document.createElement("button");
  node.className = "motion-handle";
  node.title = "Drag " + id + " · arrow keys nudge 1 cm · Shift + ↑/↓ for depth";
  node.setAttribute("aria-label", "Move target " + id);
  node.type = "button";
  host.append(node);
  let pose: { world: MotionVec; transform: Matrix } | undefined;
  let drag:
    | { id: number; x: number; y: number; z: number; inverse: Matrix; dx: number; dy: number }
    | undefined;
  /** @param x - Horizontal pixel. @param y - Vertical pixel. */
  function place(x: number, y: number) {
    node.style.left = String(x) + "px";
    node.style.top = String(y) + "px";
  }
  node.onpointerdown = (e) => {
    if (!pose || e.button !== 0 || drag) return;
    pause();
    const { width, height } = host.getBoundingClientRect();
    const p = project(pose.world, pose.transform, width, height);
    node.setPointerCapture(e.pointerId);
    drag = {
      ...p,
      id: e.pointerId,
      inverse: Matrix.Invert(pose.transform),
      dx: e.clientX,
      dy: e.clientY,
    };
  };
  node.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    place(drag.x + e.clientX - drag.dx, drag.y + e.clientY - drag.dy);
  };
  node.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const { width, height } = host.getBoundingClientRect();
    const { x, y, z, inverse, dx, dy } = drag;
    drag = undefined;
    place(x, y);
    const deltaX = e.clientX - dx,
      deltaY = e.clientY - dy;
    if (Math.hypot(deltaX, deltaY) < 2) return;
    pin(id, unproject(x + deltaX, y + deltaY, z, width, height, inverse));
  };
  node.onlostpointercapture = () => {
    if (drag) place(drag.x, drag.y);
    drag = undefined;
  };
  node.onkeydown = (e) => {
    if (!pose || !["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    pause();
    const [x, y, z] = pose.world,
      dx = e.key === "ArrowLeft" ? -0.01 : e.key === "ArrowRight" ? 0.01 : 0,
      dy = e.key === "ArrowDown" ? -0.01 : e.key === "ArrowUp" ? 0.01 : 0;
    pin(id, [x + dx, y + (e.shiftKey ? 0 : dy), z + (e.shiftKey ? dy : 0)]);
  };
  return {
    /** @param world - Current solved marker or undefined outside its active interval.
     * @param transform - Borrowed render matrix. */
    set(world: MotionVec | undefined, transform: Matrix) {
      if (drag) return;
      node.hidden = !world;
      if (!world) {
        pose = undefined;
        return;
      }
      pose = { world, transform };
      const p = project(world, transform, host.clientWidth, host.clientHeight);
      place(p.x, p.y);
    },
    dispose() {
      node.remove();
    },
  };
}
