import type { Aircraft, V } from "../mesh";
import { axis, loft, point, type Bay, type Foil } from "./loft";
import { rad, wingPoint } from "./profile";

/** @param a - Aircraft receiving the surface.
 * @param root - Absolute leading-edge datum.
 * @param dx - Lateral travel of the centreline to the end rib in metres.
 * @param dy - Vertical travel in metres.
 * @param run - Longitudinal setback at the tip, positive aft.
 * @param chord - Root chord in metres.
 * @param taper - Tip-to-root ratio.
 * @param slope - Chord incidence as an aft drop per projected metre.
 * @param normal - Section orientation in the transverse plane.
 * @param dorsal - Root fillet of a vertical fin.
 * @returns A tail or canard sampler. These are symmetrical sections, so
 * signed elevator and rudder deflections do not also change cambers. */
function plane(
  a: Aircraft,
  root: V,
  dx: number,
  dy: number,
  run: number,
  chord: number,
  taper: number,
  slope: number,
  normal: V,
  dorsal = false,
): Foil {
  return (s) => {
    // Fair the fin into the afterbody with a quadratic extension on its
    // lowest third. Moving the nose and extending the chord equally
    // preserves the rudder's trailing line and the tip attachment datum.
    const fillet = dorsal ? 0.22 * chord * Math.max(0, 1 - 3 * s) ** 2 : 0,
      width = chord * (1 - s * (1 - taper)) + fillet,
      thickness = (width * a.p.tailThickness) / 100;
    return {
      x: root[0] + s * dx,
      y: root[1] + s * dy,
      z: root[2] - s * run + fillet,
      chord: width,
      thickness,
      camber: 0,
      slope,
      nx: normal[0],
      ny: normal[1],
    };
  };
}

/** @param a - Assembly receiving the fin, stripe and rudder.
 * @param id - Fin component under a fuselage or one tailplane.
 * @param root - Centre of the root leading edge, metres.
 * @param side - −1/+1 on twin fins or zero for the centre fin.
 * @returns The same sampler for mounting a raised stabiliser on the fin.
 * The upright section's outward thickness axis is +X, hence side −1
 * in the end-cap convention regardless of its position on the craft. */
function fin(a: Aircraft, id: string, root: V, side: number): Foil {
  const p = a.p,
    height = (p.height * p.finHeight) / 100,
    cant = side * p.finCant * rad;
  const shape = plane(
    a,
    root,
    height * Math.sin(cant),
    height * Math.cos(cant),
    height * Math.tan(rad * p.finSweep),
    (p.length * p.finChord) / 100,
    p.finTaper / 100,
    0,
    [Math.cos(cant), -Math.sin(cant), 0],
    true,
  );
  // Leave the root fairing and top cap fixed. The stripe belongs to
  // the material of the fin and therefore survives all three levels.
  const bays: Bay[] = [
    { start: 0, end: 0.12 },
    {
      start: 0.12,
      end: 0.89,
      move: { name: "rudder", type: "Rudder", angle: p.rudder, hinge: 1 - p.rudderChord / 100 },
    },
    { start: 0.89, end: 0.94, ...(p.tailBand ? { finish: "stripe" as const } : {}) },
    { start: 0.94, end: 1 },
  ];
  loft(a, id, "TailFin", shape, -1, "tail", bays);
  return shape;
}

/** @param a - Aircraft receiving one auxiliary tail support.
 * @param id - Stable local address.
 * @param start - Point inside the lower wing.
 * @param end - Shared stabiliser and fin contact.
 * A tapered circular loft follows the three-dimensional line joining
 * the two attachment datums. Derive perpendicular unit vectors once,
 * switching the reference axis at steep inclinations to avoid dividing
 * by a near-zero horizontal projection. Both end rings are buried. */
function boom(a: Aircraft, id: string, start: V, end: V) {
  const w = axis(start, end);
  const u: V =
      Math.abs(w[1]) < 0.9 ? axis([0, 0, 0], [w[2], 0, -w[0]]) : axis([0, 0, 0], [0, w[2], -w[1]]),
    v: V = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]],
    r = (a.d.r * a.p.outriggerRadius) / 100;
  const ring = (t: number): V => {
    const x = Math.cos(2 * Math.PI * t),
      y = Math.sin(2 * Math.PI * t);
    return [x * u[0] + y * v[0], x * u[1] + y * v[1], x * u[2] + y * v[2]];
  };
  a.add(id, "TailBoom", start, ["skin"], (m) => {
    const n = m.level === 0 ? 20 : m.level === 1 ? 12 : 7;
    const at = (s: number, t: number): V => {
      // A gentle barrel near the wing narrows towards the fin, easing
      // the load-bearing end without a cone's sharp shoulder.
      const radius = r * (1 - 0.6 * s * s),
        offset = ring(t);
      return [
        start[0] + s * (end[0] - start[0]) + radius * offset[0],
        start[1] + s * (end[1] - start[1]) + radius * offset[1],
        start[2] + s * (end[2] - start[2]) + radius * offset[2],
      ];
    };
    m.grid("skin", m.level === 0 ? 6 : 3, n, at, (_s, t) => ring(t));
    // Seal the booms even if a large diameter exposes part of an end ring.
    for (let i = 0; i < n; i++) {
      m.face("skin", w, end, at(1, i / n), at(1, (i + 1) / n));
      m.face("skin", [-w[0], -w[1], -w[2]], start, at(0, i / n), at(0, (i + 1) / n));
    }
  });
}

/** @param a - Assembly owning the forward pair.
 * @param side - Aircraft side (−1 left, +1 right).
 * A full-flying foreplane turns around the quarter-chord line. Move its
 * leading edge up by the same amount that incidence lowers this pivot,
 * keeping the revolute attachment in the body even at full travel. */
function foreplane(a: Aircraft, side: number) {
  const { p, d } = a,
    chord = (p.length * p.canardChord) / 100,
    span = (p.span * p.canardSpan) / 200,
    section = d.section((p.canardStation + 0.25 * p.canardChord) / 100),
    y = section.y + (section.ry * p.canardHeight) / 100,
    slope = Math.tan(rad * p.canardAngle),
    id = side < 0 ? "leftcanard" : "rightcanard";
  // A 40% tip chord keeps the nose control light. Maintain incidence around
  // the entire quarter-chord spar, including the tapered tip.
  const planeShape = plane(
    a,
    [0, y + (slope * chord) / 4, d.z(p.canardStation / 100)],
    side * span,
    (-slope * chord * 0.6) / 4,
    span * Math.tan(p.canardSweep * rad),
    chord,
    0.4,
    slope,
    [0, 1, 0],
  );
  loft(a, id, "Canard", planeShape, side, "wing", [{ start: 0, end: 1 }]);
  const pivot = point(planeShape(0), 0.25);
  a.joint(id, pivot, axis(pivot, point(planeShape(1), 0.25)));
}

/** @param a - Worker-local aircraft. Build forward and aft lifting surfaces
 * independently. A V tail mixes equal elevator and opposite rudder signals.
 * Twin fins attach to their local tailplane sections, while a T or high
 * tail instead takes its root from an existing centre fin. */
export function tail(a: Aircraft) {
  const { d, p } = a,
    type = p.tailType,
    vee = type === "vee",
    twins = type === "twin" || type === "twinBoom",
    raised = type === "tee" || type === "high";
  if (p.canards) for (const side of [-1, 1]) foreplane(a, side);
  if (type === "none") return;
  let spine: Foil | undefined;
  if (!twins && !vee) {
    const attach = d.section(p.finStation / 100);
    // Bury the lower half-radius of the fin root in the local afterbody.
    spine = fin(a, "fin", [0, attach.y + 0.5 * attach.ry, d.z(p.finStation / 100)], 0);
  }
  if (type === "fin") return;
  const chord = (p.length * p.tailChord) / 100,
    halfSpan = (p.span * p.tailSpan) / 200,
    angle = rad * (vee ? p.veeAngle : p.tailDihedral),
    q = d.section(p.tailStation / 100);
  let y = q.y + (q.ry * p.tailHeight) / 100,
    z = d.z(p.tailStation / 100);
  if (raised && spine) {
    // Locate a high tail just above the middle of the fin and a T tail
    // within its rigid cap. Bound the authored station by the overlap of
    // the two root chords, leaving a quarter of each on the same spar.
    const seat = spine(type === "tee" ? 0.97 : 0.6);
    y = seat.y;
    z = Math.max(seat.z - 0.75 * seat.chord, Math.min(seat.z + 0.75 * chord, z));
  }
  for (const side of [-1, 1]) {
    const id = (side < 0 ? "left" : "right") + "tail",
      // Tail span describes projected width on horizontal tails and
      // developed length on a V tail to avoid unbounded tangent growth.
      dx = side * halfSpan * (vee ? Math.cos(angle) : 1),
      dy = vee ? halfSpan * Math.sin(angle) : Math.max(halfSpan * Math.tan(angle), -y * 0.72),
      normal: V = vee ? [-side * Math.sin(angle), Math.cos(angle), 0] : [0, 1, 0],
      shape = plane(
        a,
        [0, y, z],
        dx,
        dy,
        halfSpan * Math.tan(rad * p.tailSweep),
        chord,
        p.tailTaper / 100,
        0,
        normal,
      );
    const parent = raised ? "fin." + id : id;
    loft(a, parent, "Tailplane", shape, side, "wing", [
      { start: 0, end: 0.12 },
      {
        start: 0.12,
        end: 0.95,
        move: {
          name: vee ? "ruddervator" : "elevator",
          type: vee ? "Ruddervator" : "Elevator",
          hinge: 1 - p.elevatorChord / 100,
          angle: p.elevator + (vee ? side * p.rudder : 0),
        },
      },
      { start: 0.95, end: 1 },
    ]);
    if (twins) {
      const separation = p.finSpacing / 100,
        mount = point(shape(separation), 0.4);
      // Put the fin spar 40% back from its leading edge, exactly above the
      // tailplane spar. The optional boom uses this same meeting point.
      fin(a, parent + ".fin", [mount[0], mount[1], mount[2] + p.length * p.finChord * 0.004], side);
      if (type === "twinBoom") {
        // Overlapping wings and tails can put both sockets at exactly
        // the same point. The boom would have no direction. If the
        // stations are within 2% of a chord, use the forward wing spar
        // at 20% instead of the normal 37% seat. This guarantees at
        // least 15% chord separation in Z without moving the tail.
        const station = (Math.abs(mount[0]) * 2) / p.span,
          seat = wingPoint(p, d.cy, station, 0.37),
          gap = Math.hypot(seat[1] - mount[1], seat[2] - mount[2]),
          start = gap < d.wing(station).chord * 0.02 ? wingPoint(p, d.cy, station, 0.2) : seat;
        boom(a, parent + ".boom", [side * start[0], start[1], start[2]], mount);
      }
    }
  }
}
