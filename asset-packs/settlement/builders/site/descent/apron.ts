import { Stock, noise, mix, type SitePoint, type SiteMesh } from "../stream";
import { sowTalus } from "./talus";
import type { Triangle } from "../cavern-check";
import type { DescentDemand } from "./route";
import { lintel } from "./sheet";

/** A receiving seam has a single physical position and a distinct
 * appearance on each material. Geometry and vision never see a decal. */
type Corner = {
  readonly p: SitePoint;
  readonly tint: number;
  readonly sum: [number, number, number];
};

/** @param x - Normalized transition. @returns A smooth unit interval
 * with a zero derivative where it meets the surrounding plateau. */
const blend = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/** @param half - Half-span in physical metres across the pad.
 * @param run - Distance to either untouched end of the dry parcel.
 * @param throat - Maximum transverse aperture at the inner survey.
 * @param metric - Limit interior shoulder growth independently of the pad.
 * @param phase - Per-owner bedding. @returns A local rock displacement
 * which is the identity on the terrain boundary and at the field cut.
 *
 * The old vestibule grew in proportion to the full parcel. On wide
 * slopes that produced a 13 m arch pinched into a 3 m tunnel over a
 * very short neck. Instead transport the metric bearing through the
 * opening. The wall can still vary asymmetrically outside the measured
 * clearance. Never stretch the support profile or clip a void by alpha. */
function shoulder(half: number, run: number, throat: number, phase: number, metric: boolean) {
  return ([x, y, z]: SitePoint): SitePoint => {
    if (z <= -3 || Math.abs(z) >= run || Math.abs(x) >= half) return [x, y, z];
    const ax = Math.abs(x) / half;
    const depth = Math.max(0, Math.min(1, -z / 1.5));
    const aperture = 0.4 + 0.83 * depth * (1 - depth);
    // Each lateral row is moved once, before subdivision. Never
    // squeeze the exterior crest into the throat. Doing so just under a
    // coarse hillside corner can turn entire pieces of mantle inside out.
    const tide = blend(1 - Math.abs(z) / run) * blend(-y / 0.92);
    // Transport the two spans separately. At the shoulder the outer
    // interval must still reach the exact neighbouring survey seam.
    const width = throat * (0.39 - 0.052 * depth + 0.028 * Math.sin(phase + 1.7 * z));
    const r = Math.max(0, (ax - aperture) / (1 - aperture));
    const mapped =
      ax <= aperture ? (ax * width) / aperture : width + (half - width) * r * (0.32 + 0.68 * r);
    // The Nature field widens between its end rings. On a large parcel
    // the excess can spill into the OUTER bank term (half - width), so
    // the same dry aperture passes on one survey and fails on another.
    // Keep the exterior, both exact rings and the sole grade fixed.
    // Roll off only this excess, before subdivision.
    // e / (1 + e / spare) is monotone with a unit slope at the join.
    // Keep 10% of the diameter in reserve for lean and residual tide;
    // the independent section reader still checks the final actual span.
    let span = mapped;
    if (metric && z > -1.5 && z < 0 && mapped > width) {
      const spare = 0.45 * throat - width;
      const excess = mapped - width;
      span = width + excess / (1 + excess / spare);
    }
    const sweep = tide * (1 - ax * ax);
    const lean = 0.31 * Math.sin(0.72 * y + 0.41 * z + phase) + 0.17 * Math.cos(1.1 * z - phase);
    const u = x + (Math.sign(x) * span - x) * tide + lean * sweep;
    const ridge = y > 0 ? y * (0.77 + 0.077 * Math.sin(0.38 * x + 0.28 * z + phase)) : y;
    return [u, ridge, z];
  };
}

/** @param p - One corner in the transported section.
 * @param half - Exact dry parcel half-width. @param run - Approach length.
 * @param phase - Repeatable mineral phase. @returns A forward displacement,
 * orthogonal to the arch plane. Never bend the new diagonals back over
 * themselves in (X,Y). The projection of the shoulders is checked from
 * above separately; distortion cannot create an invisible walkable layer. */
function weather(p: SitePoint, half: number, run: number, phase: number): SitePoint {
  const [u, y, z] = p;
  if (z <= -1.5 || Math.abs(z) >= run || Math.abs(u) >= half) return p;
  const sweep = blend(1 - Math.abs(z) / run) * (1 - (u / half) ** 2);
  const drop = Math.min((4.7 * 4.25) / 4.94, run * 0.275);
  const floor = z >= 0 ? -drop * (1 - z / run) : -drop + ((4.25 - drop) * z) / 1.5;
  const h = y - floor;
  // Both joins remain planar. For h≈0 even the displaced lateral
  // corners of a wide floor triangle must keep their exact Y and Z.
  const surface = sweep * blend((z + 1.5) / 1.5) * blend((h - 0.045) / 1.34);
  const bed = 0.93 * u + 1.17 * y + 0.35 * z + phase;
  const joint = Math.sin(bed) + 0.46 * Math.cos(2.11 * bed + 0.83 * u);
  const lip = surface * (0.48 + 0.17 * joint + 0.13 * Math.sin(0.46 * u - phase));
  return [u, y, z + lip];
}

/** @param a - One corner on the shared exposed crest. @param b - Its neighbour.
 * @returns A direction-independent, exact physical edge address. */
function crease(a: SitePoint, b: SitePoint) {
  const p = a.join("/"),
    q = b.join("/");
  return p < q ? p + ":" + q : q + ":" + p;
}

/** @param arch - Bounded positive triangles selected by the lintel solver.
 * @returns Maximum shared midpoint heights, including internal rake edges.
 * In the XY section each child from P to the midpoint M and the fan hub G
 * starts with one sixth of the parent's doubled area A. Raising M by h
 * subtracts h(Gx-Px) from that child and h(Qx-Gx) from its sibling.
 * Keep at least half of each area. Both the roof and the arch consume
 * the same cap, so a skinny rake cannot invert or split their seam. */
function crestLimits(arch: readonly Triangle[]) {
  const limits = new Map<string, number>();
  for (const [a, b, c] of arch) {
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const x = (a[0] + b[0] + c[0]) / 3;
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      if (p[2] !== 0 || q[2] !== 0 || p[1] < 0 || q[1] < 0) continue;
      const lever = Math.max(x - p[0], q[0] - x);
      if (lever <= 0) continue;
      const key = crease(p, q),
        y = (p[1] + q[1]) / 2 + area / (12 * lever);
      limits.set(key, Math.min(y, limits.get(key) ?? Infinity));
    }
  }
  return limits;
}

/** @param s - Destination worker frame.
 * @param half - Half-width of the exact terrain seam in metres.
 * @param run - Approach length in metres.
 * @param throat - Maximum clear width in metres.
 * @param seed - Owner stream independent of triangulation and LOD.
 * @param talus - Optional bounded weathered bed, independent of mesh tier.
 * @param throatFit - Optional metric collar; never alter a prior grant.
 * @returns A bounded corner weld for the receiving mantle, arch and
 * zipper only. Scalar interior triangles go straight to the writer.
 * The stock sink is local and synchronous; no uncharged SiteMesh is
 * allocated for a second complete interior. */
export function rockApron(
  s: Stock,
  half: number,
  run: number,
  throat: number,
  seed: number,
  talus?: number,
  throatFit?: DescentDemand["throatFit"],
) {
  const phase = 6.28 * noise(seed, 51, 79);
  const transport = shoulder(half, run, throat, phase, throatFit === "metric/v1");
  // Preserve the throat and join exactly. Disturb only the lifted mantle
  // of the new profile; it remains a single-valued height over the same
  // footprint. The old fold reader must see precisely the original crest.
  const displace = (v: SitePoint): SitePoint => {
    const p = transport(v);
    const [x, y, z] = p;
    if (talus === undefined || y <= 0 || Math.abs(x) >= half || Math.abs(z) >= run) return p;
    const strata =
      0.5 * Math.sin(0.59 * x + 0.16 * z + phase) + 0.29 * Math.sin(1.17 * x - 0.55 * z - phase);
    return [x, Math.min(4.7, y * (1.22 + strata)), z];
  };
  const corners = new Map<string, Corner>();
  const faces: { part: string; earth: boolean; n: SitePoint; c: readonly Corner[] }[] = [];
  /** @param v - Raw physical corner. @param earth - Wearing surface
   * rather than the inside roof. @returns A cache entry shared by
   * adjacent facets without rounding or keying on a triangle ordinal. */
  function point(v: SitePoint, earth: boolean): Corner {
    const key = (earth ? "e" : "s") + v.join("/");
    let c = corners.get(key);
    if (!c) {
      const p = weather(v, half, run, phase),
        [x, y, z] = p;
      const vein = 0.72 * x + 1.56 * y + 0.32 * z + phase;
      const tone =
        0.51 +
        0.23 * Math.sin(vein) +
        0.14 * Math.sin(0.46 * x - 0.27 * z - phase) +
        0.09 * Math.cos(3.73 * vein - y) -
        0.15 * blend(-z / 3);
      const grass = blend(y + 0.28) * blend(-z / 3);
      const stone = mix(0x393631, 0x947e69, tone);
      const earthBed = mix(mix(0x4c3c31, 0x93765a, tone), mix(0x566141, 0x908667, tone), grass);
      c = { p, tint: earth ? earthBed : stone, sum: [0, 0, 0] };
      corners.set(key, c);
    }
    return c;
  }
  /** @param part - Original named range. @param earth - Physical finish.
   * @param t - Exact oriented child. Give each real incident plane a
   * unit vote; the long outside walls must not flatten the small folds. */
  function emit(part: string, earth: boolean, t: Triangle) {
    const corners = t.map((v) => point(v, earth));
    const [p, q, r] = corners;
    if (!p || !q || !r || faces.length > 6900) throw Error("Excessive rock apron");
    const [a, b, c] = p.p,
      dx = q.p[0] - a,
      dy = q.p[1] - b,
      dz = q.p[2] - c;
    const u = r.p[0] - a,
      v = r.p[1] - b,
      w = r.p[2] - c;
    const x = dy * w - dz * v,
      y = dz * u - dx * w,
      z = dx * v - dy * u;
    const len = Math.hypot(x, y, z);
    if (!(len > 1e-9)) throw Error("Collapsed apron");
    const n: SitePoint = [x / len, y / len, z / len];
    for (const vertex of corners) for (const i of [0, 1, 2] as const) vertex.sum[i] += n[i];
    faces.push({ part, earth, n, c: corners });
  }
  /** @param a - Directed edge start. @param b - Its end.
   * @returns Whether this edge belongs to an independently emitted
   * boundary. Never introduce a midpoint on just one side of a join. */
  const fixed = (a: SitePoint, b: SitePoint) =>
    (a[0] === b[0] && Math.abs(a[0]) === half) ||
    (a[2] === b[2] && (Math.abs(a[2]) === run || a[2] === -1.5 || a[2] === -3));
  // The measured edition postpones at most 8×8×2 exterior triangles.
  // Compute the common cap from the whole wall before writing either side.
  const roof: Triangle[] | undefined = throatFit === "metric/v1" && talus ? [] : undefined;
  let limits: ReadonlyMap<string, number> | undefined;
  /** @param part - Authoritative range. @param earth - Actual finish.
   * @param t - Oriented, transported source triangle. Subdivide the
   * mapped surface, not a mixture of coarse and freshly remapped rows. */
  function split(part: string, earth: boolean, t: Triangle) {
    const [a, b, c] = t;
    if (part.startsWith("lip:")) {
      emit(part, earth, [a, b, c]);
      return;
    }
    // The front wall is checked in (X,Y), not by an axis-aligned box.
    // Only lift its interior fan hub along Z. Shared edges, including the
    // outside approach and its verified walking grade, remain coincident.
    const bulge =
      talus && part === "arch"
        ? 0.13 + 0.55 * (1 + Math.cos(phase + 2.27 * a[0] - 1.33 * b[1] + 0.73 * c[0]))
        : 0;
    const centre: SitePoint = [
      (a[0] + b[0] + c[0]) / 3,
      (a[1] + b[1] + c[1]) / 3,
      (a[2] + b[2] + c[2]) / 3 + bulge,
    ];
    // A single conforming fan level. Edge decisions depend on that
    // edge alone, never the selected neighbouring material or slot.
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      if (fixed(p, q)) emit(part, earth, [p, q, centre]);
      else {
        // Lift exposed crest edges only; never lower a high endpoint into
        // an arch fan. Both sheets see the same symmetric midpoint formula.
        const x = (p[0] + q[0]) * 0.5,
          y = (p[1] + q[1]) * 0.5;
        const ridge =
          talus && p[2] === 0 && q[2] === 0 && p[1] >= 0 && q[1] >= 0
            ? Math.min(
                4.87,
                limits?.get(crease(p, q)) ?? Infinity,
                y + 0.85 + 0.76 * Math.sin(1.4 * x + phase) + 0.08 * Math.cos(2.41 * x - phase),
              )
            : y;
        const middle: SitePoint = [x, ridge, (p[2] + q[2]) / 2];
        emit(part, earth, [p, middle, centre]);
        emit(part, earth, [middle, q, centre]);
      }
    }
  }
  const section: Triangle[] = [];
  const capture: SiteMesh["face"] = (_owner, part, slot, _colour, vertices) => {
    const [a, b, c] = vertices;
    if (!a || !b || !c || vertices.length !== 3 || (slot !== "earth" && slot !== "stone"))
      throw Error("Expected triangular portal");
    const t: Triangle = [displace(a), displace(b), displace(c)];
    if (part === "arch") section.push(t);
    else if (roof && part === "mantle") {
      if (roof.length >= 128 || slot !== "earth") throw Error("Invalid outer rake");
      roof.push(t);
    } else split(part, slot === "earth", t);
  };
  return {
    stock: new Stock({ face: capture, detail: s.mesh.detail }, s.owner, [0, 0, 0]),
    /** Flush actual physical facets. Two different materials at the
     * same point keep a crease. A seam never averages opposing normals. */
    finish() {
      const arch = lintel(section);
      if (roof) {
        limits = crestLimits(arch);
        for (const t of roof) split("mantle", true, t);
      }
      for (const t of arch) split("arch", false, t);
      for (const { part, earth, n, c } of faces) {
        const shade = c.map(({ sum }): SitePoint => {
          const length = Math.hypot(...sum);
          const [x, y, z] =
            sum[0] * n[0] + sum[1] * n[1] + sum[2] * n[2] > 0.17 * length
              ? ([sum[0] / length, sum[1] / length, sum[2] / length] as const)
              : n;
          return [s.cos * x + s.sin * z, y, -s.sin * x + s.cos * z];
        });
        s.mesh.face(
          s.owner,
          part,
          earth ? "earth" : "stone",
          0,
          c.map((v) => s.point(v.p)),
          shade,
          c.map((v) => v.tint),
        );
      }
      if (talus) {
        const bed: Triangle[] = [];
        for (const { part, c } of faces) {
          if (part !== "approach" && part !== "mantle") continue;
          const [a, b, d] = c;
          if (a && b && d) bed.push([a.p, b.p, d.p]);
        }
        sowTalus(s, bed, half, run, seed, talus);
      }
    },
  };
}
