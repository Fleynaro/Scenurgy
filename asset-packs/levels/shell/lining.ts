import type { Vec3 } from "@scenurgy/contracts";
import { fraction } from "../plan/search";
import { mix } from "./surface";
import type { Skin, Paint } from "./surface";
import type { WallMap } from "./window";

// Rectangular room bays need no subdivision. Vaulted passages supply the
// normalized heights where the transverse slope actually changes.
type LiningMap = WallMap & { readonly knots?: readonly number[] };

/** @param s - Layer writer. @param key - Part address. @param p - Bay
 * mapping. @param paint - Finish slot. @param u - Left fraction. @param v -
 * Foot fraction. @param U - Right fraction. @param V - Head fraction.
 * @param depth - Inward projection (m). @param bevel - Edge width (m).
 * @returns A front face and, at near detail, its four returns. The shallow
 * bevel on a block terminates on the host, not in an invisible void. */
function panel(
  s: Skin,
  key: string,
  p: LiningMap,
  paint: Paint,
  u: number,
  v: number,
  U: number,
  V: number,
  depth: number,
  bevel = 0,
) {
  // A single tall stone may span the entire height of an arch. Connecting
  // the sill straight to the crown would pull that stone across the aisle.
  // Split only the surface, not its material, part id, random sample or
  // mortar. Internal cuts are not extra bevels visible from the side.
  let bottom = v;
  const strip = (top: number) => {
    const corners = (d: number) =>
      [p(u, bottom, d), p(U, bottom, d), p(U, top, d), p(u, top, d)] as const;
    const front = corners(depth);
    s.quad(key, paint, ...front);
    if (!s.lod && bevel > 0) {
      const back = corners(Math.max(0, depth - bevel));
      for (let i = 0; i < 4; i++) {
        if ((i === 0 && bottom !== v) || (i === 2 && top !== V)) continue;
        const j = (i + 1) % 4;
        const a = front[i],
          b = front[j],
          A = back[i],
          B = back[j];
        if (a && b && A && B) s.quad(key, paint, A, B, b, a);
      }
    }
    bottom = top;
  };
  if (p.knots) for (const t of p.knots) if (t > bottom && t < V) strip(t);
  strip(V);
}

/** @param s - Scope. @param id - Bay. @param p - Chart. @param w -
 * Chord in metres. @param h - Usable height in metres. @param above -
 * Lowest reserved sill. @returns A running bond. Clip the two half units
 * at alternating ends; do not stretch the last block to make up the run. */
function courses(s: Skin, id: string, p: LiningMap, w: number, h: number, above: number) {
  const f = s.style;
  const columns = Math.max(1, Math.round(w / f.blockLength));
  const gu = Math.min(0.2 / columns, f.mortar / (2 * w));
  const gv = Math.min(0.2 / f.courses, f.mortar / (2 * h));
  for (let row = 0; row < f.courses; row++) {
    const v = row / f.courses + gv,
      V = Math.min(above, (row + 1) / f.courses) - gv;
    if (V <= v) continue;
    const off = row % 2 ? f.bondOffset : 0;
    for (let i = 0; i <= columns; i++) {
      const u = Math.max(0, (i - off) / columns) + gu;
      const U = Math.min(1, (i + 1 - off) / columns) - gu;
      if (U - u <= 1e-4) continue;
      const name = id + ".block." + String(row) + "." + String(i);
      // Missing facing exposes the weathered, still solid mortar bed.
      if (fraction(s.seed, name + "lost") < f.damage * 0.28) continue;
      const k = fraction(s.seed, s.prefix + name);
      const d = 0.009 + f.stone * (0.02 + 0.045 * k);
      const paint = k < f.strata * 0.24 ? "basalt" : k > 1 - f.strata * 0.24 ? "calcite" : "wall";
      panel(s, name, p, paint, u, v, U, V, d, d);
    }
  }
}

/** @param s - Writer. @param id - Individual arched reveal. @param p -
 * Chart. @param bottom - Lower normalized edge. @param height - Available
 * tier height. @param w - Wall width, m. @returns A blind recess: dark
 * geometric back, returns, voussoirs, sill and cap. This is not a through
 * opening. The crown can continuously sharpen from a round to a pointed arch. */
function niche(s: Skin, id: string, p: WallMap, bottom: number, height: number, w: number) {
  const f = s.style;
  const spring = bottom + height * (1 - f.archRise);
  const inner = 0.32,
    outer = 0.4;
  // The back sits above the largest ashlar and below the intrados.
  const base = f.courses ? 0.012 + f.stone * 0.067 : 0.007;
  const mouth = base + Math.min(f.reveal, w * 0.11);
  const n = s.lod === 2 ? 6 : s.lod === 1 ? 10 : 16;
  const curve = (k: number, r: number, d: number) => {
    const a = (Math.PI * k) / n;
    // Interpolate a circular shoulder with a symmetric lancet apex. A
    // quadratic ease retains the two sloping sides of the pointed arch.
    const t = Math.sin(a) * (1 - f.archPoint) + f.archPoint * (1 - Math.abs(Math.cos(a))) ** 0.67;
    return p(0.5 + r * Math.cos(a), spring + t * height * f.archRise * (r === inner ? 0.8 : 1), d);
  };
  const pivot = p(0.5, spring, base);
  panel(s, id + ".back", p, "cavity", 0.5 - inner, bottom, 0.5 + inner, spring, base);
  for (let k = 0; k < n; k++) {
    const A = curve(k, inner, base),
      B = curve(k + 1, inner, base);
    const a = curve(k, inner, mouth),
      b = curve(k + 1, inner, mouth);
    const c = curve(k, outer, mouth),
      d = curve(k + 1, outer, mouth);
    s.tri(id + ".back", "cavity", pivot, A, B);
    s.quad(id + ".soffit", "basalt", A, a, b, B);
    // One continuous voussoir material at distance; close inspection
    // separates the stone wedges including a differently coloured crown.
    const cap = k === n / 2 || k === n / 2 - 1;
    const label = cap ? ".keystone" : ".arch";
    s.quad(id + label, cap ? "calcite" : "rib", a, c, d, b);
    if (!s.lod) {
      s.quad(id + ".extrados", "basalt", c, curve(k, outer, base), curve(k + 1, outer, base), d);
      if (k % 2 === 0)
        s.quad(
          id + ".joint." + String(k),
          "basalt",
          curve(k, inner, mouth + 0.002),
          curve(k, outer, mouth + 0.002),
          curve(k + 0.12, outer, mouth + 0.002),
          curve(k + 0.12, inner, mouth + 0.002),
        );
    }
  }
  for (const side of [-1, 1]) {
    const x = 0.5 + side * inner;
    const post = id + (side < 0 ? ".westJamb" : ".eastJamb");
    panel(
      s,
      post,
      p,
      "rib",
      Math.min(x, 0.5 + side * outer),
      bottom,
      Math.max(x, 0.5 + side * outer),
      spring,
      mouth,
      mouth - base,
    );
    if (s.lod)
      s.quad(
        post,
        "basalt",
        p(x, bottom, base),
        p(x, spring, base),
        p(x, spring, mouth),
        p(x, bottom, mouth),
      );
  }
  s.quad(
    id + ".sill",
    "calcite",
    p(0.5 - inner, bottom, base),
    p(0.5 + inner, bottom, base),
    p(0.5 + inner, bottom, mouth),
    p(0.5 - inner, bottom, mouth),
  );
  panel(
    s,
    id + ".ledge",
    p,
    "rib",
    0.064,
    bottom - height * 0.061,
    0.936,
    bottom,
    mouth + 0.02,
    mouth + 0.02,
  );
}

/** @param s - Module. @param id - Bay address. @param p - Wall chart.
 * @param w - Available length, m. @param h - Local height, m. @param glazed -
 * Reserve a real sightline rather than letting a panel grow through glass.
 * @returns Independently selectable courses, recesses, coloured lining,
 * wall protection and trim. Settings can differ on adjacent modules. */
export function lining(s: Skin, id: string, p: LiningMap, w: number, h: number, glazed: boolean) {
  const f = s.style;
  if (w < 0.14) return;
  const top = glazed ? f.windowSill : 1;
  if (f.courses && s.lod < 2) courses(s, id, p, w, h, top);
  if (f.recessRows && w > 0.42) {
    const tier = (top * 0.72) / f.recessRows;
    for (let i = 0; i < f.recessRows; i++)
      niche(s, id + ".niche." + String(i), p, top * 0.085 + i * tier, tier * 0.84, w);
  }
  // Wrap thin finishes over every height interval rather than spanning
  // the concave lower half of a round passage with one flat board.
  const d = f.courses ? 0.017 + f.stone * 0.068 : 0.012;
  const dado = Math.min(top, f.dado);
  if (dado > 0) {
    const n = Math.ceil(dado * 8);
    for (let j = 0; j < n; j++)
      panel(s, id + ".dado", p, "wainscot", 0, (dado * j) / n, 1, (dado * (j + 1)) / n, d);
  }
  if (s.lod > 1) return;
  if (f.pinstripe > 0) {
    const v = Math.max(0, Math.min(top - f.pinstripe / h, dado || 0.39));
    panel(s, id + ".border", p, "accent", 0, v, 1, v + f.pinstripe / h, d + 0.005);
  }
  if (f.plinth)
    panel(s, id + ".base", p, "rib", 0, 0, 1, Math.min(top, f.plinth / h), d + 0.01, 0.025);
  if (f.chairRail) {
    const radius = Math.min(f.chairRail / 2, 0.22 * h * top);
    const level = Math.min(top - radius / h - 0.003, f.railHeight / h);
    const rail = (u: number) => p(u, level, d + radius + 0.036);
    s.pipe(id + ".handrail", "rib", rail(0), rail(1), radius);
    if (!s.lod)
      for (const u of [0.13, 0.87]) {
        const foot = p(u, level - 0.08 / h, d);
        s.pipe(
          id + ".bracket." + String(u === 0.13 ? 0 : 1),
          "steel",
          foot,
          mix(rail(0), rail(1), u),
          radius * 0.42,
          5,
        );
      }
  }
}

/** @param s - Writer. @param id - Per-bay ownership. @param p - Mapped
 * surface. @param columns - Fixed number across. @param rows - Fixed
 * number along. @param ceiling - Ceiling tiles rather than paving.
 * @returns Grout and alternating paint over an independently collidable
 * substrate. Supports tapered floors, steps and signed arcs. */
export function tileField(
  s: Skin,
  id: string,
  p: WallMap,
  columns: number,
  rows: number,
  ceiling: boolean,
) {
  if (!columns || s.lod === 2) return;
  const f = s.style;
  const depth = ceiling ? 0.022 : 0.003;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const key = id + "." + String(j) + "." + String(i);
      const u = i / columns,
        U = (i + 1) / columns,
        v = j / rows,
        V = (j + 1) / rows;
      const alternate = !ceiling && (i + j) % 2 && fraction(s.seed, key) < f.contrastingTiles;
      if (alternate) panel(s, key + ".tile", p, "accent", u, v, U, V, depth);
      const grout: Paint = ceiling ? "rib" : "basalt";
      panel(s, key + ".seam", p, grout, u, v, u + 0.013 / columns, V, depth + 0.001);
      panel(s, key + ".joint", p, grout, u, v, U, v + 0.013 / rows, depth + 0.0015);
      if (!s.lod && ceiling)
        panel(
          s,
          key + ".reveal",
          p,
          "wall",
          u + 0.024 / columns,
          v + 0.025 / rows,
          U - 0.024 / columns,
          V - 0.025 / rows,
          depth,
          depth,
        );
    }
  }
}

/** @param a - Left foot. @param b - Right foot. @param c - Right end.
 * @param d - Left end. @param sign - +1 floor, −1 soffit.
 * @returns A bilinear local chart with millimetre trim on the inner face. */
export function deckMap(a: Vec3, b: Vec3, c: Vec3, d: Vec3, sign: number): WallMap {
  return (u, v, depth = 0) => {
    const q = mix(mix(a, b, u), mix(d, c, u), v);
    return [q[0], q[1] + sign * depth, q[2]];
  };
}
