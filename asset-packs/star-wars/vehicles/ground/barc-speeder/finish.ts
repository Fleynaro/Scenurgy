import type { AssetConstruction, GalleryMesh, GalleryTextureQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { BarcRecipe } from "./index";

/** @param p - Seed, amount and age of the finish. @param tier - Texture budget.
 * @returns Opaque directional weathering. Frequencies are integer turns over
 * the tile so pattern seams are periodic. Small enamel chips expose a neutral
 * substrate; illumination and shadows remain the responsibility of the scene. */
function enamel(p: BarcRecipe, tier: GalleryTextureQuality) {
  const n = { eco: 64, standard: 128, hd: 256, ultra: 512 }[tier];
  const rgba = new Uint8Array(4 * n * n),
    tau = 2 * Math.PI;
  let state = p.seed + 937;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const phase = random() * tau;
  for (let y = 0; y < n; y++) {
    const v = ((y + 0.5) * tau) / n;
    const ripple = 0.46 * Math.cos(3 * v + phase) + 0.25 * Math.sin(7 * v - phase);
    for (let x = 0; x < n; x++) {
      const u = ((x + 0.5) * tau) / n;
      const cloud =
        0.5 +
        0.23 * Math.sin(3 * u + v + ripple) +
        0.16 * Math.cos(v * 5 - u * 2 + phase) +
        0.11 * Math.sin(11 * u + 3 * v);
      const scratch = Math.sin(16 * u + v + ripple) > 0.993 && cloud > 0.43 ? 0.13 : 0;
      const oxidized = random() > 0.995 - 0.013 * cloud ? 0.18 + 0.32 * random() : 0;
      const film =
        p.wear * (0.071 * random() + cloud * (0.082 + p.variation * 0.12) + oxidized + scratch);
      const i = 4 * (y * n + x);
      rgba[i] = Math.round(255 * (1 - film * 0.8));
      rgba[i + 1] = Math.round(255 * (1 - film * 0.9));
      rgba[i + 2] = Math.round(255 * (1 - film));
      rgba[i + 3] = 255;
    }
  }
  return { width: n, height: n, rgba, repeatV: true as const };
}

/** @param color - sRGB8 packed as 0xRRGGBB. @returns Unit-range sRGB channels. */
const rgb = (color: number): Vec3 => [
  ((color >>> 16) & 255) / 255,
  ((color >>> 8) & 255) / 255,
  (color & 255) / 255,
];

/** @param bank - Actual construction hierarchy. @param p - Coating choices.
 * @param tier - Texture tier only. @param at - World origin. @param yaw - Heading.
 * @returns Material batch mapper. Invert the original placement for the chart:
 * an instance should not acquire a new pattern when mounted in a different bay. */
export function coating(
  bank: AssetConstruction,
  p: BarcRecipe,
  tier: GalleryTextureQuality,
  at: Vec3,
  yaw: number,
) {
  const tile = enamel(p, tier),
    s = Math.sin(yaw),
    c = Math.cos(yaw);
  const types = new Map(bank.parts.map((a) => [a.id, a.type]));
  const slots = new Map(bank.slots.map((a) => [a.id, a]));
  return (mesh: GalleryMesh): GalleryMesh => {
    if (!mesh.surfaces) throw Error("BARC coating without surfaces");
    const surfaces = mesh.surfaces.map((item) => {
      const slot = slots.get(item.slot);
      if (!slot || slot.part !== item.part) throw Error("Missing BARC slot");
      const partType = types.get(slot.part);
      if (!partType) throw Error("BARC surface has no owner");
      return { ...item, partType, substance: slot.substance };
    });
    const base = { ...mesh, surfaces };
    if (mesh.material.endsWith(".light")) return base;
    if (mesh.material.endsWith(".joint"))
      return { ...base, stock: "rubber", color: rgb(p.jointTint), stockStrength: 0.43 };
    if (mesh.material.endsWith(".dark"))
      return {
        ...base,
        stock: "polymer",
        color: rgb(p.seatTint),
        metallic: 0.02,
        roughness: 0.74,
        clearFinish: 0,
        stockStrength: 0.51,
      };
    if (!/\.(shell|detail|faded)$/u.test(mesh.material))
      return {
        ...base,
        stock: "metal",
        stockStrength: 0.52,
        metallic: 0.6,
        weathering: 0.49 * p.wear,
      };
    const pos = mesh.positions,
      uv = new Float32Array((pos.length / 3) * 2);
    for (let j = 0, k = 0; j < pos.length; j += 3, k += 2) {
      const dx = Number(pos[j]) - at[0],
        dz = Number(pos[j + 2]) - at[2];
      const x = (c * dx - s * dz) / (p.breadth * p.scale);
      const y = ((Number(pos[j + 1]) - at[1]) / p.scale - p.lift) / p.height;
      const z = (s * dx + c * dz) / (p.spine * p.scale);
      uv[k] = (x + 0.52 * y - 0.083 * z) / 0.37;
      uv[k + 1] = (z - 0.36 * y + 0.18 * x) / 0.59;
    }
    const tint = mesh.material.endsWith(".detail")
      ? p.cheekTint
      : mesh.material.endsWith(".faded")
        ? p.stripeTint
        : p.shellTint;
    return {
      ...base,
      color: rgb(tint),
      metallic: 0.23,
      roughness: 0.68 - p.gloss * 0.36,
      weathering: 0.41 * p.wear,
      weatheringScale: 3.7 / p.scale,
      surfaceMap: { ...tile, uv },
    };
  };
}
