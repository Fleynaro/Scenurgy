import type { Vec3 } from "@scenurgy/contracts";
import { fraction } from "../plan/search";
import { offset, tau } from "../plan/spatial";
import type { Paint, Skin } from "./surface";
import { mix, shift, up } from "./surface";
import type { WallMap } from "./window";

/** @param s - Finish scope. @param id - Facet or fracture address.
 * @returns Whether mineral paint can appear here. Grow the distribution
 * from a monochrome host to full coverage before strengthening individual
 * veins. The field is stable when a neighbouring tile or LOD disappears. */
function mineralAt(s: Skin, id: string) {
  const spread = 2 * s.style.strata;
  return spread >= 1 || (spread > 0 && fraction(s.seed, id + "inclusion") < spread);
}

/** @param s - Scope. @param id - Address of a solid facet.
 * @param h - Relative bed height. @returns A deterministic mineral streak
 * with a coarse, wavy bedding direction instead of white-noise speckle. */
function layer(s: Skin, id: string, h: number): Paint {
  if (!mineralAt(s, id)) return "wall";
  const n = fraction(s.seed, id + "vein");
  // Fold normals and exposure vary locally. Sampling only the row index
  // made a circular cavern look striped even after physical displacement.
  const phase = 2.75 * fraction(s.seed, id.slice(0, id.lastIndexOf(".")) + "dip");
  const band = Math.cos((h * 4.5) / s.style.grain + phase + 2.15 * n);
  return n < s.style.strata * 0.52 && band > 0.48
    ? "calcite"
    : band < -0.68 || n < s.style.strata * 0.08
      ? "basalt"
      : "wall";
}

/** @param skin - Writer. @param id - Address of a faceted mineral deposit.
 * @param root - A point on the already computed structural face.
 * @param size - Base radius in metres. @param length - Signed tip elevation
 * from the base (negative is hanging). @param paint - Mineral colour.
 * @param solid - Include the five-sided structural core in every LOD.
 * @returns A closed, crooked growth with an addressable fluted collar.
 * The contact base is wider and shorter than a sharp cone, while its tip
 * stays inside the reserved overhead. Small chips are cosmetic only. */
function deposit(
  skin: Skin,
  id: string,
  root: Vec3,
  size: number,
  length: number,
  paint: Paint,
  solid: boolean,
) {
  const n = solid ? 5 : skin.lod === 0 ? 6 : 4;
  const phase = fraction(skin.seed, id) * tau;
  const tip = offset(root, phase, size * 0.38, 0, length);
  const ring = (i: number, scale: number, at: Vec3) => {
    const radius = size * (0.71 + 0.29 * fraction(skin.seed, id + "lobe" + String(i % n)));
    return offset(at, phase + (tau * (i % n)) / n, radius * scale);
  };
  const shoulder = mix(root, tip, solid ? 0.38 : 0.65);
  for (let i = 0; i < n; i++) {
    const a = ring(i, 1, root),
      b = ring(i + 1, 1, root);
    const c = ring(i + 1, solid ? 0.57 : 0.77, shoulder),
      d = ring(i, solid ? 0.57 : 0.77, shoulder);
    skin.tri(id, paint, b, a, root, solid);
    skin.quad(id, paint, a, b, c, d, solid);
    skin.tri(id, paint, d, c, tip, solid);
    if (solid && skin.lod < 2 && i % 2 === 0) {
      const r = mix(a, b, 0.57);
      const own = id + ".flute." + String(i);
      const end = offset(r, phase, 0, 0, length * (0.37 + 0.34 * fraction(skin.seed, own)));
      skin.tri(own, paint, mix(a, r, 0.36), mix(r, b, 0.61), end);
      if (!skin.lod) skin.tri(own, "calcite", mix(r, b, 0.61), mix(a, b, 0.8), mix(end, d, 0.64));
    }
  }
}

/** @param skin - Surface scope. @param id - Bay name. @param p - Actual
 * sampled floor edge (x,y fractions). @param scale - Available width, m.
 * @returns Edge chips kept off the walked centreline. Coarser builds
 * remove alternate members, retaining the IDs of surviving stones. */
export function rubble(skin: Skin, id: string, p: (u: number, v: number) => Vec3, scale: number) {
  const f = skin.style;
  if (scale < 0.15) return;
  if (f.outcrops && fraction(skin.seed, id + "growth") < f.outcrops) {
    // The radius fits between the edge and the inner edge of its apron.
    // A chip may be simplified; an outcrop is part of the contact body.
    const u = 0.18 + 0.64 * fraction(skin.seed, id + "foot");
    const left = p(u, 0),
      right = p(u, 1),
      available = Math.hypot(left[0] - right[0], left[2] - right[2]);
    const r = Math.min(0.32, scale * 0.13, available * 0.38);
    if (r > 0.02) {
      const height = r * (0.88 + 2.84 * fraction(skin.seed, id + "rise"));
      deposit(skin, id + ".outcrop", p(u, 0.47), r, height, "basalt", true);
    }
  }
  if (!f.scree || skin.lod === 2) return;
  const stations = 7;
  for (let i = 0; i < stations; i += skin.lod ? 2 : 1) {
    const key = id + ".chip." + String(i);
    if (fraction(skin.seed, key + "active") >= f.scree) continue;
    const u = (i + 0.2 + 0.6 * fraction(skin.seed, key + "pos")) / stations;
    const size = Math.min(0.21, scale * 0.083) * (0.21 + 0.79 * fraction(skin.seed, key));
    const q = p(u, 0.19 + 0.73 * fraction(skin.seed, key + "scatter"));
    deposit(
      skin,
      key,
      q,
      size,
      size * (0.42 + 0.55 * fraction(skin.seed, key + "height")),
      i % 3 ? "basalt" : "calcite",
      false,
    );
  }
}

/** @param s - Scope. @param id - Unique bay on a sweep or block edge.
 * @param p - Wall or ceiling in its local surface coordinates. @param knots -
 * All original heights along the seam, including profile breakpoints.
 * @param width - Horizontal feature length, m. @param h - Clear floor to
 * roof height, m. @param reverse - Back of a swept section.
 * @param roof - Local positive inset points down instead of horizontally.
 * @returns An inward-displaced **structural skin**, not a decorative mesh
 * pasted on a flat collider. Preserve the exact profile at all four edges.
 * Interior knots are jittered in a bounded cell to prevent grid regularity;
 * 24% jitter leaves at least 52% between neighbours. */
export function relief(
  s: Skin,
  id: string,
  p: WallMap,
  knots: readonly number[],
  width: number,
  h: number,
  reverse = false,
  roof = false,
) {
  const f = s.style,
    grain = f.grain;
  const nx = Math.min(8, Math.max(3, Math.ceil((width * 2) / grain)));
  const rows =
    knots.length === 2
      ? Math.max(4, Math.min(12, Math.round((h * 1.6) / grain)))
      : knots.length - 1;
  const key = s.prefix + id;
  const rock = (i: number, j: number) => {
    const tag = key + "." + String(i) + "." + String(j);
    const u = i / nx,
      v = knots.length === 2 ? j / rows : (knots[j] ?? 1);
    if (!i || i === nx || !j || j === rows) return p(u, v);
    const k = (fraction(s.seed, tag + "x") - 0.5) * 0.48;
    const rise =
      knots.length === 2 ? 1 / rows : Math.min(v - (knots[j - 1] ?? 0), (knots[j + 1] ?? 1) - v);
    const w = v + (fraction(s.seed, tag + "y") - 0.5) * 0.48 * rise;
    const skew = (i + k) / nx;
    // The flat-crown fraction of a vault can be only 8%. Pull the last
    // elevations in more gently so opposite banks cannot pass one another.
    const cap = roof
      ? Math.min(0.55, (h - 2.15) * 0.28)
      : Math.min(0.47, 0.3 * width, 1.25 * (1 - w));
    const depth = cap * f.erosion * (0.11 + 0.89 * fraction(s.seed, tag + "depth"));
    return p(skew, w, depth);
  };
  let a = Array.from({ length: rows + 1 }, (_, j) => rock(0, j));
  for (let i = 1; i <= nx; i++) {
    const b = Array.from({ length: rows + 1 }, (_, j) => rock(i, j));
    for (let j = 1; j <= rows; j++) {
      const A = a[j - 1],
        B = b[j - 1],
        C = b[j],
        D = a[j];
      if (!A || !B || !C || !D) throw RangeError("Broken rock boundary");
      const label = id + ".bed." + String(j);
      const paint = layer(s, key + String(i) + "." + String(j), (h * j) / rows);
      // Group contiguous facets of the same geological bed into the same
      // semantic part. Their optical bindings still distinguish minerals.
      if (reverse) s.quad(label, paint, D, C, B, A, true);
      else s.quad(label, paint, A, B, C, D, true);
      if (roof && j === 2 && i === 2) pendant(s, id, mix(mix(A, C, 0.5), B, 0.35), h);
      // A centimetre-scale secondary fracture is nonstructural. Its base
      // lies on emitted edges; no interpolated vertex can float off the rock.
      if (s.lod < 2 && !roof && i % 2 === 0 && j % (s.lod ? 4 : 2) === 0) {
        const end = mix(B, C, 0.51);
        const tip = shift(mix(mix(A, C, 0.5), B, 0.35), up, -0.08 * f.erosion);
        const q = label + ".flake." + String(i);
        s.tri(q, paint, mix(A, B, 0.45), end, tip);
        if (!s.lod)
          s.tri(q, mineralAt(s, s.prefix + q) ? "basalt" : paint, tip, end, mix(A, C, 0.75));
      }
    }
    a = b;
  }
}

/** @param s - Writer. @param id - Stable ceiling sector. @param root -
 * Barycentric point of a real ceiling triangle. @param h - Nominal height,
 * m. @returns A load-independent deposit if the addressed sample is active.
 * Keep at least 2.1 m headroom, including erosion and small slopes. */
export function pendant(s: Skin, id: string, root: Vec3, h: number) {
  const f = s.style,
    key = id + ".stalactite";
  if (!f.drips || fraction(s.seed, s.prefix + key) >= f.drips) return;
  const length = Math.min(
    f.dripLength * (0.38 + 0.62 * fraction(s.seed, key + "size")),
    (h - 2.1) * 0.42,
  );
  if (length <= 0.07) return;
  deposit(s, key, root, Math.min(0.23, length * 0.24), -length, "calcite", true);
}

/** @param s - Room writer. @param id - Unique sector. @param apex -
 * Ceiling hub. @param a - First ceiling corner. @param b - Following corner.
 * @param h - Clear height. @param width - Length of the outer chord, m.
 * @returns A folded ceiling sector with a shared radial boundary. The
 * displacement field is sampled in metres in the room frame: neither the
 * number of polygon sides nor their winding changes the seam sample. */
export function canopy(
  s: Skin,
  id: string,
  apex: Vec3,
  a: Vec3,
  b: Vec3,
  h: number,
  width: number,
) {
  const f = s.style;
  const n = Math.min(18, Math.max(1, Math.ceil(width / f.grain)));
  const radial = Math.min(11, Math.max(4, Math.ceil((h * 1.35) / f.grain)));
  const sample = (i: number, j: number) => {
    const t = j / radial;
    const x = i === 0 ? a : i === n ? b : mix(a, b, i / n);
    const v = mix(apex, x, t);
    if (j === radial) return x;
    // A combination of two coherent ridges and a finer cut. The outer
    // ring is never moved, guaranteeing watertight socket transoms.
    const u = (v[0] - apex[0]) / f.grain,
      w = (v[2] - apex[2]) / f.grain;
    const fold =
      0.5 +
      0.18 * Math.sin(2.11 * u + w) +
      0.16 * Math.cos(3.63 * w + u) +
      0.14 * Math.sin(5.17 * u + 7.2 * w + s.seed);
    const shiftY =
      Math.min(1.6, (h - 2.1) * 0.48) * f.erosion * (0.22 + 0.78 * fold) * Math.min(1, (1 - t) * 3);
    return shift(v, up, -shiftY);
  };
  for (let i = 0; i < n; i++)
    for (let j = 1; j <= radial; j++) {
      const A = sample(i, j - 1),
        B = sample(i, j),
        C = sample(i + 1, j),
        D = sample(i + 1, j - 1);
      s.quad(
        id + ".roof",
        layer(s, id + String(i) + "." + String(j), j * f.grain * 0.2),
        A,
        B,
        C,
        D,
        true,
      );
      if (j === radial - 1) pendant(s, id + "." + String(i), mix(mix(A, C, 0.5), B, 0.3), h);
    }
}

/** @param s - Contact writer. @param id - Sector/strip owner. @param base -
 * Original walk surface. @param width - Width or sector chord, m.
 * @param length - Longitudinal or common radial scale, m. @param polar -
 * True for a chamber fan with a single central point shared by all rays.
 * @returns The exact piecewise-triangle sampler for scree or raised trim.
 * No displacement at a sill, a stair or a side seam. On circular fans,
 * adjacent sectors share both radial subdivisions and a coordinate field:
 * no gap is possible even between long and short perimeter edges.
 */
export function crust(
  s: Skin,
  id: string,
  base: WallMap,
  width: number,
  length: number,
  polar = false,
): WallMap {
  const f = s.style;
  const nx = Math.min(24, Math.max(polar ? 1 : 4, Math.ceil((width * 2) / f.grain)));
  const ny = Math.min(14, Math.max(3, Math.round((length * 2) / f.grain)));
  // The amplitude cap depends on the short side so a short, wide segment
  // cannot turn into a step. The extra approach factor leaves the outer
  // apron flat where rock falls or connector frames meet the floor.
  const amplitude = Math.min(f.floorRelief, 0.045 * (polar ? length : Math.min(width, length)));
  const sample = (i: number, j: number) => {
    const u = i / nx,
      v = j / ny,
      q = base(u, v);
    if (!j || j === ny || (!polar && (i === 0 || i === nx))) return q;
    const x = q[0] / f.grain,
      z = q[2] / f.grain;
    const field =
      0.5 +
      0.21 * Math.sin(3.13 * x - 1.9 * z) +
      0.18 * Math.cos(2.6 * z + x) +
      0.11 * Math.sin(6.5 * x + 3.1 * z + s.seed);
    const edge = polar
      ? Math.min(1, Math.max(0, (1 - v) * length - 0.87))
      : Math.min(1, 4 * u, 4 * (1 - u));
    return shift(q, up, amplitude * field * edge * Math.sin(Math.PI * v));
  };
  const net = Array.from({ length: ny + 1 }, (_, j) =>
    Array.from({ length: nx + 1 }, (_, i) => sample(i, j)),
  );
  const read = (i: number, j: number) => {
    const v = net[j]?.[i];
    if (!v) throw RangeError("Broken floor chart");
    return v;
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = read(i, j),
        b = read(i + 1, j),
        c = read(i + 1, j + 1),
        d = read(i, j + 1);
      // Keep an identical diagonal for contact and later decoration queries.
      s.quad(id + ".crust", "deck", a, b, c, d, true);
    }
  return (u, v, d = 0) => {
    const i = Math.min(nx - 1, Math.floor(nx * u)),
      j = Math.min(ny - 1, Math.floor(ny * v));
    const a = read(i, j),
      b = read(i + 1, j),
      c = read(i + 1, j + 1),
      e = read(i, j + 1);
    const x = nx * u - i,
      y = ny * v - j;
    const axis = (k: 0 | 1 | 2) =>
      a[k] * (1 - Math.max(x, y)) +
      c[k] * Math.min(x, y) +
      (x > y ? (x - y) * b[k] : (y - x) * e[k]);
    return [axis(0), axis(1) + d, axis(2)];
  };
}
