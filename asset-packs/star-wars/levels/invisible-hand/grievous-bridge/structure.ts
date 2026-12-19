import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { isGrievousBridgeExteriorSurveyOwner } from "./exterior";
import { grievousSourceUnitsPerMetre } from "./reference-frame";
import { shellFinishes, shellOwners, shellProfiles, shellInstances } from "./structure-recipes";
import { grievousSurface } from "./structure-surfaces";

type Lod = 0 | 1 | 2;
/** Geometry ownership filter; all options preserve the same measured datums. */
type SurveySection = "all" | "envelope" | "cabin";
type MutablePoint = [number, number, number];
type OwnerRange = {
  part: string;
  slot: ReturnType<typeof parseLocalId>;
  firstIndex: number;
  indexCount: number;
};
type Batch = { positions: number[]; normals: number[]; indices: number[]; ranges: OwnerRange[] };
const fresh = (): Batch => ({ positions: [], normals: [], indices: [], ranges: [] });
const need = <T>(v: T | undefined): T => {
  if (v === undefined) throw RangeError("Incomplete bridge profile");
  return v;
};
/** Survey recipes store control points relative to a component datum at an
 * eighth of a source unit. This is not a GPU vertex stream; the selected
 * curvature error produces a new tessellation for each viewing distance. */
const scale = 1 / (8 * grievousSourceUnitsPerMetre);
const diff = (a: Vec3, b: Vec3): MutablePoint => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): MutablePoint => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a: Vec3): MutablePoint => {
  const l = Math.hypot(...a);
  return l > 1e-10 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
};

/** Evaluate a linear (2) or quadratic (3) Bernstein basis or its derivative.
 * @param count - Number of control points along this axis.
 * @param t - Parameter in [0,1].
 * @param derivative - Evaluate the tangent basis instead of position. */
function basis(count: number, t: number, derivative = false): number[] {
  return count === 2
    ? derivative
      ? [-1, 1]
      : [1 - t, t]
    : derivative
      ? [-2 * (1 - t), 2 - 4 * t, 2 * t]
      : [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];
}
/** Blend the row-major control lattice; the same equation yields positions
 * and tangents, so reduced LODs don't leave faceted highlights on rounded
 * frames and cylindrical service bundles. */
function blend(grid: readonly Vec3[], u: readonly number[], v: readonly number[]): MutablePoint {
  const p: MutablePoint = [0, 0, 0];
  for (let j = 0; j < u.length; j++)
    for (let k = 0; k < v.length; k++) {
      const q = need(grid[j * v.length + k]),
        w = need(u[j]) * need(v[k]);
      p[0] += q[0] * w;
      p[1] += q[1] * w;
      p[2] += q[2] * w;
    }
  return p;
}
/** Append one valid indexed face. Pole tips and coplanar contour unions can
 * share a boundary point; reject zero-area triangles rather than emitting
 * vectors with invalid normals or meaningless contact triangles. */
function triangle(b: Batch, a: number, c: number, d: number): void {
  const p = b.positions,
    point = (i: number): MutablePoint => [need(p[3 * i]), need(p[3 * i + 1]), need(p[3 * i + 2])];
  if (Math.hypot(...cross(diff(point(c), point(a)), diff(point(d), point(a)))) > 1e-8)
    b.indices.push(a, c, d);
}
/** Convex merged planar brush outlines can be safely triangulated as a fan.
 * Concavities and annuli are constrained-partitioned in the offline survey.
 * @param b - Current renderer batch. @param q - Counterclockwise room-space contour. */
function panel(b: Batch, q: readonly Vec3[]): void {
  // Unioned plates occasionally keep an exactly collinear boundary knot.
  // Quantization can move it inward by a fraction of a millimetre and make a
  // backwards fan sliver; remove only true mid-edge knots within 1.5 mm.
  const contour = [...q];
  for (let i = contour.length - 1; i >= 0 && contour.length > 3; i--) {
    const a = need(contour[(i + contour.length - 1) % contour.length]),
      p = need(contour[i]),
      c = need(contour[(i + 1) % contour.length]),
      seg = diff(c, a),
      ap = diff(p, a),
      l = Math.hypot(...seg),
      dot = seg[0] * ap[0] + seg[1] * ap[1] + seg[2] * ap[2];
    if (l > 0.001 && dot > 0 && dot < l * l && Math.hypot(...cross(seg, ap)) / l < 0.0015)
      contour.splice(i, 1);
  }
  q = contour;
  const shift = b.positions.length / 3,
    a = need(q[0]),
    sum: MutablePoint = [0, 0, 0];
  for (let i = 1; i + 1 < q.length; i++) {
    const c = cross(diff(need(q[i]), a), diff(need(q[i + 1]), a));
    for (const k of [0, 1, 2] as const) sum[k] += c[k];
  }
  if (Math.hypot(...sum) < 1e-8) return;
  const n = norm(sum);
  for (const v of q) {
    b.positions.push(...v);
    b.normals.push(...n);
  }
  for (let i = 1; i + 1 < q.length; i++) triangle(b, shift, shift + i, shift + i + 1);
}
/** Make the mathematically reconstructed curved skin, or its narrow projected
 * circuit marks. A patch fit differentiates its own control net. It never
 * draws a white (or green) rectangle over the physical deck.
 * @param b - Material batch. @param q - Bézier controls in room metres.
 * @param kind - Row / column control counts. @param lod - Distance tier.
 * @param projection - Generate non-solid sparse luminous marks on the actual
 * lower terrace without building a fake planar deck on top of it. */
function curved(
  b: Batch,
  q: readonly Vec3[],
  kind: number,
  lod: Lod,
  projection?: readonly number[],
): void {
  const n = Math.floor(kind / 10),
    m = kind % 10;
  const at = (u: number, v: number) => blend(q, basis(n, u), basis(m, v));
  if (projection) {
    const [family, oX, oY, Ux, Uy, Vx, Vy] = projection.map((v, i) => (i === 0 ? v : v / 1024));
    if (
      family === undefined ||
      oX === undefined ||
      oY === undefined ||
      Ux === undefined ||
      Uy === undefined ||
      Vx === undefined ||
      Vy === undefined
    )
      throw RangeError("Missing projector calibration");
    const det = Ux * Vy - Uy * Vx;
    if (Math.abs(det) < 0.01) throw RangeError("Collapsed projector drawing axes");
    const local = (u: number, v: number): [number, number] => [
      ((u - oX) * Vy - (v - oY) * Vx) / det,
      (Ux * (v - oY) - Uy * (u - oX)) / det,
    ];
    const corners = [
      [oX, oY],
      [oX + Ux, oY + Uy],
      [oX + Vx, oY + Vy],
      [oX + Ux + Vx, oY + Uy + Vy],
    ] as const;
    const steps = lod === 0 ? 26 : lod === 1 ? 18 : 8,
      diag = family <= 2,
      rows = family === 1 || family === 3 ? [-1, 1] : [0];
    for (
      let A = Math.floor(Math.min(...corners.map((p) => p[0])));
      A <= Math.floor(Math.max(...corners.map((p) => p[0])));
      A++
    )
      for (
        let B = Math.floor(Math.min(...corners.map((p) => p[1])));
        B <= Math.floor(Math.max(...corners.map((p) => p[1])));
        B++
      )
        for (const row of rows)
          for (let k = 0; k < steps; k++) {
            const f = (k + 0.5) / steps,
              u = A + (diag ? 0.13 + 0.74 * f : f) + (diag ? -0.035 * row : 0),
              v = B + (diag ? 0.12 + 0.76 * f : 0.5) + (diag ? 0.037 : 0.085) * row;
            const dx = diag ? 0.69 : 1,
              dy = diag ? 0.72 : 0,
              w = 0.16 / steps,
              h = diag ? 0.055 : 0.067;
            let quad: [number, number][] = [
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
            ].map(([i, j]) => local(u + i! * dx * w - j! * dy * h, v + i! * dy * w + j! * dx * h));
            // Clip each emitter in the parametric domain, including the few that
            // straddle the side of a projected quadsheet.
            for (const a of [0, 1] as const)
              for (const edge of [0, 1]) {
                const clipped: [number, number][] = [];
                for (let i = 0; i < quad.length; i++) {
                  const p = need(quad[i]),
                    r = need(quad[(i + 1) % quad.length]),
                    inP = edge === 0 ? p[a] >= 0 : p[a] <= 1,
                    inR = edge === 0 ? r[a] >= 0 : r[a] <= 1;
                  if (inP) clipped.push(p);
                  if (inP !== inR) {
                    const t = (edge - p[a]) / (r[a] - p[a]);
                    clipped.push([p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t]);
                  }
                }
                quad = clipped;
              }
            if (quad.length < 3) continue;
            const plate = quad.map(([u, v]) => {
              const p = at(u, v);
              p[1] += 0.004;
              return p;
            });
            const normal = cross(
              diff(need(plate[1]), need(plate[0])),
              diff(need(plate[2]), need(plate[0])),
            );
            panel(b, normal[1] < 0 ? plate.reverse() : plate);
          }
    return;
  }
  const span = [7, 4, 2][lod] ?? 2;
  const uN = n === 3 ? span : 1,
    vN = m === 3 ? span : 1,
    base = b.positions.length / 3;
  for (let i = 0; i <= uN; i++)
    for (let j = 0; j <= vN; j++) {
      const u = i / uN,
        v = j / vN,
        uBasis = basis(n, u),
        vBasis = basis(m, v),
        pos = blend(q, uBasis, vBasis);
      let tangent = cross(blend(q, basis(n, u, true), vBasis), blend(q, uBasis, basis(m, v, true)));
      if (Math.hypot(...tangent) < 1e-8) {
        // A tensor pole may collapse one entire boundary to a point. Use the
        // limiting interior normal instead of leaving arbitrary normals there.
        const uu = u * 0.998 + 0.001,
          vv = v * 0.998 + 0.001;
        tangent = cross(
          blend(q, basis(n, uu, true), basis(m, vv)),
          blend(q, basis(n, uu), basis(m, vv, true)),
        );
      }
      b.positions.push(...pos);
      b.normals.push(...norm(tangent));
    }
  for (let i = 0; i < uN; i++)
    for (let j = 0; j < vN; j++) {
      const a = base + i * (vN + 1) + j,
        c = a + vN + 1;
      triangle(b, a, c, c + 1);
      triangle(b, a, c + 1, a + 1);
    }
}

/** Rebuild the original four-tier forward deck from measured structural
 * profiles. Faceted stock, glazed visor, rear double gate, rail caps, overhead
 * ribs, service pipes and projected deck lines retain separate semantic owners.
 * No source-file path, bitmap, baked lighting, or GLB loader is required.
 * @param lod - 0: close, 1: mid, 2: distant; structural datums never move.
 * @param section - Select all measured structure, the permanent aperture
 * assembly, or its interior complement before allocating any geometry.
 * @returns One indexed draw per used finish (and extra batches only if needed). */
export function buildGrievousStructure(
  lod: Lod = 0,
  section: SurveySection = "all",
): readonly GalleryMesh[] {
  if (lod !== 0 && lod !== 1 && lod !== 2)
    throw RangeError("Invalid Grievous bridge structural LOD");
  const groups = new Map<number, Map<number, (readonly number[])[]>>();
  for (const instance of shellInstances) {
    const fi = need(instance[0]),
      oi = need(instance[1]);
    // Decide physical ownership before grouping: the same metal finish can
    // cover both mullions and deck components. Splitting finished draws would
    // retain unused vertices or double the exact translucent pane indices.
    if (
      section !== "all" &&
      isGrievousBridgeExteriorSurveyOwner(need(shellOwners[oi])) !== (section === "envelope")
    )
      continue;
    let owners = groups.get(fi);
    if (!owners) {
      owners = new Map();
      groups.set(fi, owners);
    }
    let occ = owners.get(oi);
    if (!occ) {
      occ = [];
      owners.set(oi, occ);
    }
    occ.push(instance);
  }
  const result: GalleryMesh[] = [];
  for (const [fi, ownerGroups] of groups) {
    const finish = need(shellFinishes[fi]);
    let out = fresh(),
      partNumber = 0;
    const commit = () => {
      if (!out.indices.length) return;
      const positions = Float32Array.from(out.positions),
        normals = Float32Array.from(out.normals);
      result.push({
        // A shared finish in both sections needs two distinct draw addresses.
        // The per-surface owner and slot below keep their measured identities.
        part:
          "grievous.structure." +
          finish.toLowerCase() +
          (section === "all" ? "." : "." + section + ".") +
          partNumber++,
        material: "star-wars:grievous." + finish.toLowerCase(),
        ...grievousSurface(finish, lod, positions, normals),
        positions,
        normals,
        indices: Uint16Array.from(out.indices),
        surfaces: out.ranges,
      });
      out = fresh();
    };
    for (const [oi, rows] of ownerGroups) {
      const part = "grievous.structure." + need(shellOwners[oi]),
        slot = parseLocalId(part + "." + finish.toLowerCase(), "");
      let first = out.indices.length;
      const end = () => {
        const count = out.indices.length - first;
        if (count) out.ranges.push({ part, slot, firstIndex: first, indexCount: count });
      };
      for (const row of rows) {
        if (out.positions.length / 3 > 64000) {
          end();
          commit();
          first = 0;
        }
        const shape = need(shellProfiles[need(row[2])]),
          kind = need(shape[0]),
          a = need(row[3]),
          b = need(row[4]),
          c = need(row[5]),
          sx = need(row[6]),
          sz = need(row[7]);
        const q: Vec3[] = [];
        for (let i = 1; i < shape.length; i += 3)
          q.push([
            (a + sx * need(shape[i])) * scale,
            (b + need(shape[i + 1])) * scale,
            (c + sz * need(shape[i + 2])) * scale,
          ]);
        if (kind === 0) panel(out, sx * sz < 0 ? q.reverse() : q);
        else curved(out, q, kind, lod, finish === "projection" ? row.slice(8) : undefined);
      }
      end();
    }
    commit();
  }
  return result;
}
