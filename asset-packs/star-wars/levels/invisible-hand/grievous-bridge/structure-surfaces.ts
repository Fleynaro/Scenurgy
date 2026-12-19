import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { metricChart } from "../../shared/metric-uv";

/** Material definitions contain albedo and microstructure only. Holographic
 * tracks, lamps and status strips have their own geometry; no light or AO is
 * baked into the structural deck, the ribs or the aft door. */
const finishes: Record<string, readonly [number, number, number, number, number?]> = {
  graphite: [0x394147, 0.42, 0.56, 1.05],
  panels: [0x7d8485, 0.38, 0.54, 1.45],
  alloy: [0x838a89, 0.46, 0.43, 1.65],
  bulkhead: [0x6a7479, 0.41, 0.53, 1.7],
  service: [0x747c7c, 0.55, 0.44, 0.7],
  door: [0x727c80, 0.48, 0.44, 0.9],
  doorCenter: [0x59666c, 0.54, 0.42, 1.1],
  hatch: [0xffffff, 0.44, 0.49, 0],
  frame: [0x636e74, 0.49, 0.5, 1.3],
  tube: [0x667074, 0.64, 0.34, 0.7],
  ceiling: [0x464e56, 0.38, 0.63, 2.1],
  railCap: [0x839090, 0.46, 0.41, 0.5],
  rail: [0x798486, 0.4, 0.51, 1.02],
  deck: [0x8c8581, 0.27, 0.68, 1.35],
  threshold: [0x85827e, 0.29, 0.62, 1.05],
  grille: [0x4a5254, 0.46, 0.54, 0.38],
  // The satin dielectric coating keeps speculars broad without reducing transmission.
  glass: [0x8cabc1, 0, 0.44, 0],
  guide: [0x9fe641, 0.03, 0.35, 0, 0.7],
  lamp: [0xe4f0e2, 0.06, 0.36, 0, 0.82],
  amber: [0xff9f58, 0.09, 0.38, 0, 0.68],
  projection: [0x55ad3e, 0, 0.47, 0, 0.65],
  interface: [0x819d53, 0.15, 0.39, 0.45, 0.17],
};

/** A repeated metric paint tile; it contains manufactured joints, ventilation
 * slot pigment and small isotropic finish variations, not an image of the
 * source room. Grime follows sheet edges rather than fixed light direction.
 * @param finish - Material family on the specific physical surfaces.
 * @param size - Requested power-of-two swatch dimension.
 * @returns Opaque linear-independent albedo modulation, shared per draw. */
function pigment(finish: string, size: number): Uint8Array {
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size;
      const hash = Math.imul(x + 41, 374761393) ^ Math.imul(y + 71, 668265263);
      let value = 0.965 + (((hash ^ (hash >>> 13)) >>> 3) & 15) / 770;
      const edge = (a: number, b: number, w: number) => Math.abs(a - b) < w;
      const deck = finish === "deck" || finish === "threshold",
        grille = finish === "grille";
      if (deck || finish === "ceiling" || finish === "panels") {
        const split = (Math.floor(v * 2) % 2) * 0.5,
          sx = (u + split) % 1;
        if (sx < 0.012 || v < 0.009 || edge(v, 0.5, 0.006)) value *= deck ? 0.54 : 0.68;
        if (
          (edge(sx, 0.055, 0.009) || edge(sx, 0.945, 0.009)) &&
          (edge(v % 0.5, 0.04, 0.008) || edge(v % 0.5, 0.46, 0.008))
        )
          value *= 0.63;
        if (
          deck &&
          ((sx > 0.115 && sx < 0.15) || (sx > 0.85 && sx < 0.885)) &&
          v % 0.5 > 0.1 &&
          v % 0.5 < 0.4 &&
          Math.floor(v * 48) % 2 === 0
        )
          value *= 0.83;
      }
      if (grille || finish === "railCap") {
        const rail = finish === "railCap",
          stripe = rail ? u : v;
        if (
          (stripe * (rail ? 10 : 12)) % 1 < 0.28 &&
          (rail ? v : u) > 0.12 &&
          (rail ? v : u) < 0.88
        )
          value *= rail ? 0.48 : 0.35;
      }
      if (finish === "service" || finish === "doorCenter") {
        if ((u * 4) % 1 < 0.035 || (v > 0.72 && v < 0.75)) value *= 0.68;
        if (u > 0.06 && u < 0.22 && v > 0.17 && v < 0.53 && (v * 16) % 1 < 0.32) value *= 0.52;
      }
      if (finish === "rail") {
        const taper = Math.max(0, 0.15 - v, 0.15 - (1 - v));
        if (Math.abs(Math.max(Math.abs(u - 0.5) + taper, Math.abs(v - 0.5) * 1.25) - 0.36) < 0.018)
          value *= 0.54;
      }
      const tone = Math.max(0, Math.min(255, Math.round(value * 255))),
        k = 4 * (y * size + x);
      rgba[k] = rgba[k + 1] = rgba[k + 2] = tone;
      rgba[k + 3] = 255;
    }
  return rgba;
}

/** Assemble a budgeted renderer material from a semantic factory finish.
 * @param name - Finish family from the surveyed construction sheet.
 * @param lod - One distance tier; the far mesh omits per-pixel maps.
 * @param positions - Final local metre-space vertices.
 * @param normals - Corresponding normalized shading normals.
 * @returns Live-lit PBR attributes and, where useful, a procedural metric tile. */
export function grievousSurface(
  name: string,
  lod: 0 | 1 | 2,
  positions: Float32Array,
  normals: Float32Array,
): Pick<
  GalleryMesh,
  "color" | "roughness" | "metallic" | "emission" | "opacity" | "nonSolid" | "surfaceMap"
> {
  const f = finishes[name];
  if (!f) throw RangeError("Unknown Grievous bridge finish: " + name);
  const [hex, metallic, roughness, period, emission = 0] = f;
  const color: Vec3 = [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  const engraved =
    name === "hatch" || name === "deck" || name === "ceiling" || name === "interface";
  const size = engraved ? (lod === 0 ? 512 : lod === 1 ? 256 : 128) : lod === 0 ? 128 : 64;
  // These patterns belong to a room-sized motif or a specific object, not a
  // tiled paint swatch. Their physical datums remain fixed across both leaves
  // and every split floor brush. No source pixels are sampled.
  if (engraved) {
    const rgba = new Uint8Array(size * size * 4),
      uv = new Float32Array((2 * positions.length) / 3);
    const hatch = name === "hatch",
      display = name === "interface",
      roof = name === "ceiling";
    for (let i = 0, k = 0; i < positions.length; i += 3, k += 2) {
      const x = positions[i] ?? 0,
        y = positions[i + 1] ?? 0,
        z = positions[i + 2] ?? 0;
      const clamp = (n: number) => Math.max(0, Math.min(1, n));
      uv[k] = clamp(
        hatch ? 0.5 + x / 4.7 : display ? (z + 8.57) / 1.52 : 0.5 + x / (roof ? 13 : 19),
      );
      uv[k + 1] = clamp(
        hatch ? y / 2.39 : display ? (y - 0.86) / 0.96 : (z + (roof ? 7 : 7.25)) / (roof ? 12 : 15),
      );
    }
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const u = (i + 0.5) / size,
          v = (j + 0.5) / size;
        let rgb = [0, 0, 0];
        if (hatch) {
          // Broad paired armour annulus; radial service slots, interlocked
          // centre latches and three separately engraved sectors per half.
          const x = (u - 0.5) * 4.7,
            y = v * 2.39 - 0.89,
            r = Math.hypot(x / 2.25, y / 1.49),
            t = Math.atan2(y / 1.49, x / 2.25),
            edge = Math.abs(x),
            sector = ((t + Math.PI) * 12) / Math.PI;
          const ring = (a: number, b: number) => r > a && r < b;
          rgb = [123, 131, 133];
          if (r > 0.99) rgb = [94, 104, 108];
          if (ring(0.55, 0.82)) rgb = [58, 69, 77];
          if (ring(0.515, 0.56) || ring(0.815, 0.85) || ring(0.965, 1.005)) rgb = [37, 47, 51];
          if (ring(0.849, 0.963)) {
            const tick = Math.abs(sector - Math.floor(sector) - 0.49);
            rgb = tick > 0.4 ? [120, 127, 124] : tick < 0.1 ? [53, 60, 63] : [78, 83, 83];
            if (tick < 0.037 && ring(0.89, 0.931)) rgb = [191, 155, 83];
          }
          if (
            r < 0.52 &&
            (Math.abs(Math.abs(t) - 0.49) < 0.035 ||
              Math.abs(Math.abs(t) - 2.65) < 0.035 ||
              edge < 0.017)
          )
            rgb = [59, 68, 71];
          const collar = Math.hypot(x / 0.295, y / 0.16);
          if (collar < 1.04)
            rgb = collar > 0.86 ? [160, 163, 155] : collar > 0.63 ? [46, 55, 61] : [103, 111, 113];
          if (collar < 0.34) rgb = [39, 45, 46];
          if (edge < 0.02 && collar > 1.05) rgb = [37, 43, 48];
        } else if (display) {
          // Independent, low-power local status schematic; no fixed text or copied graphics.
          const a = Math.abs(u - 0.5),
            h = Math.abs(v - 0.5),
            rim = a > 0.465 || h > 0.435 || a + h > 0.78;
          rgb = rim ? [167, 194, 81] : [72, 99, 53];
          if (a > 0.325 && a < 0.425 && Math.abs(v * 17 - Math.round(v * 17)) < 0.17)
            rgb = [202, 155, 65];
          if (a > 0.44 || h > 0.406) rgb = [151, 180, 69];
          const radius = Math.hypot((u - 0.5) * 1.57, v - 0.5);
          if (Math.abs(radius - 0.256) < 0.009 || Math.abs(radius - 0.124) < 0.007)
            rgb = [139, 180, 69];
        } else {
          const x = (u - 0.5) * (roof ? 13 : 19),
            z = v * (roof ? 12 : 15) - (roof ? 7 : 7.25),
            y = z + (roof ? 1.7 : 3.85);
          const r = Math.hypot(x, y),
            a = Math.atan2(x, y),
            turn = Math.PI / 8,
            phase = (a + Math.PI) / turn,
            ray = Math.abs(phase - Math.round(phase)) * turn * r,
            sector = Math.floor(phase),
            ring = r / (roof ? 1.66 : 1.75),
            gr = Math.abs(ring - Math.round(ring));
          let tone = roof ? 224 : 233;
          if ((sector % 2 === 0 && gr < 0.17 && r > 2.25) || (ray < 0.27 && r > 1.3))
            tone = roof ? 169 : 190;
          if (ray < 0.025 || gr < 0.01) tone = roof ? 136 : 151;
          const bolt = Math.abs(((r * 3) % 1) - 0.5) < 0.065 && ray > 0.095 && ray < 0.127;
          if (bolt) tone -= 35;
          rgb = [tone, tone, tone];
        }
        const grit = (((Math.imul(i + 3, 83492791) ^ Math.imul(j + 13, 73856093)) >>> 7) & 7) - 3,
          k = (j * size + i) * 4;
        for (const c of [0, 1, 2] as const)
          rgba[k + c] = Math.max(0, Math.min(255, (rgb[c] ?? 0) + grit));
        rgba[k + 3] = 255;
      }
    return {
      color: hatch || display ? [1, 1, 1] : color,
      metallic,
      roughness,
      emission,
      surfaceMap: { width: size, height: size, rgba, uv },
    };
  }
  return {
    color,
    metallic,
    roughness,
    emission,
    ...(name === "glass" ? { opacity: 0.075 } : {}),
    ...(name === "projection" ? { nonSolid: true as const } : {}),
    ...(lod < 2 && period > 0
      ? {
          surfaceMap: {
            width: size,
            height: size,
            rgba: pigment(name, size),
            uv: metricChart(positions, normals, period),
            repeatV: true as const,
            grain: 0.25,
          },
        }
      : {}),
  };
}
