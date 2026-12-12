import { section } from "./fuselage/profile";
import { wing } from "./foils/profile";
import { clearance } from "./power/layout";
import type { AircraftParameters } from "./parameters";

/** @param p - Admitted stock dimensions and deployment state.
 * @returns Common construction datums. All arms and engine projections
 * are evaluated before a leg is sized. Raising the wheel set retracts the
 * assembly around this datum without moving the rest of the aircraft.
 * This also preserves registration between inspector views at each LOD. */
export function layout(p: AircraftParameters) {
  const h = p.height / 2,
    r = p.width / 2;
  const floats = p.gear === "floats" || p.gear === "amphibious";
  const wheels = p.gear === "wheels" || p.gear === "fixed" || p.gear === "amphibious";
  const extension = p.gear === "fixed" ? 1 : p.extension / 100;
  // Separate neighbouring axles by 2.26 radii. Limit the whole truck to
  // 24% of body length even on a short, deep craft with four requested axles.
  const radius = Math.min(
    (p.wheelSize * h) / 100,
    (0.24 * p.length) / (p.bogie * 2.26),
    p.width * 0.37,
  );
  const beam = Math.min((p.width * p.floatBeam) / 100, 0.18 * p.length);
  const floatBottom = p.gear === "amphibious" ? radius * 1.45 : 0;
  const floatX = Math.max(beam * 0.7, (p.width * p.floatTrack) / 200);
  // The static envelope includes a 4% height margin below drive disks. The
  // crown rail of a float needs an additional brace gap under the keel.
  let cy = Math.max(
    h * (1 + (2 * p.ride) / 100),
    clearance(p) + 0.04 * p.height,
    h + (wheels ? 2.4 * radius : 0),
    h + (floats ? floatBottom + beam * 0.88 : 0),
    p.gondola ? h * 1.42 : 0,
  );
  // Scan the two monotone end curves for drooped noses and low tail seats.
  // Their radius and centre can have opposing slopes. Sampling only the
  // endpoints would miss the lowest point of an intermediate section.
  for (let i = 0; i <= 64; i++) {
    const q = section(p, 0, i / 64);
    cy = Math.max(cy, q.ry - q.y + 0.04 * p.height);
  }
  return {
    cy,
    h,
    r,
    nose: p.length / 2,
    tail: -p.length / 2,
    radius,
    extension,
    wheels,
    floats,
    beam,
    floatBottom,
    floatX,
    z: (t: number) => p.length * (0.5 - t),
    section: (t: number) => section(p, cy, t),
    wing: (s: number) => wing(p, cy, s),
  };
}
