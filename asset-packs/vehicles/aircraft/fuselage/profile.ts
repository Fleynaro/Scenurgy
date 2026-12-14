import type { AircraftParameters } from "../parameters";

/** @param p - Resolved design, dimensionless controls in percent.
 * @returns Stations delimiting the constant-section barrel and crew aperture.
 * Reserve at least one third of the cylindrical run when the cockpit extends
 * into it. The one-percent land at the very nose keeps the glazing clear
 * of the circular closure even for a cockpit nominally at station zero. */
export function stations(p: AircraftParameters) {
  const nose = p.noseLength / 100,
    tail = 1 - p.tailLength / 100;
  const limit = tail - (tail - nose) / 3;
  const end = Math.min(limit, Math.max(0.03, (p.cockpitStart + p.cockpitLength) / 100));
  const start = Math.min(end - 0.015, Math.max(0.01, p.cockpitStart / 100));
  return { nose, tail, start, end, barrel: p.cockpit === "none" ? nose : Math.max(nose, end) };
}

/** @param p - Resolved aircraft dimensions and loft controls.
 * @param cy - Neutral axis above ground in metres.
 * @param t - Station from zero (nose) to one (tail), clamped for attachments.
 * @returns Transverse and vertical radii in metres plus centre height.
 * The common law is the ONLY longitudinal envelope used by mounted parts.
 * All exponents are artistic tension controls. A finite 1.2% end disc
 * avoids collapsed pole triangles on pointed profiles and tiny drones. */
export function section(p: AircraftParameters, cy: number, t: number) {
  const nose = p.noseLength / 100,
    tail = p.tailLength / 100;
  const u = Math.max(0, Math.min(1, (nose - t) / nose));
  const v = Math.max(0, Math.min(1, (t - 1 + tail) / tail));
  const h = p.height * 0.5,
    r = p.width * 0.5;
  if (u > 0) {
    // An ellipse has r=sqrt(1-u²). Varying the power from .28 to .86
    // changes tip fullness without a shoulder discontinuity at u=0. The
    // pod holds its width longer. A spindle sharpens more progressively.
    const power =
      (0.86 - 0.0058 * p.noseBluntness) *
      (p.bodyShape === "pod"
        ? 0.68
        : p.bodyShape === "spindle"
          ? 1.28
          : p.bodyShape === "blimp"
            ? 0.84
            : 1);
    const seat = Math.max(0.012, p.noseFlat / 100);
    const f = seat + (1 - seat) * (1 - u * u) ** power;
    return { rx: r * f, ry: h * f, y: cy - h * p.noseDrop * 0.01 * u * u };
  }
  // Both shoulders join the parallel barrel tangentially. A boom uses a
  // cubic with zero end slopes over the forward 43% of the afterbody,
  // leaving the longer straight run to carry the tail rotor or surfaces.
  const flat = Math.max(0.012, p.tailFlat / 100),
    root = p.boomRadius / 100;
  const bend = Math.min(1, v / 0.43),
    smooth = bend * bend * (3 - 2 * bend);
  const f =
    p.bodyShape === "boom"
      ? 1 - (1 - root) * smooth + (flat - root) * Math.max(0, (v - 0.43) / 0.57)
      : flat +
        (1 - flat) *
          (1 - v * v) **
            (p.bodyShape === "blimp"
              ? 0.54
              : p.bodyShape === "pod"
                ? 0.7
                : p.bodyShape === "spindle"
                  ? 1.65
                  : 1.22);
  // Horizontal pinch vanishes at both ends, preserving spinner alignment.
  // The midbody can lose up to a quarter of its breadth. Monotone easing
  // of the centreline lifts the tail without a kink at the last door.
  const lift = p.bodyShape === "boom" ? 0.74 * smooth + 0.26 * v * v : v * v * (2 - v);
  return {
    rx: r * f * (1 - p.tailPinch * 0.01 * v * (1 - v)),
    ry: h * f,
    y: cy + h * p.tailLift * 0.01 * lift,
  };
}
