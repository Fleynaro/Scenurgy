import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { CosmosVec3 } from "../../geometry";
import { cosmosHash } from "../../geometry";
import { DEG, TURN, frame, surface } from "../light";
import type { BoundSurfaces, rotation } from "../light";
import type { StellarRecipe } from "./index";
import { reshape } from "./photosphere";
import { tint } from "./convection";

/** @param a - First axis. @param x - Its weight. @param b - Second axis. @param y - Its weight.
 * @returns Linear combination in the star-local orthonormal chart. */
function mix(a: CosmosVec3, x: number, b: CosmosVec3, y: number): CosmosVec3 {
  return [x * a[0] + y * b[0], x * a[1] + y * b[1], x * a[2] + y * b[2]];
}

/**
 * @param v - Admitted stellar settings. @param axis - Spin transform shared with the photosphere.
 * @param solid - Opaque equatorial radius. @returns A single range-addressed batch of
 * curved plasma tubes, or nothing if disabled. Tube ends lie under the opaque sphere;
 * they need no extra cap triangles or collision proxies. No animation is implied.
 */
export function prominences(
  v: StellarRecipe,
  axis: ReturnType<typeof rotation>,
  solid: number,
): GalleryMesh | undefined {
  const count = Math.ceil(
    v.prominenceCount * (v.lod === "near" ? 1 : v.lod === "mid" ? 0.6 : 0.25),
  );
  if (count === 0) return;
  const steps = v.lod === "near" ? 24 : v.lod === "mid" ? 14 : 8;
  const sides = v.lod === "near" ? 6 : 4;
  const perLoop = (steps + 1) * sides;
  const positions = new Float32Array(3 * perLoop * count),
    normals = new Float32Array(positions.length),
    colors = new Float32Array(4 * perLoop * count);
  // 96 arches × 25 rings × 6 sides = 14400 vertices at maximum.
  const indices = new Uint16Array(count * steps * sides * 6);
  const surfaces: BoundSurfaces = [];
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    // Channels 31 and 32 mirror the kernel's magnetic-region seeds. Regions
    // that survive a change of LOD thus keep their roots, azimuth and colour.
    const [radial, east, north] = frame(
      TURN * cosmosHash(v.seed, i, 32),
      2 * cosmosHash(v.seed, i, 31) - 1,
    );
    const phi = TURN * cosmosHash(v.seed, i, 52);
    const across = mix(east, Math.cos(phi), north, Math.sin(phi));
    // East cross north is inward. This sign makes lateral = radial cross across.
    const lateral = mix(east, Math.sin(phi), north, -Math.cos(phi));
    const halfSpan = 0.5 * v.prominenceSpanDeg * DEG * (0.65 + 0.35 * cosmosHash(v.seed, i, 53));
    // 1.2% clearance includes maximum filament width and the granular surface relief.
    const root = solid - 0.012;
    const rise = 1 - root + v.prominenceHeight * (0.32 + 0.68 * cosmosHash(v.seed, i, 54));
    // The smallest curvature radius of a flat ellipse is minor² / major.
    // Reserve a 4x margin for surface curvature and field perturbation.
    // A long, shallow loop must get thinner instead of folding at a root.
    const bendRadius = Math.min(halfSpan ** 2 / rise, rise ** 2 / halfSpan);
    const width =
      Math.min(v.filamentRadius, bendRadius * 0.25) * (0.64 + 0.36 * cosmosHash(v.seed, i, 55));
    const [r, g, b] = tint(
      v.effectiveTemperatureK * (0.8 + 0.38 * cosmosHash(v.seed, i, 56)),
      v.solarFilter,
    );
    // A small lateral kink breaks the planar half-ellipse. Keep the same
    // phase on every representation and zero displacement at both roots.
    const phase = TURN * cosmosHash(v.seed, i, 57);
    const kink = Math.min(rise, halfSpan) * 0.23 * v.magneticComplexity;
    const begin = cursor;
    for (let j = 0; j <= steps; j++) {
      // Polar arch in its own plane. The exact tangent derivative is
      // T = r' e_r + r phi' e_phi. Normalising the perpendicular in that
      // plane gives a stable tube frame, even at the horizontal crest.
      // Highly eccentric arches otherwise rotate almost 90 degrees in a
      // single coarse segment. Concentrate samples where the tangent turns
      // fastest by partially inverting its angle (tan q = span / rise tan t).
      const q = (Math.PI * j) / steps;
      const aspect = Math.min(5, Math.max(0.2, rise / halfSpan));
      const t = Math.atan2(aspect * Math.sin(q), Math.cos(q)),
        alt = Math.sin(t),
        a = halfSpan * Math.cos(t);
      const distance = root + rise * alt;
      const radialDir = mix(radial, Math.cos(a), across, Math.sin(a));
      const tangentDir = mix(radial, -Math.sin(a), across, Math.cos(a));
      const dr = rise * Math.cos(t),
        da = -distance * halfSpan * alt;
      const length = Math.hypot(dr, da);
      const outward = mix(radialDir, -da / length, tangentDir, dr / length);
      // Stronger, brighter roots and a thinner crest evoke suspended filaments.
      const bend = kink * alt * Math.sin(3 * t + phase);
      const db = kink * (Math.cos(t) * Math.sin(3 * t + phase) + 3 * alt * Math.cos(3 * t + phase));
      // Add the bend derivative to the planar tangent, then rebuild its
      // perpendicular. The other normal remains perpendicular to both.
      const axisLength = Math.hypot(length, db);
      const side = mix(
        lateral,
        length / axisLength,
        mix(radialDir, dr / length, tangentDir, da / length),
        -db / axisLength,
      );
      const patch = 0.62 + 0.38 * Math.sin(7 * t + phase);
      const flux = 2 ** v.exposure * (2.4 - 1.1 * alt) * patch;
      const centre = mix(radialDir, distance, lateral, bend);
      for (let k = 0; k < sides; k++) {
        const theta = (k * TURN) / sides;
        const normal = mix(outward, Math.cos(theta), side, Math.sin(theta));
        const p = mix(centre, 1, normal, width * (1 - 0.36 * alt) * (0.42 + 0.58 * patch));
        const id = i * perLoop + j * sides + k;
        positions.set(reshape(p, axis, v), id * 3);
        normals.set(reshape(normal, axis, v, true), id * 3);
        colors.set(
          [
            1 - Math.exp(-flux * r),
            1 - Math.exp(-flux * g * 0.78),
            1 - Math.exp(-flux * b * 0.62),
            1,
          ],
          id * 4,
        );
        if (j < steps) {
          const next = i * perLoop + j * sides + ((k + 1) % sides);
          indices.set([id, next, id + sides, next, next + sides, id + sides], cursor);
          cursor += 6;
        }
      }
    }
    surfaces.push(surface("star.prominence." + String(i), begin, cursor - begin, "plasma-loop"));
  }
  return {
    part: "star.prominences",
    material: "magnetic-plasma",
    surfaces,
    positions,
    normals,
    colors,
    indices,
    unlit: true,
    color: [1, 1, 1],
  };
}
