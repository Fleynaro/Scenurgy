import type { Vec3 } from "@scenurgy/contracts";
import { up, down, bow, aft } from "../cruiser/mesh";
import { frames, section, plate, trim } from "./loft";
import type { Frame } from "./loft";
import { fittings } from "./fittings";
import { sample } from "./skin";
import type { Paint, Skin } from "./skin";

/** @param a - Lower limit. @param b - Upper limit. @param t - Normalized ordinate. @returns Interpolated coordinate. */
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The inspection edition lifts only the upper lip. The historic signed
 * drawing omits this kit entirely, including the replacement fittings. */
interface WingKit {
  /** Upper-lip displacement in drawing metres at the given Z station. */
  readonly rise: (z: number) => number;
  /** Aft/fore service runs; the waist owns the centre opening separately. */
  readonly service: (a: Frame, b: Frame) => boolean;
  /** The framed side bay and optional fitted room. */
  readonly waist: () => void;
  /** True where the lower skin already includes the painted bars. */
  readonly fin: (station: number) => boolean;
  /** Decorate the new shoulder instead of projecting the old manifolds. */
  readonly shoulder: () => void;
}

/** @param f - Original frame. @param kit - Optional upper-rail displacement.
 * @returns A frame for the dorsal face only. The keel retains its own bevel. */
function crown(f: Frame, kit?: WingKit): Frame {
  if (!kit) return f;
  return [f[0], f[1], f[2], f[3], f[4] + kit.rise(f[0])];
}

/** Staggered plate joints ride the ruled wing. The stations used at a joint
 * belong to the skin underneath it, so relief follows both changes of slope.
 * @param m - Assembly. @param a - Aft frame. @param b - Fore frame.
 * @param face - Dorsal or ventral sign. @param key - Stable variation key.
 * @param kit - Optional refit used only when drawing upper plates.
 */
function armour(m: Skin, a: Frame, b: Frame, face: number, key: number, kit?: WingKit): void {
  const normal = face > 0 ? up : down;
  const span = b[0] - a[0],
    width = (a[2] - a[1] + b[2] - b[1]) / 2;
  // On a swept shoulder a single diagonal across the outer rail and
  // ridge can rise through the livery. Retain a few extra dorsal sections
  // in proportion to the change of breadth, even in the distant mesh.
  const sweep = Math.abs(b[2] - b[1] - (a[2] - a[1]));
  const tapered = face === 1 && sweep > 40;
  const rows =
    m.level === 2
      ? tapered
        ? Math.ceil(sweep / 15)
        : 1
      : Math.ceil(span / (m.level === 1 ? 62 : 21));
  const at = (f: Frame, u: number, lift = 0) =>
    plate(crown(f, kit), mix(f[1], f[2] - trim(f), u), face, lift);
  const cols = m.level === 2 ? (tapered ? 3 : 1) : Math.ceil(width / (m.level === 1 ? 51 : 18));
  if (m.level !== 2 && face === 1) {
    const seam = (f: Frame, u: number) => at(f, u, 0.5);
    m.face("slate", normal, seam(a, 0.89), seam(a, 0.903), seam(b, 0.903), seam(b, 0.89));
    m.face("ash", normal, seam(a, 0.91), seam(a, 0.926), seam(b, 0.926), seam(b, 0.91));
  }
  const frame = (t: number) => section(mix(a[0], b[0], t));
  for (let j = 0; j < cols; j++) {
    const left = j / cols,
      right = (j + 1) / cols;
    const seam = (i: number) =>
      m.level === 2 || i === 0 || i === rows
        ? i / rows
        : (i + (sample(key, i + 37 * j) - 0.5) * 0.62) / rows;
    for (let i = 0; i < rows; i++) {
      const low = seam(i),
        high = seam(i + 1),
        s = frame(low),
        t = frame(high);
      const hash = 613 * j + 11 * i + 1337;
      const detail = m.level < 2 && sample(key, hash) * 100 < m.params.panelDensity;
      const h = sample(key, hash + 1);
      const paint = detail
        ? h < 0.09
          ? "ash"
          : h < 0.28
            ? "dusk"
            : h < 0.48
              ? "pale"
              : "shell"
        : "shell";
      m.face(paint, normal, at(s, left), at(s, right), at(t, right), at(t, left));
      if (!detail || m.level !== 0 || span < 12 || width < 18) continue;
      // Draw narrow dark joint lines, interrupted fastening strips and access covers.
      const u = left + 0.018 / cols,
        v = right - 0.018 / cols;
      const tile = (
        name: Paint,
        x: number,
        y: number,
        start: number,
        end: number,
        lift: number,
      ) => {
        const p = frame(mix(low, high, start)),
          q = frame(mix(low, high, end));
        m.face(name, normal, at(p, x, lift), at(p, y, lift), at(q, y, lift), at(q, x, lift));
      };
      tile("slate", left, right, 0, 0.017, 0.12);
      tile("ash", left, u, 0.017, 1, 0.14);
      if (h < 0.38) {
        const l = sample(key, hash + 2) < 0.5 ? u : v - 0.23 / cols;
        tile(h < 0.11 ? "slate" : "pale", l, l + 0.23 / cols, 0.13, 0.39, 0.25);
        tile(h < 0.11 ? "ash" : "dusk", l + 0.026 / cols, l + 0.19 / cols, 0.16, 0.34, 0.32);
      }
      if (h > 0.71) {
        for (let k = 0; k < 3; k++) {
          const x = u + (k * 0.13 + 0.1) / cols;
          tile("slate", x, x + 0.065 / cols, 0.81, 0.885, 0.21);
        }
      }
    }
  }
}

/** @param m - Receiving wing. @param a - Aft frame. @param b - Forward frame.
 * @param kit - Optional refit for the upper edge, service strip and fitted aperture.
 * Both overhanging lips wrap the recessed wall. Interrupted repeating details give
 * the perimeter a readable metre scale even at an oblique viewing angle.
 */
function belt(m: Skin, a: Frame, b: Frame, kit?: WingKit): void {
  const run = b[0] - a[0],
    width = b[2] - a[2],
    axis: Vec3 = [run, 0, -width];
  const count = Math.ceil(Math.hypot(run, width) / (m.level === 0 ? 14 : m.level === 1 ? 38 : 250));
  const at = (s: number) => section(mix(a[0], b[0], s));
  // Translate both upper edges by the *same* rise, keeping the rolled lip
  // its original thickness. Scaling the whole section would lower the sill.
  const rise = (f: Frame, sign: number) => (sign > 0 && kit ? kit.rise(f[0]) : 0);
  const side = (f: Frame, y: number, recess = 0): Vec3 => [
    f[2] - recess,
    f[4] * y + rise(f, y),
    f[0],
  ];
  const recessed = (f: Frame) => Math.min(4, trim(f) * 0.53);
  const portal = a[0] === -157;
  for (const sign of [-1, 1]) {
    const normal = sign === 1 ? up : down;
    const edge = (f: Frame, t: number, lift = 0): Vec3 => [
      f[2] - trim(f) * (1 - t),
      sign * (f[4] + 1 - t + lift) + rise(f, sign),
      f[0],
    ];
    const rail = (p: Frame, q: Frame, l: number, r: number, paint: Paint, lift = 0) => {
      m.face(paint, normal, edge(p, l, lift), edge(p, r, lift), edge(q, r, lift), edge(q, l, lift));
    };
    for (let i = 0; i < count; i++) {
      const p = at(i / count),
        q = at((i + 1) / count);
      rail(p, q, 0, 1, i % 4 === 2 ? "dusk" : "pale");
      if (m.level === 0) {
        rail(p, q, 0, 0.09, "slate", 0.16);
        rail(p, q, 0.14, 0.18, "ash", 0.19);
        rail(p, at((i + 0.05) / count), 0.2, 0.98, "steel", 0.17);
        rail(at((i + 0.09) / count), at((i + 0.23) / count), 0.76, 0.94, "trench", 0.22);
        if (i % 5 === 1)
          rail(at((i + 0.25) / count), at((i + 0.68) / count), 0.45, 0.89, "ash", 0.22);
      }
    }
    m.face("ash", axis, side(a, sign), side(b, sign), side(b, sign * 0.73), side(a, sign * 0.73));
    m.face(
      "steel",
      sign === 1 ? down : up,
      side(a, sign * 0.73),
      side(b, sign * 0.73),
      side(b, sign * 0.73, recessed(b)),
      side(a, sign * 0.73, recessed(a)),
    );
  }
  if (a[0] === -355 && !kit) {
    // The transom outboard of the engine mounts has a solid, ribbed skirt.
    const panel = (paint: Paint, p: Frame, q: Frame, height: number, bump: number) => {
      const corner = (f: Frame, sign: number): Vec3 => [f[2], sign * f[4] * height, f[0] - bump];
      m.face(paint, axis, corner(p, -1), corner(q, -1), corner(q, 1), corner(p, 1));
    };
    panel("steel", a, b, 0.75, 0);
    const n = m.level === 2 ? 2 : 11;
    for (let i = 0; i < n; i++) {
      const p = at(i / n),
        q = at((i + 0.935) / n);
      panel(i % 3 === 2 ? "slate" : "ash", p, q, 0.72, 0.49);
      if (m.level === 0) panel("dusk", at((i + 0.12) / n), at((i + 0.84) / n), 0.6, 0.7);
    }
    return;
  }
  const wall = (
    paint: Paint,
    from: number,
    to: number,
    low: number,
    high: number,
    relief: number,
  ) => {
    const p = at(from),
      q = at(to);
    const pt = (f: Frame, h: number) => side(f, h, recessed(f) * (1 - relief));
    m.face(paint, axis, pt(p, low), pt(q, low), pt(q, high), pt(p, high));
  };
  if (portal && kit) {
    kit.waist();
    return;
  }
  if (kit?.service(a, b)) return;
  wall("carbon", 0, 1, -0.73, 0.73, 0);
  if (portal) {
    // Two luminous gates recessed into the waist under the projecting deck edge.
    wall("steel", 0.045, 0.955, -0.71, 0.71, 0.22);
    for (const start of [0.115, 0.51]) {
      wall("window", start, start + 0.375, -0.61, 0.61, 0.36);
      wall("trench", start + 0.018, start + 0.357, -0.52, 0.52, 0.41);
      const n = m.level === 0 ? 9 : 3;
      for (let i = 0; i < n; i++) {
        const h = -0.47 + (0.94 * i) / n;
        wall("window", start + 0.025, start + 0.35, h, h + 0.42 / n, 0.49);
      }
    }
    for (const x of [0.045, 0.48, 0.915]) wall("ash", x, x + 0.038, -0.725, 0.725, 0.86);
  } else if (m.level < 2) {
    for (let i = 0; i < count; i++) {
      const rib = (paint: Paint, x: number, y: number, l: number, h: number, r: number) => {
        wall(paint, (x + i) / count, (y + i) / count, l, h, r);
      };
      rib("steel", 0.05, 0.28, -0.7, 0.7, 0.7);
      rib("slate", 0.32, 0.91, -0.52, 0.57, 0.24);
      if (i % 3 !== 0) rib(i % 4 === 1 ? "signal" : "window", 0.42, 0.64, 0.12, 0.23, 0.39);
      if (m.level === 0) {
        rib("ash", 0.08, 0.16, -0.72, 0.72, 0.94);
        rib("trench", 0.32, 0.98, -0.33, -0.16, 0.46);
        rib("carbon", 0.69, 0.803, -0.42, 0.63, 0.53);
        rib("steel", 0.34, 0.95, 0.44, 0.54, 0.62);
      }
    }
  }
}

/** @param m - One sponson. @param f - Transverse closure at one end. @param normal - Fore or aft.
 * Close the wing at its last full section while leaving the belt inset visible.
 */
function bulkhead(m: Skin, f: Frame, normal: Vec3): void {
  const [z, l, r, h, e] = f;
  const waist = Math.min(4, trim(f) * 0.53);
  m.face("steel", normal, [l, h, z], plate(f, r - trim(f)), plate(f, r - trim(f), -1), [
    l,
    -h * 0.86,
    z,
  ]);
  const root = r - trim(f);
  for (const sign of [-1, 1]) {
    const point = plate(f, root, sign);
    m.face(
      "ash",
      normal,
      point,
      [r, e * sign, z],
      [r, e * 0.73 * sign, z],
      [root, e * 0.73 * sign, z],
    );
  }
  m.face(
    "steel",
    normal,
    [root, -0.73 * e, z],
    [r - waist, -0.73 * e, z],
    [r - waist, 0.73 * e, z],
    [root, 0.73 * e, z],
  );
}

/** @param m - Positive half, mirrored at emission. Decorate the rear fins with diminishing
 * bars and the two large sloping panels either side of the central flight deck with roundels.
 * @param kit - Follow the actual upper skin at every livery sample.
 */
function markings(m: Skin, kit?: WingKit): void {
  const pt = (x: number, z: number, lift = 0.71) => plate(crown(section(z), kit), x, 1, lift);
  const scarlet = m.params.livery === "scarlet";
  const bands = scarlet ? 3 : 5;
  for (let j = 0; j < bands; j++) {
    const x = 125 + j * (scarlet ? 26 : 19),
      r = x + (scarlet ? 15 : 14);
    const rear = (v: number) => Math.max(-318, -308 + (v - 170) * 0.12);
    const fore = (v: number) => -185 - (v - 125) * 0.96;
    const n = Math.ceil((fore(x) - rear(x)) / 12);
    const corner = (v: number, t: number) => pt(v, mix(rear(v), fore(v), t), 1.1);
    for (let i = 0; i < n; i++) {
      const s = i / n,
        t = (i + 1) / n;
      m.face(
        i % 4 === 1 ? "faded" : "stripe",
        up,
        corner(x, s),
        corner(r, s),
        corner(r, t),
        corner(x, t),
      );
    }
  }
  if (!m.params.insignia) return;
  const n = m.level === 2 ? 12 : m.level === 1 ? 24 : 40;
  const c = pt(76, 68, 1.05);
  const p = (angle: number, r: number) =>
    pt(76 + Math.cos(angle) * r, 68 + Math.sin(angle) * r, 1.05);
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n,
      b = ((i + 1) * Math.PI * 2) / n;
    m.face("gold", up, c, p(a, 13.4), p(b, 13.4));
    m.face(
      i % (n / 4) === 0 ? "faded" : "stripe",
      up,
      p(a, 13.4),
      p(a, 19.3),
      p(b, 19.3),
      p(b, 13.4),
    );
  }
}

/** @param m - Wing stock. @param seed - Recipe variation. */
export function wing(m: Skin, seed: number): void {
  plateWing(m, seed);
}

/** @param m - Reflected or positive wing.
 * @param seed - Stable variation for the individual plates.
 * @param kit - Optional inspection drawing. Its roof, upper lip and markings must agree.
 */
export function plateWing(m: Skin, seed: number, kit?: WingKit): void {
  for (const [i, a] of frames.entries()) {
    const b = frames[i + 1];
    if (i === 0) bulkhead(m, a, aft);
    if (!b) {
      bulkhead(m, a, bow);
      break;
    }
    armour(m, a, b, 1, seed ^ (i * 11737), kit);
    if (!kit?.fin(a[0])) armour(m, a, b, -1, seed ^ (i * 7199 + 5787));
    belt(m, a, b, kit);
  }
  markings(m, kit);
  fittings(m, kit?.shoulder);
}
