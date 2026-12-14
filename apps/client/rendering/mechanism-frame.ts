import { mechanismOutputFraction } from "@scenurgy/asset-runtime/mechanisms";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import type { MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";

type Vector = [number, number, number];
const axes = [0, 1, 2] as const;
const turn = Math.PI * 2;
const includes = (min: number, max: number, angle: number) =>
  angle + turn * Math.ceil((min - angle) / turn) <= max;

/** Frame the whole reachable stroke once, not the rest pose only. The
 * standalone host certifies one rigid output per semantic owner. A closed
 * lid can be taller at mid-swing than at either end, so fitting just those
 * two screenshots is not safe. These points are camera data, never draws.
 * @param model - Post-validation, signed provider geometry.
 * @returns An enclosing box for every indexed vertex through all allowed poses. */
export function mechanismFrame(model: GalleryModel) {
  const low: Vector = [Infinity, Infinity, Infinity];
  const high: Vector = [-Infinity, -Infinity, -Infinity];
  const moving = new Map<string, { output: MechanismOutput; initial: number }>();
  for (const control of model.mechanisms?.controls ?? []) {
    for (const output of control.outputs) {
      if (moving.has(output.part) || output.kind === "axialScale")
        throw Error("Compound travel requires its own framing certificate");
      moving.set(output.part, {
        output,
        initial: mechanismOutputFraction(output, control.initial),
      });
    }
  }
  for (const mesh of model.meshes) {
    if (mesh.background) continue;
    const ranges = mesh.surfaces?.length
      ? mesh.surfaces
      : [{ part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length }];
    for (const { part, firstIndex, indexCount } of ranges) {
      const motion = moving.get(part);
      const out = motion?.output;
      const start = motion?.initial ?? 0;
      // Indexed triangles share vertices within a member. Only process a
      // moving vertex once per range, not once per incident triangle.
      const seen = out?.kind === "hinge" ? new Set<number>() : undefined;
      for (let i = firstIndex; i < firstIndex + indexCount; i++) {
        const index = mesh.indices[i];
        if (index === undefined) throw Error("Missing inspection face");
        if (seen?.has(index)) continue;
        seen?.add(index);
        const offset = index * 3;
        const p = mesh.positions;
        if (out?.kind === "hinge") {
          const [a, b, c] = out.axis;
          const x = Number(p[offset]) - out.pivot[0],
            y = Number(p[offset + 1]) - out.pivot[1],
            z = Number(p[offset + 2]) - out.pivot[2];
          const axial = a * x + b * y + c * z;
          const tangent = [b * z - c * y, c * x - a * z, a * y - b * x] as const;
          const theta0 = -start * out.radians,
            theta1 = (1 - start) * out.radians;
          const lo = Math.min(theta0, theta1),
            hi = Math.max(theta0, theta1);
          // Rodrigues' rotation along each coordinate is a + b*cos(t) + c*sin(t).
          // Test both extrema only when the actual signed arc visits them.
          for (const j of axes) {
            const origin = out.pivot[j] + axial * out.axis[j];
            const r = Number(p[offset + j]) - origin,
              t = tangent[j];
            const first = origin + r * Math.cos(lo) + t * Math.sin(lo);
            const last = origin + r * Math.cos(hi) + t * Math.sin(hi);
            const peak = Math.atan2(t, r),
              radius = Math.hypot(r, t);
            low[j] = Math.min(
              low[j],
              first,
              last,
              includes(lo, hi, peak + Math.PI) ? origin - radius : Infinity,
            );
            high[j] = Math.max(
              high[j],
              first,
              last,
              includes(lo, hi, peak) ? origin + radius : -Infinity,
            );
          }
        } else {
          for (const j of axes) {
            const delta = out?.kind === "translate" ? out.delta[j] : 0;
            const base = Number(p[offset + j]) - delta * start;
            low[j] = Math.min(low[j], base, base + delta);
            high[j] = Math.max(high[j], base, base + delta);
          }
        }
      }
    }
  }
  if (![...low, ...high].every(Number.isFinite)) throw Error("Unmeasured inspection extent");
  const center: Vector = [0, 0, 0],
    size: Vector = [0, 0, 0];
  for (const i of axes) {
    center[i] = (low[i] + high[i]) / 2;
    size[i] = high[i] - low[i];
  }
  const positions = new Float32Array(24);
  for (let i = 0; i < 8; i++)
    for (const j of axes) positions[i * 3 + j] = i & (1 << j) ? high[j] : low[j];
  const indices = new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7]);
  return { center, size, span: Math.max(...size, 0.001), source: { positions, indices } };
}
