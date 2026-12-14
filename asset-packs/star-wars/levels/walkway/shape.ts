import type { GalleryMesh, GeometryBatch } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../shared/facets";
import { symbol, type Paint, type Role } from "./identity";
import { type Strip, tau } from "./layout";
import type { Controls } from "./parameters";

/** The optical tread and the solid walking plane share vertices; applied
 * markings use their own +Y elevation so no coplanar depth ties are needed. */
export const lift = 0.004;
const up: Vec3 = [0, 1, 0],
  down: Vec3 = [0, -1, 0];
/** @param a - Start in metres. @param b - End in metres. @returns Direction from b toward a. */
const out = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param p - Deck settings. @returns Physical coating responses; apparent light
 * is local to lens surfaces, not a claim to illuminate the whole environment. */
export function palette(p: Controls): Record<Paint, GalleryFinish> {
  const metal = { roughness: 0.82 - 0.62 * p.polish, metallic: 0.52, weathering: p.wear },
    diffuser = { roughness: 0.28, emission: p.glow };
  return {
    deck: { ...metal, rgb: p.deckColor },
    trim: { ...metal, rgb: p.trimColor, metallic: 0.68 },
    base: { ...metal, rgb: p.baseColor },
    lamp: { ...diffuser, rgb: p.lightColor },
    dash: { ...diffuser, rgb: p.edgeColor },
    foil: { ...metal, rgb: p.gridColor, metallic: 0.44, emission: p.glow * 0.41 },
  };
}
/** Reuse the setting's two-pass packed writer. The visible owner is chosen
 * at each addressed feature while material buffers are shared across owners. */
class Plating extends Facets<null, Paint> {
  /** @param id - Stable component, not the position of this triangle in a batch. */
  own(id: string) {
    this.owner = id;
  }
}
/** A drawable record can be omitted at a distance without altering its identity or its siblings. */
export interface Feature {
  /** Qualified local occurrence. */ readonly id: string;
  /** Placed module frame, independent of how many marks it carries. */ readonly owner: string;
  /** Stable semantic type. */ readonly role: Role;
  /** One material per feature. */ readonly paint: Paint;
  /** Last render level where the geometry exists. */ readonly last: number;
  /** Lens centre or assembly datum in the local strip frame, in metres. */ readonly centre: Vec3;
  /** @param m - Packed writer; repeated once for sizing and once for emission. */
  emit(m: Plating): void;
}
/** @param s - Continuous local chart. @param visit - Consecutive chord visitor. */
function intervals(s: Strip, visit: (t: number, next: number) => void) {
  let previous = 0;
  for (const t of s.stations) {
    if (t > previous) visit(previous, t);
    previous = t;
  }
}
/** @param s - Bound local chart. @param visit - Triangle or convex quad with a single
 * diagonal. The pad collapses only its central edge; never emit a zero-area triangle. */
function top(s: Strip, visit: (a: Vec3, b: Vec3, c: Vec3, d?: Vec3) => void) {
  intervals(s, (t, u) => {
    visit(s.at(t, 0), s.at(t, 1), s.at(u, 1), s.p.shape === "pad" ? undefined : s.at(u, 0));
  });
}
/** @param pieces - Joined tracks. @returns Upward-facing contacts for the
 * actual deck, not a disc across a shaft, an AABB or decorative lights. */
export function deckContact(pieces: readonly Strip[]): Float32Array<ArrayBuffer> {
  const faces: number[] = [];
  /** @param a - First point. @param b - Second point. @param c - Third point.
   * Flip the winding for a clockwise chart, e.g. a negative sweep. */
  function tri(a: Vec3, b: Vec3, c: Vec3) {
    const v = out(b, a),
      w = out(c, a);
    if (v[2] * w[0] - v[0] * w[2] > 0) faces.push(...a, ...b, ...c);
    else faces.push(...a, ...c, ...b);
  }
  for (const s of pieces)
    top(s, (a, b, c, d) => {
      tri(a, b, c);
      if (d) tri(a, c, d);
    });
  return new Float32Array(faces);
}
/** @param s - Module chart. @param t - Normalized station. @param edge - Inner or outer edge.
 * @param depth - Distance downward as a fraction of the full structural depth.
 * @param inset - Shoulder fraction. @returns Edge strip point in assembly coordinates.
 * Joins return to full stock at the cut so the adjacent section has no underside hole. */
function corner(s: Strip, t: number, edge: 0 | 1, depth: number, inset: number) {
  const p = s.p;
  const untapered =
    (edge === 0 && p.shape === "pad") ||
    (edge === 1 && s.opening(t)) ||
    (!s.caps && (t === 0 || t === 1) && p.shape === "arc");
  const u = untapered
    ? 0
    : Math.min(0.12, (0.6 * p.thickness) / (p.shape === "pad" ? p.radius : p.width)) *
      p.bevel *
      inset;
  return s.at(t, edge === 0 ? u : 1 - u, -depth * p.thickness);
}
/** @param s - Placed track. @returns One unbroken upper plane, distinct side
 * fascias, end plates and underside. No side or cap closes an orbital joint. */
function frame(s: Strip): Feature[] {
  const pad = s.p.shape === "pad";
  const pieces: Feature[] = [
    {
      owner: s.id,
      id: s.id + ".tread",
      paint: "deck",
      role: "tread",
      centre: pad ? s.at(0, 0) : s.at(0.5, 0.5),
      last: 2,
      emit(g) {
        top(s, (a, b, c, d) => {
          g.face("deck", up, a, b, c, d);
        });
      },
    },
    {
      owner: s.id,
      id: s.id + ".soffit",
      paint: "base",
      role: "keel",
      centre: s.at(0.5, pad ? 0 : 0.5, -s.p.thickness),
      last: 2,
      emit(g) {
        intervals(s, (t, u) => {
          g.face(
            "base",
            down,
            corner(s, t, 0, 1, 1),
            corner(s, t, 1, 1, 1),
            corner(s, u, 1, 1, 1),
            pad ? undefined : corner(s, u, 0, 1, 1),
          );
        });
      },
    },
  ];
  // Lands at the same upper and lower corners at all levels. At distance
  // the folded cheek becomes a single sloping plane, not a thinner slab.
  const shoulder = (level: number): readonly (readonly [number, number])[] =>
    level === 0
      ? [
          [0, 0],
          [0.26, 0],
          [0.72, 1],
          [1, 1],
        ]
      : level === 1
        ? [
            [0, 0],
            [0.38, 0],
            [1, 1],
          ]
        : [
            [0, 0],
            [1, 1],
          ];
  for (const edge of [0, 1] as const) {
    if (edge === 0 && pad) continue;
    pieces.push({
      owner: s.id,
      id: s.id + (edge ? ".outer" : ".inner"),
      role: "fascia",
      paint: "trim",
      last: 2,
      centre: s.at(0.5, edge, -s.p.thickness / 2),
      emit(g) {
        const profile = shoulder(g.level);
        intervals(s, (t, u) => {
          if (edge === 1 && s.opening((t + u) / 2)) return;
          const normal = out(s.at((t + u) / 2, edge), s.at((t + u) / 2, 0.5));
          let a = corner(s, t, edge, 0, 0),
            b = corner(s, u, edge, 0, 0);
          for (const [depth, inset] of profile.slice(1)) {
            const c = corner(s, u, edge, depth, inset),
              d = corner(s, t, edge, depth, inset);
            g.face("trim", normal, a, b, c, d);
            a = d;
            b = c;
          }
        });
      },
    });
  }
  if (s.caps)
    for (const t of [0, 1])
      pieces.push({
        owner: s.id,
        id: s.id + (t ? ".exit" : ".entry"),
        role: "cap",
        paint: "base",
        last: 2,
        centre: s.at(t, 0.5, -s.p.thickness / 2),
        emit(g) {
          const normal = out(s.at(t, 0.5), s.at(t ? 0.999 : 0.001, 0.5));
          let a = s.at(t, 0),
            b = s.at(t, 1);
          for (const [depth, inset] of shoulder(g.level).slice(1)) {
            const c = corner(s, t, 1, depth, inset),
              d = corner(s, t, 0, depth, inset);
            g.face("base", normal, a, b, c, d);
            a = d;
            b = c;
          }
        },
      });
  return pieces;
}
/** @param s - Local strip. @param a - Start fraction. @param b - End fraction.
 * @param l - Inner limit. @param r - Outer limit. @param y - Height from datum.
 * @param g - Writer. @param paint - Physical slot. Long dashes follow the bend;
 * never draw a long straight chord over an open bore at low station density. */
function stripe(
  s: Strip,
  a: number,
  b: number,
  l: number,
  r: number,
  y: number,
  g: Plating,
  paint: Paint,
) {
  const angle =
    s.p.shape === "span" ? 0 : s.p.shape === "arc" ? (Math.abs(s.p.sweepDegrees) * tau) / 360 : tau;
  const steps = Math.max(1, Math.ceil((b - a) * angle * 10));
  for (let i = 0; i < steps; i++) {
    const t = a + ((b - a) * i) / steps,
      u = a + ((b - a) * (i + 1)) / steps;
    g.face(paint, up, s.at(t, l, y), s.at(t, r, y), s.at(u, r, y), s.at(u, l, y));
  }
}
/** @param s - Deck. @param i - Station address. @param a - First corner.
 * @param b - Last corner. @returns Single coherent stiffener with an exposed
 * bottom and four exposed cheeks. Its hidden mating face would fight the keel. */
function stiffener(s: Strip, i: number, a: number, b: number): Feature {
  const l = s.p.shape === "pad" ? 0.32 : 0.17,
    r = 0.83,
    top = -s.p.thickness,
    bottom = top - s.p.ribDepth;
  const points = (y: number) =>
    [s.at(a, l, y), s.at(a, r, y), s.at(b, r, y), s.at(b, l, y)] as const;
  const centre = s.at((a + b) / 2, (l + r) / 2, (top + bottom) / 2);
  return {
    owner: s.id,
    id: s.id + ".rib." + String(i),
    paint: "trim",
    role: "stiffener",
    centre,
    last: 0,
    emit(g) {
      const upper = points(top),
        lower = points(bottom);
      g.face("trim", down, ...lower);
      for (const [k, p] of upper.entries()) {
        const next = (k + 1) % 4;
        const n = out(p, centre);
        g.face("trim", n, p, upper[next] ?? p, lower[next] ?? p, lower[k] ?? p);
      }
    },
  };
}
/** @param s - Linear or swept module. @returns A stable feature plan, not a
 * precomputed high-resolution mesh. IDs are independent of the demand level. */
export function features(s: Strip): Feature[] {
  const p = s.p,
    out = frame(s),
    pad = p.shape === "pad",
    pattern = p.stripePattern,
    count = Math.min(96, Math.max(s.caps ? 1 : 4, Math.round(s.run / p.pitch)));
  for (let i = 0; i < count; i++) {
    const centre = (i + 0.5) / count,
      half = p.duty / (2 * count),
      a = centre - half,
      b = centre + half;
    const lo = pad ? 0.67 - p.spread * 0.25 : 0.5 - p.spread / 2,
      hi = pad ? 0.67 + p.spread * 0.25 : 0.5 + p.spread / 2;
    const prefix = s.id + "." + String(i);
    if (pattern === "bars") {
      // The middle diffuser survives distance; the outer bars are not
      // reassigned to it. Near = all lenses, medium = all, far = one.
      for (let k = 0; k < p.bars; k++) {
        const l = a + ((k + p.gap / 2) * (b - a)) / p.bars,
          r = a + ((k + 1 - p.gap / 2) * (b - a)) / p.bars;
        out.push({
          owner: s.id,
          id: prefix + ".bar." + String(k),
          role: "field",
          paint: "lamp",
          last: k === Math.floor(p.bars / 2) ? 2 : 1,
          centre: s.at((l + r) / 2, (lo + hi) / 2, lift),
          emit(g) {
            stripe(s, l, r, lo, hi, lift, g, "lamp");
          },
        });
      }
    } else if (pattern === "grid") {
      out.push({
        owner: s.id,
        id: prefix + ".grid",
        role: "grid",
        paint: "foil",
        last: 2,
        centre: s.at(centre, (lo + hi) / 2, lift),
        emit(g) {
          // A broken four-cell grille. Across-bars stop at the upright
          // boundaries, preventing co-planar overlaps in the lit inlay.
          const dt = (b - a) * p.stroke,
            du = (hi - lo) * p.stroke,
            mid = (hi + lo) / 2;
          const rows = g.level === 2 ? [a + dt / 2, b - dt / 2] : [a + dt / 2, centre, b - dt / 2];
          for (const x of rows) stripe(s, x - dt / 2, x + dt / 2, lo, hi, lift, g, "foil");
          if (g.level < 2)
            for (const v of [lo + du / 2, mid, hi - du / 2]) {
              stripe(s, a + dt, centre - dt / 2, v - du / 2, v + du / 2, lift, g, "foil");
              stripe(s, centre + dt / 2, b - dt, v - du / 2, v + du / 2, lift, g, "foil");
            }
        },
      });
    }
    // A pad has no inner seam. A ring has a continuous bore and broken
    // outer trim where the neighbouring run enters at a clipped chord.
    if (p.edgeDashes && pattern !== "none")
      for (const side of [0, 1]) {
        if ((side === 0 && pad) || (side === 1 && s.opening(centre))) continue;
        const margin = 0.035,
          l = side ? 1 - margin - p.dashWidth : margin,
          w = p.dashDuty / (2 * count);
        out.push({
          owner: s.id,
          id: prefix + ".dash." + String(side),
          role: "edge",
          paint: "dash",
          last: pattern === "edge" ? 2 : 1,
          centre: s.at(centre, l + p.dashWidth / 2, lift),
          emit(g) {
            stripe(s, centre - w, centre + w, l, l + p.dashWidth, lift, g, "dash");
          },
        });
      }
    if (p.ribDepth > 0) out.push(stiffener(s, i, centre - 0.04 / count, centre + 0.04 / count));
  }
  return out;
}
/** @param id - Stable grouping address. @param specs - Plan shared by the standalone and hall builds.
 * @param lod - Requested (and only emitted) detail. @returns One populated draw per surface treatment. */
export function draw(id: string, specs: readonly Feature[], lod: number): GeometryBatch[] {
  const writer = new Plating(id, null, lod, 1);
  return writer.build((g) => {
    for (const f of specs)
      if (lod <= f.last) {
        g.own(f.id);
        f.emit(g);
      }
  });
}
/** @param batches - Owned strip buffers. @param group - Root assembly key.
 * @param p - Shared local treatments. @returns Zero-copy view for the larger hall.
 * The independent Models card instead follows the full checked SDK path. */
export function gallery(
  batches: readonly GeometryBatch[],
  group: string,
  p: Controls,
): GalleryMesh[] {
  const swatches = palette(p);
  return batches.map((b) => {
    const paint = b.id.slice(b.id.lastIndexOf(".") + 1) as Paint;
    const { rgb, ...response } = swatches[paint];
    return {
      part: group,
      material: symbol("coat." + paint),
      color: [((rgb >> 16) & 255) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255],
      ...response,
      positions: b.positions,
      normals: b.normals,
      indices: b.indices,
      surfaces: b.surfaces.map((r) => ({ ...r, part: r.slot.slice(0, r.slot.lastIndexOf(".")) })),
    };
  });
}
