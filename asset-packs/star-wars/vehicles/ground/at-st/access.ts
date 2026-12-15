import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import type { MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";
import { cabinFloor, roofPivot, roundHatch, mul, travel, type CabinSettings } from "./layout";
import { cabinPoint } from "./roof";
import { doorPart } from "./survey";

export const roofControl = { id: "roof-hatch" };
export function installedHatch(p: CabinSettings): MechanismManifest {
  return {
    schemaVersion: 1,
    controls: [
      {
        ...roofControl,
        label: "Roof hatch",
        initial: p.hatch,
        durationTicks: 78,
        endpointLabels: ["Closed", "Open"],
        outputs: [
          {
            part: doorPart,
            kind: "hinge",
            axis: [1, 0, 0],
            pivot: mul(roofPivot, p.scale),
            radians: travel,
          },
        ],
      },
    ],
  };
}
type Side = "left" | "right";
type Point = { feet: Vec3; eye: Vec3; face: Vec3 };
export function atStSeat(p: CabinSettings, side: Side) {
  const x = p.seatPitch * (side === "left" ? -0.5 : 0.5);
  const y = cabinFloor + p.cushionLift;
  return {
    part: "at-st.cabin.station." + side + ".seat",
    joint: 11,
    contact: mul(cabinPoint([x, y, 0.11]), p.scale),
    eyes: mul(cabinPoint([x, y + 0.89, 0.17]), p.scale),
    feet: mul(cabinPoint([x, cabinFloor, 0.861]), p.scale),
    forward: [0, 0, 1] as Vec3,
  };
}
const blend = (a: Vec3, b: Vec3, k: number): Vec3 => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** Head-local path with a tucked ladder posture. The standing-height
 * capsule cannot simply be translated all the way through a narrow hatch:
 * the climber turns at the bottom and sits only after clearing the jamb.
 * Values throughout are metres, and the same stations work in reverse. */
export function boardingPose(p: CabinSettings, side: Side, phase: number): Point {
  if (!(phase >= 0 && phase <= 1)) throw RangeError("Invalid boarding progress");
  const seat = atStSeat(p, side),
    sign = side === "left" ? -1 : 1;
  const floor = cabinPoint([0, cabinFloor, 0])[1];
  const at = (feet: Vec3, eye: Vec3, face: Vec3): Point => ({
    feet: mul(feet, p.scale),
    eye: mul(eye, p.scale),
    face,
  });

  const [cx, roofY, boreZ] = roundHatch.center;
  const beside = cx + sign * 0.757;
  const mouthY = roofY + 0.05;
  const toeTurn = Math.min(0.79, boreZ + 0.18);
  const stations: [number, Point][] = [
    [0, at([beside, mouthY, boreZ], [beside, mouthY + 1.53, boreZ], [-0.56 * sign, -0.8, 0])],
    [0.14, at([cx, mouthY, boreZ], [cx, mouthY + 1.06, boreZ], [0, -0.88, -0.48])],
    [0.58, at([cx, floor, boreZ], [cx, floor + 1.39, boreZ], [0, -0.53, -0.85])],
    [0.68, at([cx, floor, boreZ], [cx, floor + 1.45, boreZ], [sign, 0, 0])],
    [0.82, at([cx, floor, toeTurn], [cx, floor + 1.4, toeTurn], [0, -0.22, 1])],
    [
      0.92,
      at([cx + 0.235 * sign, floor, 0.83], [cx + 0.215 * sign, floor + 1.27, 0.75], [0, -0.12, 1]),
    ],
    [1, { feet: seat.feet, eye: seat.eyes, face: seat.forward }],
  ];
  const start = stations[0];
  if (!start) throw Error("Missing roof station");
  let [t0, a] = start;
  for (const [t, b] of stations.slice(1)) {
    if (phase <= t) {
      const v = (phase - t0) / (t - t0),
        k = v * v * (3 - 2 * v);
      const dir = blend(a.face, b.face, k);
      return {
        feet: blend(a.feet, b.feet, k),
        eye: blend(a.eye, b.eye, k),
        face: mul(dir, 1 / Math.hypot(...dir)),
      };
    }
    t0 = t;
    a = b;
  }
  return a;
}

/** Host-side access reducer: the same moving panel controls both visible
 * travel and passage occupancy. It refuses to start in a walking projection,
 * with a partly open lid, or to close a lid through a climber. */
export function createAtStAccess(p: CabinSettings, side: Side) {
  if (p.view === 0) throw Error("Park before boarding");
  const state = createMechanismState(installedHatch(p));
  let phase = 0;
  return {
    read(tick: number) {
      return {
        phase,
        actor: boardingPose(p, side, phase),
        lid: state.read(roofControl, tick),
        outputs: state.poses(tick),
      };
    },
    hatch(target: number, tick: number) {
      if (phase > 0 && phase < 1 && target < 1) throw Error("Roof passage occupied");
      state.setTarget(roofControl, target, tick);
    },
    /** A caller may seek or step to any point along an admitted path,
     * including climbing back up; the roof must already be fully open. */
    move(next: number, tick: number) {
      const lid = state.read(roofControl, tick);
      if (lid.moving || lid.current !== 1) throw Error("Open roof hatch completely first");
      const out = boardingPose(p, side, next);
      phase = next;
      return out;
    },
  };
}

/** In bind metres; apply the pose of the head to these points and to the
 * rigid liner's contact triangles together. "clear" excludes the rungs, rim
 * and open hinge rather than quoting the nominal sheet cutout. */
export function atStPassage(p: CabinSettings) {
  const floor = cabinPoint([0, cabinFloor, 0])[1];
  const [x, y, z] = roundHatch.center;
  return {
    joint: 11,
    control: roofControl,
    owner: doorPart,
    axis: [0, 1, 0] as Vec3,
    threshold: mul([x, y, z], p.scale),
    landing: mul([x, floor, z], p.scale),
    clear: {
      width: 0.38 * p.scale,
      depth: 0.28 * p.scale,
      diameter: 2 * roundHatch.linerRadius * p.scale,
    },
  };
}
export { doorPart };
