import { wing, wingPoint } from "../foils/profile";
import { section } from "../fuselage/profile";
import type { V } from "../mesh";
import type { AircraftParameters } from "../parameters";
import { offset, rad, turn } from "./shaft";

/** Engine locations are computed once per inventory, regardless of LOD. */
export interface Station {
  /** Stable side and occurrence within side. */ readonly id: string;
  /** Absolute shaft centre in metres. */ readonly centre: V;
  /** Load path to body or wing in metres. */ readonly foot: V;
  /** Uniform reduction to fit an available bank. */ readonly scale: number;
  /** Pusher propellers face aft. Jet inlets always face forward. */ readonly sense: number;
  /** An embedded unit needs no freestanding pylon. */ readonly embedded: boolean;
}

/** @param p - Selected propulsion. @returns Whether a propeller is fitted. */
export const driven = (p: AircraftParameters) =>
  p.propulsion === "electric" || p.propulsion === "turboprop" || p.propulsion === "piston";

/** @param p - Aircraft assignment. @param cy - Body datum in metres.
 * @returns All forward drives, regardless of how many lift units share the craft.
 * An odd array has one independent centreline station. Side-mounted banks
 * stack outwards rather than duplicating the exact same transform. */
export function engines(p: AircraftParameters, cy: number): Station[] {
  const list: Station[] = [];
  if (p.propulsion === "none") return list;
  const mount = p.engineMount,
    nose = mount === "nose",
    aft = mount === "pusher",
    count = nose || aft ? 1 : p.engineCount,
    pairs = Math.floor(count / 2),
    length = p.engineLength,
    d = p.engineDiameter,
    gap = (d * p.pylonGap) / 100,
    onWing = mount === "underwing" || mount === "overwing" || mount === "wing",
    t = onWing ? 0.76 : p.enginePosition / 100,
    q = section(p, cy, t),
    z = p.length * (0.5 - t),
    // Keep body-mounted pairs clear of a large propeller as well as its
    // cowl. A shroud needs another tenth of the disk radius.
    radius = Math.max(d / 2, driven(p) ? p.propDiameter * (p.propDuct ? 0.58 : 0.52) : 0);
  if (count % 2) {
    const front = nose || (onWing && driven(p));
    if (front || aft) {
      const sign = front ? 1 : -1,
        end = section(p, cy, front ? 0 : 1),
        foot: V = [0, end.y, (sign * p.length) / 2];
      // Bury the inner 44% of the nacelle in the rounded end of the body.
      // Even a sharp tail then has a material overlap at the shaft.
      list.push({
        id: "centre",
        centre: offset(foot, [0, 0, sign], 0.06 * length),
        foot,
        scale: 1,
        sense: aft && driven(p) ? -1 : 1,
        embedded: true,
      });
    } else {
      const foot: V = [0, q.y + q.ry, z];
      list.push({
        id: "centre",
        centre: offset(foot, [0, 1, 0], radius + gap),
        foot,
        scale: 1,
        sense: 1,
        embedded: false,
      });
    }
  }
  for (let i = 0; i < pairs; i++)
    for (const side of [-1, 1]) {
      const id = (side > 0 ? "right" : "left") + String(i);
      if (onWing && p.wingLayout !== "none") {
        // Pack inflated swept disks into the exposed half-span. For n units
        // of radius R we need 2nR of free width. Reserve the outer units
        // before placing the first and clip the pitch to the available run.
        // A short wing hidden by the fuselage uses an outboard bridge with at
        // least one quarter diameter of room per engine, instead of a radius
        // tending to zero as the exposed span vanishes.
        const half = p.span / 2,
          inner = p.width / 2,
          outer = Math.max(half, inner + pairs * radius * 0.5),
          reserve = 1.08 * radius,
          scale = Math.min(1, (outer - inner) / (2 * pairs * reserve)),
          r = reserve * scale,
          first = Math.min(
            outer - (2 * pairs - 1) * r,
            Math.max(inner + r, (half * p.engineStation) / 100),
          ),
          step = Math.max(
            2 * r,
            Math.min((half * p.engineSpacing) / 100, (outer - r - first) / Math.max(1, pairs - 1)),
          ),
          x = first + i * step,
          s = Math.min(1, x / half),
          w = wing(p, cy, s),
          sign = mount === "overwing" ? 1 : mount === "underwing" ? -1 : 0,
          base = wingPoint(p, cy, s, 0.23, sign),
          centre: V = [
            side * x,
            base[1] + scale * sign * (gap + d / 2),
            w.z + (length * scale * p.engineLead) / 100,
          ],
          // Embed the upper fifth of the pylon into the wing box. A very
          // forward inline engine receives a bridging fairing as well.
          foot: V = [side * w.x, base[1] - sign * 0.18 * w.thickness, base[2]];
        list.push({ id, centre, foot, scale, sense: 1, embedded: false });
      } else {
        // A wingless airship can still carry a lateral bank. The lower boom
        // mounts at four fifths of the local depth, high jets at one third.
        const y = mount === "gondola" ? -0.8 : mount === "dorsal" ? 0.94 : 0.33,
          foot: V = [side * q.rx * Math.sqrt(1 - y * y) * 0.82, q.y + y * q.ry, z],
          row = (2 * i + 1) * radius + i * d * 0.12 + gap,
          centre: V = [foot[0] + side * row, foot[1] + y * row, z];
        list.push({ id, centre, foot, scale: 1, sense: 1, embedded: false });
      }
    }
  return list;
}

/** An independent arm and motor, shared by radial, fore/aft and wing layouts. */
export interface Lift {
  /** Stable location. */ readonly id: string;
  /** Usable radius after spacing constraints, metres. */ readonly radius: number;
  /** Inboard structural attachment. */ readonly foot: V;
  /** Pod tilt pivot. */ readonly pivot: V;
  /** Rotor plane centre. */ readonly hub: V;
  /** Thrust axis, a unit vector. */ readonly axis: V;
  /** Alternate handedness for reaction torque cancellation. */ readonly spin: number;
}

/** @param p - Aircraft assignment. @param cy - Body datum in metres.
 * @returns Lift arms in attachment order. The tilt angle rotates the whole
 * bearing, motor and blade assembly about the same transverse hinge.
 * A wingless multirotor can instead place all centres on an ellipse or
 * in two parallel lines with the odd pod on the forward centreline. */
export function pods(p: AircraftParameters, cy: number): Lift[] {
  const list: Lift[] = [];
  if (p.family !== "multirotor" && p.family !== "tiltrotor") return list;
  const n = p.liftCount,
    a = p.liftTilt * rad,
    axis: V = [0, Math.cos(a), Math.sin(a)],
    reach = p.armReach,
    l = (reach * p.armAspect) / 100,
    mode = p.family === "tiltrotor" ? "wing" : p.liftLayout,
    pairs = Math.floor(n / 2),
    // Reserve swept envelopes in the arm plane. On an ellipse the minor
    // semiaxis times the circular chord bounds every adjacent separation
    // from below. Parallel rows also need fore/aft spacing, while a wing
    // array is bounded by the projected horizontal station interval.
    separation =
      mode === "radial"
        ? 2 * Math.min(reach, l) * Math.sin(Math.PI / n)
        : mode === "tandem"
          ? Math.min((n % 2 ? 1 : 2) * reach, pairs > 1 ? (2 * l) / (pairs - 1) : Infinity)
          : n === 2
            ? p.span
            : p.span / n,
    // The outer duct extends 15% beyond the disk radius. Reserve another
    // 3% for angular tessellation, blade width and neighbouring clearance.
    r = Math.min(p.liftDiameter / 2, separation / (p.liftDuct ? 2.36 : 2.06));
  for (let i = 0; i < n; i++) {
    const spin = i % 2 ? 1 : -1,
      pair = Math.floor(i / 2),
      side = i === n - 1 && n % 2 ? 0 : spin;
    let foot: V, pivot: V;
    if (mode === "wing") {
      // Outer pairs start at the tip. A centre unit occupies the free
      // longitudinal axis of an odd array, with a body attachment.
      const s = side ? (pairs - pair) / (pairs + (n % 2) * 0.5) : 0,
        w = wing(p, cy, s),
        base = wingPoint(p, cy, s, 0.24),
        dz = ((pair % 2 ? 1 : -1) * r * p.liftStagger) / 100;
      foot = p.wingLayout === "none" ? [0, cy, 0] : [side * w.x, base[1], base[2]];
      const top = w.y + 0.5 * w.thickness + 0.08 * r,
        // An inner unit whose swept circle enters the centrebody rises
        // far enough for the projected vertical extent of the tilted disk.
        y =
          w.x < p.width / 2 + 1.15 * r
            ? Math.max(top, cy + p.height / 2 + 1.17 * r * axis[2])
            : top;
      pivot = [side * w.x, y, w.z + 0.27 * r + dz];
    } else {
      // Half-step avoids a centreline propeller on a four-arm X frame.
      const angle = (turn * (i + 0.5)) / n;
      const x = mode === "radial" ? Math.sin(angle) : side,
        z =
          mode === "radial"
            ? Math.cos(angle)
            : side
              ? (2 * pair) / Math.max(1, pairs - 1) - (pairs > 1 ? 1 : 0)
              : 1;
      foot = [0, cy + p.height * 0.16, 0];
      pivot = [x * reach, cy + p.height * 0.46, z * l];
    }
    // The bearing sits slightly above the motor bell. A duct also needs
    // room behind the blades for three thin stator arms.
    const hub = offset(pivot, axis, (p.liftDuct ? 0.34 : 0.27) * r);
    list.push({ id: "pod" + String(i), radius: r, foot, pivot, hub, axis, spin });
  }
  return list;
}

/** @param p - Aircraft assignment. @param cy - Vertical datum.
 * @returns Local tail-boom attachment, rotor centre and lateral axis.
 * Lift a fenestron above the boom so its clear bore remains open. */
export function tailDrive(p: AircraftParameters, cy: number) {
  const t = p.tailPosition / 100,
    q = section(p, cy, t),
    r = p.tailDiameter / 2,
    ring = p.tailRotor === "fenestron",
    sign = p.tailSide === "left" ? -1 : 1,
    root: V = [0, q.y, p.length * (0.5 - t)],
    hub: V = [
      ring ? 0 : sign * (q.rx + 0.21 * r),
      q.y + Math.max((p.height * p.tailRotorHeight) / 100, ring ? q.ry + 1.02 * r : 0),
      root[2],
    ],
    axis: V = [ring ? 1 : sign, 0, 0];
  return { root, hub, axis, r, ring };
}

/** @param p - Aircraft assignment.
 * @returns Minimum body centre Y for the lower drive envelope in metres.
 * Evaluate at a high datum to release the wing's positive-Y floor clamp.
 * The combination of rise, pitch and section thickness is bounded by the
 * sum of span, length and height. Doubling that sum leaves free travel.
 * Subtraction recovers each station's exact height relative to the body. */
export function clearance(p: AircraftParameters) {
  const cy = 2 * (p.length + p.span + p.height);
  let limit = 0;
  for (const e of engines(p, cy)) {
    const r = Math.max(
      0.55 * p.engineDiameter,
      driven(p) ? p.propDiameter * (p.propDuct ? 0.58 : 0.52) : 0,
    );
    limit = Math.max(limit, cy - e.centre[1] + r * e.scale);
  }
  for (const pod of pods(p, cy)) {
    // Project the radius perpendicular to the axis onto world Y. A
    // tilted duct adds an axial half-depth. Include the motor underside.
    const r = pod.radius,
      radial = (p.liftDuct ? 1.17 : 1.04) * pod.axis[2],
      axial = (p.liftDuct ? 0.2 : 0.15) * pod.axis[1];
    limit = Math.max(
      limit,
      cy - pod.hub[1] + r * (radial + axial),
      cy - pod.pivot[1] + r * Math.max(0.25, p.liftMotor / 100),
    );
  }
  if (p.family === "rotorcraft") {
    const worst = Math.sin((Math.abs(p.rotorTilt) + Math.abs(p.rotorCone)) * rad);
    limit = Math.max(
      limit,
      p.rotorDiameter * (worst + 0.08) * 0.5 - p.height * (0.5 + p.rotorMast / 100),
    );
    if (p.tailRotor !== "none") {
      const tail = tailDrive(p, cy);
      limit = Math.max(limit, cy - tail.hub[1] + tail.r * (tail.ring ? 1.17 : 1.04));
    }
  }
  return limit;
}
