import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { MotionVec } from "@scenurgy/asset-sdk";
import type { Playback } from "./playback";
import { handle, project } from "./handles";

/** Independent display toggles. The renderer consumes only solved evidence. */
export interface Overlays {
  skeleton: boolean;
  targets: boolean;
  trajectories: boolean;
  colliders: boolean;
  contacts: boolean;
  balance: boolean;
}

/** @param active - Current preview lease. @param keys - Enabled visualizations.
 * @param selected - Inspected joint. @param branch - Optional isolated subtree.
 * @param pause - Suspend the play clock during a drag.
 * @param pin - Commit one world-space target on release.
 * @returns Cleanup. Screen-space overlays deliberately remain visible through skin
 * and are excluded from the preserved framebuffer used for clean captures. */
export function overlay(
  active: Playback,
  keys: Overlays,
  selected: number,
  branch: ReadonlySet<number> | undefined,
  pause: () => void,
  pin: (id: string, at: MotionVec) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.className = "motion-overlay";
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d");
  if (!context) throw Error("Missing 2D projection support.");
  const ctx = context;
  const { tracks, props } = active.draft.request;
  const handles = new Map<string, ReturnType<typeof handle>>();
  const sizes = new Map(props?.map((p) => [p.id, p]));
  const radii = new Map(active.program.joints?.map((link) => [link.joint, link.radius]));
  const detach = active.layer.observe((scene) => {
    const engine = scene.getEngine();
    const source = engine.getRenderingCanvas();
    const camera = scene.activeCamera;
    const host = source?.parentElement;
    if (!source || !camera || !host || !source.clientWidth || !source.clientHeight) return;
    if (!canvas.isConnected) {
      host.append(canvas);
      if (keys.targets)
        for (const t of tracks) {
          if ("target" in t) handles.set(t.id, handle(host, t.id, pause, pin));
        }
    }
    const matrix = scene.getTransformMatrix();
    const { clientWidth: w, clientHeight: h } = source;
    // Respect the WebGL backing resolution and share a CSS coordinate system
    // with pointer captures even at fractional page zoom and high device scale.
    if (canvas.width !== source.width) canvas.width = source.width;
    if (canvas.height !== source.height) canvas.height = source.height;
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const point = (world: MotionVec) => project(world, matrix, w, h);
    /** @param path - Solved points. @param color - Stroke color.
     * @param width - CSS pixel width. @param fill - Fill color for closed hulls. */
    function trace(path: readonly MotionVec[], color: string, width = 2, fill?: string) {
      if (!path.length) return;
      ctx.beginPath();
      for (const at of path) {
        const p = point(at);
        ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      if (fill) {
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ctx.stroke();
    }
    /** @param at - Anchor. @param radius - CSS marker radius. @param color - Fill color. */
    function dot(at: MotionVec, radius: number, color: string) {
      const p = point(at);
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = "#10323f";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    const frame = active.frame;
    if (keys.colliders || keys.skeleton) {
      const right = Vector3.TransformNormal(Vector3.Right(), camera.getWorldMatrix()).normalize();
      active.rig.joints.forEach((j, i) => {
        if (branch && !branch.has(i)) return;
        const at = frame.positions[i],
          parent = frame.positions[j.parent];
        if (!at) return;
        if (parent && (!branch || branch.has(j.parent))) {
          const radius = radii.get(i);
          if (keys.colliders && radius) {
            // A round stroke approximates a link capsule. Convert radius into
            // screen pixels along the camera right axis at the distal endpoint.
            const edge = Vector3.FromArray(at).add(right.scale(radius));
            const r = Math.abs(point([edge.x, edge.y, edge.z]).x - point(at).x);
            trace([parent, at], "#cda4ff60", Math.min(2 * w, Math.max(1, 2 * r)));
          }
          if (keys.skeleton) trace([parent, at], "#b2fff0", 1.7);
        }
        if (keys.skeleton)
          dot(at, i === selected ? 5 : 2.1, i === selected ? "#ffe279" : "#79f4dd");
      });
    }
    if (keys.colliders)
      for (const prop of frame.props) {
        const p = sizes.get(prop.id);
        if (!p || p.shape === "actor") continue;
        const q = Quaternion.FromArray(prop.rotation);
        const corner = (i: number): MotionVec => {
          const v = new Vector3(...p.size);
          v.x *= i & 1 ? 0.5 : -0.5;
          v.y *= i & 2 ? 0.5 : -0.5;
          v.z *= i & 4 ? 0.5 : -0.5;
          v.rotateByQuaternionToRef(q, v).addInPlace(Vector3.FromArray(prop.at));
          return [v.x, v.y, v.z];
        };
        for (let i = 0; i < 8; i++)
          for (const bit of [1, 2, 4])
            if (!(i & bit)) {
              trace([corner(i), corner(i | bit)], p.solid ? "#ffbeeb" : "#dbc1fcaa", 1.3);
            }
      }
    if (keys.trajectories) {
      const path: MotionVec[] = [];
      for (const sample of active.survey) {
        const p = sample.positions[selected];
        if (p) path.push(p);
      }
      trace(path, "#ffe279");
      for (const p of path) dot(p, 2, "#ffe279");
      // Never bridge an inactive target across a gap.
      const last = new Map<string, MotionVec>();
      for (const sample of active.survey) {
        const current = new Set(sample.targets.map((t) => t.id));
        for (const id of last.keys()) if (!current.has(id)) last.delete(id);
        for (const t of sample.targets) {
          const prior = last.get(t.id);
          if (prior) trace([prior, t.at], "#7cd9ff", 1.4);
          last.set(t.id, t.at);
        }
      }
    }
    if (keys.balance) {
      const { support, center } = frame;
      if (support.length) {
        trace(support, "#b2ffad", 2, "#91f8bc50");
        const floor = support.reduce((sum, p) => sum + p[1], 0) / support.length;
        const projection: MotionVec = [center[0], floor, center[2]];
        ctx.setLineDash([4, 3]);
        trace([center, projection], "#b2ffad");
        ctx.setLineDash([]);
        dot(projection, 4, "#b2ffad");
      }
      dot(center, 5, "#b2ffad");
    }
    const markers = new Map(frame.targets.map((t) => [t.id, t.at]));
    for (const [id, marker] of handles) marker.set(markers.get(id), matrix);
    for (const target of frame.targets) {
      if (keys.contacts && target.contact) dot(target.at, 5, "#ff925c");
      if (keys.targets && !handles.has(target.id)) dot(target.at, 3, "#84dfff");
    }
  });
  return () => {
    detach();
    for (const marker of handles.values()) marker.dispose();
    canvas.remove();
  };
}
