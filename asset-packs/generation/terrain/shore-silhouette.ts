import type { Values } from "../contracts";

/** One painted silhouette per native shade. At this scale the canvas
 * shape and position carry the coast pattern, not individual cloth gores
 * or recliners. The round skirt keeps a shared apex and rim; a triangular
 * stem has no cap hidden inside the hood. No textures, alpha, or contacts. */
export function shadePortrait(p: Values) {
  const count = Number(p.shades),
    radius = Number(p.radius);
  const hem = Number(p.clearance),
    rise = Number(p.pitch);
  const pitch = 2 * radius + Number(p.gap);
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const rgb = (value: number) => [16, 8, 0].map((s) => (((value >>> s) & 255) / 255) ** 2.2);
  const canvas = rgb(Number(p.paint)),
    metal = rgb(0x244658);
  const h = hem + rise,
    slope = rise / radius,
    normal = Math.hypot(1, slope);
  const sides = 6;
  for (let k = 0; k < count; k++) {
    const x = (k - (count - 1) / 2) * pitch;
    const rim = positions.length / 3;
    for (let n = 0; n < sides; n++) {
      const a = (2 * Math.PI * n) / sides;
      const c = Math.cos(a),
        s = Math.sin(a);
      positions.push(x + radius * c, hem, radius * s);
      normals.push((c * slope) / normal, 1 / normal, (s * slope) / normal);
      colors.push(...canvas, 1);
    }
    const apex = positions.length / 3;
    positions.push(x, h, 0);
    normals.push(0, 1, 0);
    colors.push(...canvas, 1);
    for (let n = 0; n < sides; n++) indices.push(rim + ((n + 1) % sides), rim + n, apex);
    const post = positions.length / 3;
    for (const y of [0, h])
      for (let n = 0; n < 3; n++) {
        const a = (2 * Math.PI * n) / 3;
        const c = Math.cos(a),
          s = Math.sin(a);
        positions.push(x + 0.038 * c, y, 0.038 * s);
        normals.push(c, 0, s);
        colors.push(...metal, 1);
      }
    for (let n = 0; n < 3; n++) {
      const a = post + n,
        b = post + ((n + 1) % 3);
      indices.push(b, a, a + 3, b, a + 3, b + 3);
    }
  }
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    colors: Float32Array.from(colors),
    indices: Uint16Array.from(indices),
  };
}

/** The packet, viewport, and scene draw limits stay unchanged. Never
 * create another far draw solely for a parasol on an empty owner. */
export const SHADES_PER_OWNER = 24;
