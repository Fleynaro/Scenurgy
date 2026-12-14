import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { cosmosHash, type CosmosVec3 as V } from "../geometry";
import { rate } from "./controls";
import { frame, pigment, ramp, shade, surface, turn } from "./mesh";
import type { Small } from "./small-body-controls";

/** @param p - Dormant or active nucleus. @param ion - Straight, narrow ion streamer vs curved dust.
 * @returns Crossed, feathered optical sheets. They remain visible from arbitrary lateral viewpoints
 * with no dependence on the current camera. Body-local +X is anti-solar, +Y is the dust deflection.
 * This is a static optical envelope, not a simulation of outgassing or a world-space light source. */
export function plume(p: Small, ion: boolean): GalleryMesh {
  const length = ion ? p.ionLength : p.dustLength,
    bend = ion ? 0 : p.bend;
  const tint = pigment(ion ? p.ionTint : p.dustTint),
    orient = frame(p);
  const sheets = rate(p.lod, 5, 3, 2),
    rows = rate(p.lod, 36, 16, 8),
    columns = rate(p.lod, 12, 6, 4);
  const size = sheets * (rows + 1) * (columns + 1);
  const positions = new Float32Array(size * 3),
    normals = new Float32Array(size * 3),
    colors = new Float32Array(size * 4);
  const indices = new Uint16Array(sheets * rows * columns * 6);
  let index = 0,
    v = 0;
  for (let sheet = 0; sheet < sheets; sheet++) {
    // Planes are two-sided, so a half-turn spans all orientations. A non-axis-aligned start
    // avoids making either canonical side view coincide with a perfectly edge-on sheet.
    const angle = (Math.PI * (sheet + 0.31)) / sheets,
      c = Math.cos(angle),
      s = Math.sin(angle);
    for (let j = 0; j <= rows; j++) {
      const f = j / rows;
      const width = p.spread * (ion ? 0.38 : 1) * (0.42 + length * 0.18 * Math.sqrt(f));
      // For q=(L t, L b t² + w cos a, w sin a), dq/dt × dq/dw is proportional to
      // (2 b t sin a, -sin a, cos a). The width derivative cancels in the cross product.
      const nx = 2 * bend * f * s,
        n = Math.hypot(nx, 1),
        normal = orient([nx / n, -s / n, c / n]);
      for (let col = 0; col <= columns; col++, v++) {
        const u = (col * 2) / columns - 1,
          z = u * width * s;
        const point: V = [length * f, length * bend * f * f + u * width * c, z];
        const ray = 0.86 + 0.14 * Math.sin(3 * f + turn * cosmosHash(p.seed, sheet, col));
        const alpha = (1 - ramp(0, 1, Math.abs(u))) * (1 - ramp(0.025, 1, f)) * ray;
        // A sheet count change should not multiply the total optical depth. Distribute
        // transmittance before the renderer composites the independent layers.
        colors.set(shade(tint, ray), 4 * v);
        colors[4 * v + 3] = 1 - (1 - alpha * p.activity) ** (1 / sheets);
        positions.set(orient(point), v * 3);
        normals.set(normal, v * 3);
        if (j < rows && col < columns) {
          const b = v + columns + 1;
          indices.set([v, b, v + 1, v + 1, b, b + 1], index);
          index += 6;
        }
      }
    }
  }
  const part = ion ? "tail.ion" : "tail.dust";
  return {
    part,
    material: ion ? "ionized-gas" : "scattered-dust",
    color: [1, 1, 1],
    positions,
    indices,
    normals,
    colors,
    unlit: true,
    surfaces: [surface(part, 0, indices.length)],
  };
}
