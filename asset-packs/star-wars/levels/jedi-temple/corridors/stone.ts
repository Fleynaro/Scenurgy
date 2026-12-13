import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { CorridorPlan } from "./plan";
import type { Detail } from "./controls";
import type { Paint } from "./identity";

type Coat = Pick<
  GalleryMesh,
  "color" | "metallic" | "roughness" | "clearFinish" | "opacity" | "emission" | "detail"
>;
/** @param plan - Geometry and independent sRGB pigments.
 * @returns PBR responses; only the diffuser generates radiance. */
export function palette({ c }: CorridorPlan): Record<Paint, Coat> {
  const tint = (value: number, scale = 1): Vec3 => {
    const channel = (s: number) => Math.min(1, (scale * ((value >>> s) & 255)) / 255);
    return [channel(16), channel(8), channel(0)];
  };
  const stone = (rgb: number, level = 1, shine = 1) => ({
    color: tint(rgb, level),
    roughness: 0.88 - 0.6 * shine * c.polish,
    metallic: 0,
    clearFinish: 0.32 * shine * c.polish,
  });
  const wool = {
    roughness: 0.94,
    metallic: 0,
    detail: { kind: "weave" as const, strength: c.grain },
  };
  return {
    wall: stone(c.wall, 1, 0.46),
    shaft: stone(c.shaft),
    edge: stone(c.rim),
    bronze: { color: tint(c.metal), roughness: 0.56 - 0.34 * c.polish, metallic: 0.62 },
    shade: stone(c.shaft, 0.74, 0.65),
    floor: stone(c.paving),
    slab: stone(c.paving, 0.64, 0.72),
    carpet: { color: tint(c.rug), ...wool },
    braid: { color: tint(c.rug, 0.56), ...wool },
    soffit: stone(c.ceiling, 1, 0.35),
    glass: {
      color: tint(c.glass),
      roughness: 0.16,
      metallic: 0.04,
      opacity: c.glassOpacity,
      clearFinish: 0.31,
    },
    lamp: { color: tint(c.light), roughness: 0.42, metallic: 0, emission: c.gain },
    joint: { color: tint(c.metal, 0.5), roughness: 0.6, metallic: 0.32 },
  };
}

/** @param plan - Continuous grain strength and deterministic seed.
 * @param level - Requested detail only. @param pattern - Use a single
 * repeated twelve-ray rosette instead of plain speckled stone.
 * @returns Local, job-owned swatch. The rosette uses a folded polar angle;
 * no image from the reference is loaded, embedded or sampled. */
function tile({ c }: CorridorPlan, level: Detail, pattern: boolean) {
  const n = level === 0 ? 256 : 128,
    rgba = new Uint8Array(4 * n * n);
  for (let v = 0; v < n; v++)
    for (let u = 0; u < n; u++) {
      const i = u + v * n,
        x = (u + 0.5) / n - 0.5,
        y = (v + 0.5) / n - 0.5;
      const noise = (Math.imul(i ^ c.seed ^ (i << 10), 0x85ebca6b) >>> 0) / 4294967296;
      const radius = Math.hypot(x, y),
        theta = Math.atan2(y, x);
      // Use intersections of thin annuli with tapering alternating rays.
      // A two-pixel line survives downsampling without a hard saw edge.
      const ray = Math.abs(Math.sin(6 * theta)) * radius;
      const mark =
        pattern &&
        ((ray < 0.02 * (1 - radius / 0.4) && radius < 0.39) ||
          Math.abs(radius - 0.421) < 0.006 ||
          Math.abs(radius - 0.389) < 0.004);
      const exposure = pattern && !mark ? 0.78 : 1;
      // Do not allow an over-bright sample to wrap to black in Uint8Array.
      const value = Math.min(
        255,
        Math.round(
          exposure * (255 - c.grain * (13 + 32 * noise + 12 * Math.cos(16 * x + Math.sin(13 * y)))),
        ),
      );
      rgba.set([value, value, value, 255], i * 4);
    }
  return { width: n, height: n, rgba };
}

/** @param p - Validated drawing. @param lod - Single detail tier.
 * @param lights - Actual diffuser centres; no blind halo on omitted lights.
 * @returns Shared swatches and per-mesh linear modulation. Local illumination
 * is deliberately bounded vertex tint, not a scene light or a shadow pass. */
export function makeCoats(p: CorridorPlan, lod: Detail, lights: readonly Vec3[]) {
  const { c } = p,
    coats = palette(p);
  const grain = lod !== 2 && c.grain ? tile(p, lod, false) : undefined;
  const ceiling = lod !== 2 && c.stars ? tile(p, lod, true) : grain;
  return (paint: Paint, positions: Float32Array, normals: Float32Array) => {
    const coat = coats[paint];
    if (paint === "lamp" || paint === "glass") return coat;
    const rosettes = paint === "soffit" && c.stars > 0;
    const stock = paint === "soffit" ? ceiling : grain;
    const uv = stock ? new Float32Array((positions.length / 3) * 2) : undefined;
    const colors = c.wash ? new Float32Array((positions.length / 3) * 4) : undefined;
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i] ?? 0,
        y = positions[i + 1] ?? 0,
        z = positions[i + 2] ?? 0;
      const nx = normals[i] ?? 0,
        ny = normals[i + 1] ?? 0;
      if (uv) {
        const at = (i / 3) * 2;
        // U and V must both remain normalized. Soffit polygons cover exactly ONE
        // rosette cell. Other surfaces use a grain chart bounded by the nave.
        uv[at] = Math.max(0, Math.min(1, Math.abs(nx) > 0.6 ? z / p.length : x / c.width + 0.5));
        uv[at + 1] = Math.max(
          0,
          Math.min(1, Math.abs(ny) > 0.6 ? z / p.length : y / (p.rise + c.height)),
        );
      }
      if (colors) {
        let pool = 0;
        for (const light of lights) {
          const dx = x - light[0],
            dy = y - light[1],
            dz = z - light[2];
          // Narrow cone at the lens, broader at its reflected foot.
          const d = dx * dx + dz * dz + dy * dy * (paint === "floor" ? 0.085 : 0.42);
          if (d < 10) pool = Math.max(pool, 1 / (1 + 2.5 * d));
        }
        // Grazing darkness under a cornice is an artistic baked cue. Floor
        // and ceiling retain ambient bounce; the upright nave is much darker.
        const base = ny > 0.7 ? (paint === "floor" ? 0.23 : 0.39) : ny < -0.7 ? 0.53 : 0.078;
        const at = (i / 3) * 4;
        const bounce = pool * Math.min(1, c.gain * 0.85) * 1.17;
        for (let q = 0; q < 3; q++) {
          const channel = ((c.light >>> (16 - 8 * q)) & 255) / 255;
          colors[at + q] = 1 - c.wash + c.wash * Math.min(1, base + bounce * channel * channel);
        }
        colors[at + 3] = 1;
      }
    }
    if (uv && rosettes) {
      // Facets writes one four-vertex span per ceiling row. U follows
      // width; duplicate V at each boundary rather than stretching the last texel.
      for (let i = 0; i < uv.length; i += 8) {
        uv[i] = 0;
        uv[i + 2] = 1;
        uv[i + 4] = 1;
        uv[i + 6] = 0;
        uv[i + 1] = 0;
        uv[i + 3] = 0;
        uv[i + 5] = 1;
        uv[i + 7] = 1;
      }
    }
    return {
      ...coat,
      ...(uv && stock ? { surfaceMap: { ...stock, uv } } : {}),
      ...(colors ? { colors } : {}),
    };
  };
}
