import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import { tau } from "../../../shared/deck-vehicle/skin";
import { precision } from "./forms";
import { radius as R, type Rig } from "./parameters";

/** Polar coordinates in the wheel plane. Zero is the deck contact, and
 * positive angles walk toward the nose (+Z). @param x - Lateral station.
 * @param r - Distance to the hubless axis. @param a - Angle in radians.
 * @returns A bind-pose point in nominal metres. */
export const polar = (x: number, r: number, a: number): Vec3 => [
  x,
  R - r * Math.cos(a),
  r * Math.sin(a),
];
/** @param m - Stock. @param x - Wheel station. @param half - Axial
 * half-width. @param inner - Inner radius. @param outer - Outer radius.
 * @param a - Sector start. @param b - Sector end. @param n - Subdivisions.
 * @param tint - Cast colour. @param caps - Cap radial ends on partial arcs.
 * @param tread - Optional different stock for the running surface.
 * The hub is intentionally open. Faces on the inner lip must face *inward*. */
function segment(
  m: Rig,
  x: number,
  half: number,
  inner: number,
  outer: number,
  a: number,
  b: number,
  n: number,
  tint: Paint,
  caps = false,
  tread = tint,
) {
  const step = (b - a) / n;
  const radial = (p: Vec3): Vec3 => [0, p[1] - R, p[2]];
  for (let i = 0; i < n; i++) {
    const t = a + step * i,
      u = t + step;
    const aa = polar(x - half, outer, t),
      ab = polar(x - half, inner, t),
      ac = polar(x + half, inner, t),
      ad = polar(x + half, outer, t);
    const ba = polar(x - half, outer, u),
      bb = polar(x - half, inner, u),
      bc = polar(x + half, inner, u),
      bd = polar(x + half, outer, u);
    m.face(tread, radial(aa), aa, ad, bd, ba, radial);
    m.face(tint, [0, R - ab[1], -ab[2]], ab, bb, bc, ac, (p) => [0, R - p[1], -p[2]]);
    m.face(tint, [-1, 0, 0], aa, ba, bb, ab);
    m.face(tint, [1, 0, 0], ac, bc, bd, ad);
    if (caps && i === 0) m.face(tint, [0, -Math.sin(t), -Math.cos(t)], aa, ab, ac, ad);
    if (caps && i === n - 1) m.face(tint, [0, Math.sin(u), Math.cos(u)], ba, bb, bc, bd);
  }
}
/** @param m - Writer. @param x - Nominal axle station. @param stem -
 * One visible sector with deterministic addressing. @param a - Start.
 * @param span - Azimuthal pitch. @param n - Adaptive sample count.
 * Make a raised plate on each cheek with an actual stepped recess. Narrow
 * windows remain below the plates rather than being painted on the side. */
function cheek(m: Rig, x: number, stem: string, a: number, span: number, n: number) {
  const d = m.p.depth,
    w = m.p.band / 2;
  const inner = R - 0.5 * d,
    outer = R - 0.096 * d;
  for (const s of [-1, 1]) {
    const ax = x + s * w;
    const id = stem + (s === 1 ? ".positive" : ".negative");
    m.partId(id, "panel");
    // A thin rim and slightly smaller inner plaque; angular gaps avoid the
    // continuous annulus look even from a distance. The parent hides the seam.
    segment(
      m,
      ax + s * 0.014,
      0.022,
      inner,
      outer,
      a + span * 0.042,
      a + span * 0.958,
      n,
      "shell",
      true,
    );
    if (m.lod === 2) continue;

    const at = ax + s * 0.0372;
    for (let j = 0; j < n; j++) {
      const t = a + span * (0.147 + (0.706 * j) / n),
        u = t + (span * 0.706) / n,
        ri = inner + d * 0.088,
        ro = outer - d * 0.088;
      m.face(
        "detail",
        [s, 0, 0],
        polar(at, ri, t),
        polar(at, ro, t),
        polar(at, ro, u),
        polar(at, ri, u),
      );
    }
  }
}
/** @param m - Skin. @param id - Steering owner. @param x - Centre of
 * this ring. Bound radial separation and density independently of the arc
 * length of each shoe. Even counts put a ridge at top and bottom. */
export function ring(m: Rig, id: string, x: number) {
  const { depth: d, band, sectors, ribs, window } = m.p;
  const w = band / 2,
    inner = R - d,
    step = tau / sectors,
    level = precision(m),
    n = level < 2 ? 2 + level * 2 : 2 + level;
  const root = id + ".ring";
  m.partId(root, "ring");
  // One unbroken tread root and a narrower inner rail. The intermediate
  // web is intentionally pierced. Omit only sub-centimetre texture at Far.
  const crown = level > 1 ? R - 0.018 : R - 0.038;
  segment(m, x, w, R - 0.54 * d, crown, 0, tau, n * sectors, "strut", false, "inset");
  segment(m, x, w * 0.94, inner, R - 0.775 * d, 0, tau, n * sectors, "strut");
  for (let i = 0; i < sectors; i++) {
    const stem = root + ".shoe" + String(i),
      a = (i - 0.5) * step;
    m.partId(stem, "sector");
    const z = a + step * window * 0.5;
    // Bridge the open rims at every plate, overlapping the radial edges but
    // inset axially to keep the cheek casting distinct from the cut-out.
    segment(
      m,
      x,
      w * 0.82,
      inner + 0.14 * d,
      R - 0.44 * d,
      z,
      z + step * (1 - window),
      Math.ceil(n * 0.65),
      i === 0 ? "trim" : "strut",
      true,
    );
    cheek(m, x, stem, a, step, Math.max(2, n - 1));
    m.partId(stem + ".shoe", "tread");
    // At distance merge the grooves into a continuous band, preserving a
    // narrow index marker. Every sector keeps its visible motion owner.
    const count = level > 1 ? ribs : 1;
    for (let k = 0; k < count; k++) {
      const mid = i * step + (k * step) / count;
      const half = (step * (level > 1 ? 0.41 : 0.46)) / count,
        start = mid - half,
        end = mid + half;
      const lo = x - w * 0.93,
        hi = x + w * 0.93;
      const tint: Paint = i === 0 && k === 0 ? "trim" : "inset";
      if (level < 2) {
        // Semi-merged sectors still use curved strips; a flat chord would
        // noticeably cut into the wheel at twelve sectors.
        for (let h = 0; h < n; h++) {
          const t = mid + step * (h / n - 0.5),
            u = t + step / n;
          m.face(
            tint,
            [0, -Math.cos(t), Math.sin(t)],
            polar(lo, R, t),
            polar(hi, R, t),
            polar(hi, R, u),
            polar(lo, R, u),
          );
        }
        continue;
      }
      // Lift the centre vertex to the rolling circle. Bevel the leading and
      // trailing edges down into the band. Four quads read as separate ridges.
      const stations = [
        [start, crown - 0.004],
        [mid - half * 0.76, R],
        [mid, R],
        [mid + half * 0.76, R],
        [end, crown - 0.004],
      ] as const;
      for (let j = 1; j < stations.length; j++) {
        const [t, r] = stations[j - 1] ?? stations[0],
          [u, q] = stations[j] ?? stations[0];
        m.face(
          tint,
          [0, -Math.cos(mid), Math.sin(mid)],
          polar(lo, r, t),
          polar(hi, r, t),
          polar(hi, q, u),
          polar(lo, q, u),
        );
      }
    }
  }
}
/** @param m - First pass only. @param x - Wheel station.
 * A closed annulus in triangle soup, independent of inspection density.
 * Proxy covers the little web windows, never the open centre. */
export function ringProxy(m: Rig, x: number) {
  const w = m.p.band * 0.5 + 0.036,
    inner = R - m.p.depth;
  const section = (t: number) =>
    [
      polar(x - w, R, t),
      polar(x + w, R, t),
      polar(x + w, inner, t),
      polar(x - w, inner, t),
    ] as const;
  for (let i = 0; i < 48; i++) {
    const a = section((tau * i) / 48),
      b = section((tau * (i + 1)) / 48);
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4,
        p = a[j],
        q = b[j],
        r = b[k],
        s = a[k];
      if (!p || !q || !r || !s) throw Error("Incomplete contact section");
      m.contact.push(...p, ...s, ...r, ...p, ...r, ...q);
    }
  }
}
