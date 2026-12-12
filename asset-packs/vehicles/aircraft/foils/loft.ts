import type { Aircraft, Paint, Pen, V } from "../mesh";
import { ordinate, rad, type Section } from "./profile";

/** Map a neutral section into a cross-span plane. Using a two-vector in XY
 * leaves the chord parallel to Z, even on a canted fin or winglet. */
export interface Frame extends Section {
  /** Unit section normal, X component. */ readonly nx: number;
  /** Unit section normal, Y component. */ readonly ny: number;
}
/** @param s - Normalised root-to-tip distance. @returns A section in asset space. */
export type Foil = (s: number) => Frame;
/** A moving portion is cut out of the neutral loft. Identical hinge coordinates
 * in the two patches avoid disconnected trim when a control is lowered. */
interface Control {
  /** Unique child name. */ readonly name: string;
  /** Semantic role, independent of the finish. */ readonly type: string;
  /** Local chord fraction at the pivot. */ readonly hinge: number;
  /** Positive deflection lowers the trailing edge along the local normal. */ readonly angle: number;
}
/** The planform is partitioned into adjacent intervals in ascending span order. */
export interface Bay {
  /** Root boundary in [0,1). */ readonly start: number;
  /** End boundary in (start,1]. */ readonly end: number;
  /** Inboard span station on a buried root, sampled by chord fraction
   * and signed skin. Only the first fixed bay can have this boundary. */
  readonly socket?: (u: number, face: number) => number;
  /** Optional articulated trailing portion. */ readonly move?: Control;
  /** Override the base finish, e.g. a tip stripe. */ readonly finish?: Paint;
}

/** @param q - Local foil coordinates.
 * @param u - Chord fraction measured from the leading edge.
 * @param face - −1 lower, +1 upper, zero centre.
 * @param move - Optional articulated portion including its pivot.
 * @param lift - Additional skin-normal distance in metres for applied details.
 * @returns A point in asset space. Rotate the mean line in the (aft, up)
 * plane about the pivot. The thickness offsets stay parallel to the fixed
 * section normal, so the two skins share the full hinge cross-section at
 * every angle. This models a flexible seal rather than a cylindrical pin. */
export function point(q: Frame, u: number, face = 0, move?: Control, lift = 0): V {
  let h = ordinate(q, u, face) + lift,
    aft = q.chord * u;
  if (move && move.angle !== 0) {
    const pivot = ordinate(q, move.hinge, 0),
      dy = ordinate(q, u, 0) - pivot,
      distance = (u - move.hinge) * q.chord;
    // Reserve the lower skin and a narrow lip for the fairing. A very
    // short undercarriage caps positive travel before the flap hits ground.
    const clearance = (q.y - q.thickness * 0.55) / q.chord - q.slope;
    const angle = move.angle * rad;
    const a =
      q.ny > 0 && angle > 0
        ? Math.min(angle, Math.asin(Math.max(0, Math.min(1, clearance / (1 - move.hinge)))))
        : angle;
    aft += distance * (Math.cos(a) - 1) + dy * Math.sin(a);
    h += dy * (Math.cos(a) - 1) - distance * Math.sin(a);
  }
  return [q.x + q.nx * h, q.y + q.ny * h, q.z - aft];
}

/** @param a - Inboard endpoint. @param b - Outboard endpoint.
 * @returns The unit hinge axis in asset space. Endpoints are separated by
 * positive span even on an unswept, constant-chord fin. */
export function axis(a: V, b: V): V {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    length = Math.hypot(dx, dy, dz);
  return [dx / length, dy / length, dz / length];
}

/** @param m - Single requested representation.
 * @param foil - Surface field over the whole semispan.
 * @param side - Sign that rotates the local thickness axis towards the tip.
 * @param bay - Exact span interval.
 * @param paint - Material of both skins and any closing faces.
 * @param low - Chord fraction at the forward boundary.
 * @param high - Chord fraction at the aft boundary.
 * @param count - Chord subdivisions in this interval.
 * @param reduced - Smaller foil, allowing fewer span samples.
 * @param move - Motion of this interval only.
 * Draw +Y and −Y skins (or their canted equivalents) using the same span
 * grid on all neighbouring strips. Square the chord parameter at the nose
 * to cancel the square-root radius in the NACA profile. This concentrates
 * samples at the highest curvature without charging the flatter trailing edge. */
function strip(
  m: Pen,
  foil: Foil,
  side: number,
  bay: Bay,
  paint: Paint,
  low: number,
  high: number,
  count: number,
  reduced: boolean,
  move?: Control,
) {
  const density =
      m.level === 0 ? (reduced ? 10 : 22) : m.level === 1 ? (reduced ? 5 : 10) : reduced ? 2 : 4,
    rows = Math.ceil((bay.end - bay.start) * density),
    // Parameterise the first strip between its curved socket and the
    // untouched outboard rib. Retain the original bay address and grid,
    // including the leading lip and the normals at material boundaries.
    station = (s: number, u: number, face: number) => {
      const start = bay.socket?.(u, face) ?? bay.start;
      return foil(start + (bay.end - start) * s);
    },
    chord = (t: number) => low + (high - low) * (low === 0 ? t * t : t);
  for (const face of [-1, 1])
    m.grid(
      paint,
      rows,
      count,
      (s, t) => point(station(s, chord(t), face), chord(t), face, move),
      (s, t) => {
        const q = station(s, chord(t), face);
        // At the shared nose the normal points forward. On a deflected
        // flap the rotated thickness direction still selects the exterior.
        return low === 0 && t === 0 ? [0, 0, 1] : [q.nx * face, q.ny * face, 0];
      },
    );
  if (high === 1) {
    // The section has a finite trailing thickness, including on far LOD.
    m.grid(
      paint,
      rows,
      1,
      (s, t) => point(station(s, 1, 2 * t - 1), 1, 2 * t - 1, move),
      () => [0, 0, -1],
    );
  }
  for (const s of [0, 1]) {
    // Adjacent sections may have different hinge depths or deflections.
    // Even a fixed end rib can become exposed when its neighbour moves.
    // The continuous leading strip alone has no such internal openings.
    if (low === 0 && (s === 0 ? bay.start > 0 : bay.end < 1)) continue;
    const q = station(s, 0, 1),
      // Use the same span samples as the skins. A single flat rib here
      // would span the cabin again or leave a hole on one side.
      at = (u: number, face: number) => point(station(s, u, face), u, face, move),
      sign = (2 * s - 1) * side,
      out: V = [q.ny * sign, -q.nx * sign, 0];
    for (let i = 0; i < count; i++) {
      const u = chord(i / count),
        v = chord((i + 1) / count);
      // Upper and lower skins coincide at u=0. Closing with one triangle
      // there avoids a repeated vertex and a zero-area triangle.
      m.face(paint, out, at(u, 1), at(v, 1), at(v, -1), u === 0 ? undefined : at(u, -1));
    }
  }
}

/** @param a - Worker-local aircraft assembly, mutated with semantic parts.
 * @param id - Parent address of the fixed surface.
 * @param type - Catalogue role of the fixed surface.
 * @param foil - Local station function shared with the equipment.
 * @param side - Orientation for the rib end caps.
 * @param paint - Main finish on the fixed structure.
 * @param bays - Non-overlapping span intervals covering [0,1].
 * @param edge - Optional distinct leading edge. Slats are fixed in the stowed pose.
 * Allocate real control surfaces in the parent cut-outs. The hinge gap is a
 * fitted material strip in the skin, not a coplanar decal. Fine, medium and
 * coarse budgets share the same cuts, axes, poses and finish boundaries. */
export function loft(
  a: Aircraft,
  id: string,
  type: string,
  foil: Foil,
  side: number,
  paint: Paint,
  bays: readonly Bay[],
  edge?: Paint,
) {
  const reduced = edge === undefined;
  // The leading edge occupies the first 12% of the chord. At larger scales
  // a polished leading edge is a distinct visible component even from afar.
  const lip = 0.12,
    lipFinish = edge ?? paint;
  const nose = (m: Pen, b: Bay, end = lip) => {
    strip(
      m,
      foil,
      side,
      b,
      b.finish ?? lipFinish,
      0,
      end,
      m.level === 0 ? (reduced ? 6 : 9) : m.level === 1 ? 4 : 2,
      reduced,
    );
  };
  a.add(
    id,
    type,
    point(foil(0), 0.3),
    [paint, ...bays.flatMap((b) => (b.finish ? [b.finish] : []))],
    (m) => {
      for (const b of bays) {
        if (reduced) nose(m, b);
        const end = b.move ? b.move.hinge - 0.007 : 1;
        strip(
          m,
          foil,
          side,
          b,
          b.finish ?? paint,
          lip,
          end,
          m.level === 0 ? (reduced ? 8 : 12) : m.level === 1 ? 5 : 2,
          reduced,
        );
      }
    },
  );
  if (edge !== undefined) {
    for (const [i, b] of bays.entries()) {
      const slat = a.p.slats && b.start > 0 && b.end < 1;
      const address = id + ".leading" + String(i),
        middle = foil((b.start + b.end) / 2),
        // A narrow inset gasket defines the visible seat of a stowed slat.
        end = slat ? lip - 0.004 : lip;
      a.add(
        address,
        slat ? "Slat" : "LeadingEdge",
        point(middle, lip / 2),
        [b.finish ?? edge],
        (m) => {
          nose(m, b, end);
        },
      );
      if (slat) {
        const seat = point(middle, end);
        a.add(address + ".seal", "ControlGap", seat, ["seam"], (m) => {
          strip(m, foil, side, b, "seam", end, lip, 1, reduced);
        });
        // The stowed rail is directed forwards and 30° below horizontal.
        a.joint(address, seat, [0, -0.5, Math.sqrt(0.75)], "slide");
      }
    }
  }
  for (const b of bays) {
    const c = b.move;
    if (!c) continue;
    const child = id + "." + c.name,
      first = point(foil(b.start), c.hinge),
      last = point(foil(b.end), c.hinge);
    a.add(child, c.type, first, [paint], (m) => {
      strip(
        m,
        foil,
        side,
        b,
        paint,
        c.hinge,
        1,
        m.level === 0 ? 5 : m.level === 1 ? 3 : 1,
        reduced,
        c,
      );
    });
    a.joint(child, first, axis(first, last));
    // Seven thousandths of a chord keeps the dark gasket visible at
    // mid-range without consuming an extra set of coplanar vertices.
    a.add(child + ".seal", "ControlGap", first, ["seam"], (m) => {
      strip(m, foil, side, b, "seam", c.hinge - 0.007, c.hinge, 1, reduced);
    });
  }
}

/** @param m - Destination for one detail level.
 * @param paint - Single finish for this component.
 * @param centre - Absolute centre of the rounded fairing.
 * @param radii - X, Y, Z semi-axes in metres.
 * @param taper - Bias to the nose. Positive values narrow the rear.
 * @param conform - Optional deformation for a moving track. Apply it to
 * the end fans as well as the barrel so their common rims stay watertight.
 * Use a latitude grid with two explicit polar fans. Keeping the grid a
 * half-step away from each pole prevents collapsed quads in small lenses. */
export function pod(
  m: Pen,
  paint: Paint,
  centre: V,
  radii: V,
  taper = 0,
  conform: (v: V) => V = (v) => v,
) {
  const n = m.level === 0 ? 12 : m.level === 1 ? 8 : 6,
    rows = n / 2,
    inset = 0.5 / (rows + 1);
  const sample = (s: number, t: number): V => {
    const phi = Math.PI * (inset + s * (1 - 2 * inset) - 0.5),
      r = Math.cos(phi) * (1 + taper * Math.sin(phi)),
      theta = 2 * Math.PI * t;
    return conform([
      centre[0] + radii[0] * r * Math.cos(theta),
      centre[1] + radii[1] * r * Math.sin(theta),
      centre[2] + radii[2] * Math.sin(phi),
    ]);
  };
  m.grid(paint, rows, n, sample, (_s, t) => [
    Math.cos(2 * Math.PI * t),
    Math.sin(2 * Math.PI * t),
    0,
  ]);
  for (const s of [0, 1]) {
    const sign = 2 * s - 1,
      pole = conform([centre[0], centre[1], centre[2] + sign * radii[2]]);
    for (let i = 0; i < n; i++)
      m.face(paint, [0, 0, sign], pole, sample(s, i / n), sample(s, (i + 1) / n));
  }
}
