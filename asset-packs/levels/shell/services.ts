import type { Vec3 } from "@scenurgy/contracts";
import { fraction } from "../plan/search";
import { offset } from "../plan/spatial";
import { shift, up, mix, sub } from "./surface";
import type { Skin, Paint } from "./surface";

/** @param skin - Module. @param id - Fixed bay address.
 * @param side - Wall sign. @param a - Launch. @param b - End. @param yaw -
 * Facing. @param length - Available height in m.
 * @returns Seeded hanging strand. Root and leaves are separate semantic
 * components. Density and reach are independent of the chance to grow. */
function vine(skin: Skin, id: string, side: number, a: Vec3, b: Vec3, yaw: number, length: number) {
  const f = skin.style;
  if (skin.lod > 1 || fraction(skin.seed, skin.prefix + id + "vine") >= f.overgrowth) return;
  const root = offset(mix(a, b, 0.24 + 0.5 * fraction(skin.seed, id)), yaw, 0, -side * 0.12);
  const drop = Math.min(f.vineLength * (0.5 + 0.5 * fraction(skin.seed, id + "len")), length);
  let last = root;
  const n = 5 + Math.round(11 * f.density);
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const next = offset(root, yaw, 0.12 * Math.sin(t * 9), -0.14 * side * t, -drop * t);
    skin.pipe(id + ".vine", "leaves", last, next, 0.012, 4);
    if (f.density > 0 && (skin.lod === 0 || i % 2 === 0)) {
      const leaf = id + ".leaf." + String(i),
        q = i % 2 === 0 ? 1 : -1;
      const p = offset(last, yaw, 0.14 * q, -0.055 * side, -0.065);
      const tip = offset(last, yaw, 0.21 * q, -0.1 * side, -0.21);
      skin.quad(leaf, "leaves", last, p, tip, offset(p, yaw, -0.09 * q, 0.03 * side, -0.1));
    }
    last = next;
  }
}
/** @param skin - Room or sweep. @param id - Unique panel. @param a - Lower
 * corner. @param b - Lower opposite corner. @param c - Upper opposite.
 * @param d - Upper corner. @param yaw - Horizontal direction of bay.
 * @param side - Exterior sign. @param utility - Rack selector.
 * @returns Fittings on the actual bilinear wall, not a bounding rectangle. */
export function serviceBay(
  skin: Skin,
  id: string,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
  yaw: number,
  side: number,
  utility: boolean,
) {
  const f = skin.style;
  const at = (u: number, v: number, inset: number) =>
    offset(mix(mix(a, b, u), mix(d, c, u), v), yaw, 0, -side * inset);
  const strip = (
    name: string,
    paint: Paint,
    u: number,
    v: number,
    U: number,
    V: number,
    inset: number,
  ) => {
    skin.quad(
      id + "." + name,
      paint,
      at(u, v, inset),
      at(U, v, inset),
      at(U, V, inset),
      at(u, V, inset),
    );
  };
  if (skin.lod === 2) return;
  const damaged = fraction(skin.seed, id + skin.prefix + "damage") < f.damage;
  if (f.panels > 0) {
    strip("joint", "cavity", 0.03, 0.04, 0.97, 0.95, 0.018);
    if (!damaged) {
      const pad = (1 - f.panels) * 0.3;
      strip("panel", "wall", 0.05 + pad, 0.065, 0.95 - pad, 0.926, 0.027);
      if (skin.lod === 0) {
        strip("bevel", "steel", 0.05 + pad, 0.065, 0.95 - pad, 0.078, 0.028);
        strip("spine", "rib", 0.748, 0.07, 0.776, 0.921, 0.029);
        strip("marker", "accent", 0.811, 0.72, 0.894, 0.749, 0.03);
        for (const k of [0, 1, 2])
          strip(
            "fastener." + String(k),
            "cavity",
            0.101 + 0.058 * k,
            0.84,
            0.123 + 0.058 * k,
            0.867,
            0.034,
          );
      }
    } else {
      strip("corrosion", "worn", 0.11, 0.08, 0.88, 0.34, 0.027);
      for (const k of [0, 1, 2])
        skin.pipe(
          id + ".wire." + String(k),
          "pipe",
          at(0.25 + k * 0.16, 0.97, 0.05),
          at(0.41 + k * 0.13, 0.35 + 0.16 * k, 0.13),
          0.022,
          5,
        );
    }
  }
  if (skin.lod === 0 && fraction(skin.seed, id + skin.prefix + "vent") < f.grille) {
    strip("vent", "rib", 0.28, 0.57, 0.67, 0.83, 0.041);
    for (let k = 0; k < 6; k++)
      strip("louvre." + String(k), "steel", 0.3, 0.59 + k * 0.037, 0.65, 0.601 + k * 0.037, 0.05);
  }
  if (utility) {
    // Bound the diameter by available service rack height, never promise
    // fewer conduits when the author requested a high count.
    const r = Math.min(f.radius, (Math.hypot(...sub(d, a)) * 0.32) / Math.max(1, f.pipes));
    for (let j = 0; j < f.pipes; j++) {
      const y = 0.19 + (0.54 * (j + 0.5)) / Math.max(1, f.pipes),
        u = 0.07 + r,
        label = id + ".pipe." + String(j);
      const first = at(0, y, u),
        last = at(1, y, u);
      skin.pipe(label, j % 3 === 2 ? "steel" : "pipe", first, last, r);
      if (skin.lod === 0)
        skin.pipe(
          label + ".collar",
          "rib",
          mix(first, last, 0.07),
          mix(first, last, 0.107),
          r * 1.32,
        );
    }
  }
  vine(skin, id, side, d, c, yaw, Math.abs(d[1] - a[1]) * 0.91);
}
/** @param skin - Writer. @param id - Fixed lamp. @param centre - Fixture
 * centre. @param yaw - Bay direction. @param length - Diffuser length.
 * @param width - Fixture width. @returns Dark cavity for a failed lamp. */
export function lamp(
  skin: Skin,
  id: string,
  centre: Vec3,
  yaw: number,
  length: number,
  width: number,
) {
  if (skin.lod < 2)
    skin.box(id + ".housing", "rib", centre, yaw, length + 0.08, width + 0.064, 0.077);
  const broken = fraction(skin.seed, id + skin.prefix + "outage") < skin.style.damage;
  skin.box(
    id + ".diffuser",
    broken ? "cavity" : "diffuser",
    shift(centre, up, -0.043),
    yaw,
    length,
    width,
    0.034,
  );
}
