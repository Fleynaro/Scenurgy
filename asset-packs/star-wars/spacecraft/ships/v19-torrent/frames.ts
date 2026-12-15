import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import type { Vec3 } from "@scenurgy/contracts";
import { astromechAnchor, astromechBay } from "../../shared/astromech-well";
import {
  across,
  add,
  front,
  mul,
  radians,
  sub,
  type Metal,
  type Piece,
  type Put,
} from "../../shared/sheet-metal";
import type { Role, Finish } from "./identity";
import type { TorrentControls as P } from "./parameters";

export type Owner = Piece<P, Role, Finish>;
export type Register = Put<P, Role, Finish>;
export type Shop = Metal<P, Finish>;
export const sides = [-1, 1] as const;
export const name = (sign: number) => (sign < 0 ? "port" : "starboard");
export const deck = -1.21;
export const sill = 0.326;
export const floor = -0.499;
const lift = [0, 0.78] as const,
  tuck = [0, 0.7] as const,
  extend = [0.78, 1] as const;
/** @param quality - Graphics-only near request. @returns Surface sampling,
 * never a revised mounting frame. */
export function finishDetail(quality: GalleryGeometryQuality = "standard") {
  const fine = quality === "high" || quality === "ultra";
  return {
    fine,
    ultra: quality === "ultra",
    radial: quality === "eco" ? 16 : quality === "standard" ? 24 : quality === "high" ? 32 : 44,
    arch: quality === "eco" ? 8 : quality === "standard" ? 14 : quality === "high" ? 20 : 28,
  };
}
export type Detail = ReturnType<typeof finishDetail>;
/** @param pivot - Centre of the moving frame. @param angle - X rotation in radians.
 * @returns A local-to-world offset for this drawing, never a renderer node. */
export function pitch(pivot: Vec3, angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const turn = ([x, y, z]: Vec3): Vec3 => [x, y * c - z * s, y * s + z * c];
  return {
    turn,
    at: (point: Vec3) => add(pivot, turn(point)),
    move: (point: Vec3) => add(pivot, turn(sub(point, pivot))),
  };
}
/** @param p - Admitted centimetres, degrees and percentages.
 * @returns The fixed keel and staged hinges. The wing barrel rotates round
 * the engine axis, not the engine. The centre leaf sweeps aft into free
 * space; the legs start only after both lateral leaves have come to rest. */
export function frames(p: P) {
  const park = p.park / 100;
  const phase = ([a, b]: readonly [number, number]) =>
    Math.min(1, Math.max(0, (park - a) / (b - a)));
  const hub = p.hub / 100,
    radius = p.radius / 100;
  const roll = radians(-p.dihedral + (p.parkedAngle + p.dihedral) * phase(lift));
  const blade = (side: number) => {
    const pivot: Vec3 = [side * hub, 0, 0];
    const u: Vec3 = [side * Math.cos(roll), Math.sin(roll), 0],
      n: Vec3 = [-side * Math.sin(roll), Math.cos(roll), 0];
    const at = (r: number, d: number, z: number): Vec3 =>
      add(pivot, add(mul(u, r), add(mul(n, d), mul(front, z))));
    return { id: name(side) + ".foil", pivot, u, n, at, roll: side * roll };
  };
  const pivot: Vec3 = [0, -0.74, -1.63],
    travel = radians(90 + p.tailAngle),
    turn = travel * phase(tuck);
  const tail = { pivot, travel, angle: turn, ...pitch(pivot, turn) };
  const seat: Vec3 = [0, -0.114 + p.seatLift / 100, -0.012 + p.seatSlide / 100],
    eye = add(seat, [0, 0.737, 0.074]);
  const hinge: Vec3 = [0, 0.248, -1.466];
  const canopy = { hinge, ...pitch(hinge, -radians(p.canopy)) };
  const lip: Vec3 = [p.portWell ? -1.22 : 1.22, 0.637, -0.846];
  const well = {
    lip,
    base: astromechAnchor(lip, 1),
    x: Math.abs(lip[0]),
    sign: p.portWell ? -1 : 1,
    left: 1.22 - astromechBay.halfWidth,
    right: 1.22 + astromechBay.halfWidth,
    back: lip[2] - astromechBay.halfLength,
    nose: lip[2] + astromechBay.halfLength,
  };
  const legs = ([0, ...sides] as const).map((side) => {
    const top: Vec3 = side === 0 ? [0, -0.692, 1.31] : [side * 1.779, -0.399, -0.783];
    const reach = top[1] - deck - 0.048;
    const angle = (phase(extend) - 1) * Math.PI * 0.5;
    const transform = pitch(top, angle);
    // Put the pivot at the heel: the toe may be raised while unfolding
    // but cannot cut below the final sole plane as it swings down.
    return {
      id: (side === 0 ? "bow" : name(side)) + ".leg",
      top,
      reach,
      angle,
      ...transform,
      heel: transform.at([0, -reach, 0]),
      shoe: transform.at([0, -reach, 0.122]),
    };
  });
  return { park, hub, radius, blade, tail, seat, eye, canopy, well, legs };
}
export type Frames = ReturnType<typeof frames>;
/** @param p - Recipe whose base transforms were already sampled.
 * @returns Bidirectional presentation joints, with no transform on fixed
 * nacelles or on the resident. Every painted child inherits the same arc. */
export function joints(p: P): GalleryJoint[] {
  const f = frames(p);
  return [
    {
      id: "park",
      label: "Wings, stabilizer & landing gear",
      initial: f.park,
      durationTicks: 159,
      endpointLabels: ["Flight", "Parked"],
      motions: [
        ...sides.map((side) => {
          const b = f.blade(side);
          return {
            root: b.id,
            kind: "hinge" as const,
            pivot: b.pivot,
            axis: front,
            radians: side * radians(p.dihedral + p.parkedAngle),
            phase: lift,
          };
        }),
        {
          root: "tail",
          kind: "hinge",
          axis: across,
          pivot: f.tail.pivot,
          radians: f.tail.travel,
          phase: tuck,
        },
        ...f.legs.map((l) => ({
          root: l.id,
          kind: "hinge" as const,
          axis: across,
          pivot: l.top,
          radians: Math.PI * 0.5,
          phase: extend,
        })),
      ],
    },
    {
      id: "canopy",
      label: "Pilot canopy",
      initial: p.canopy / 82,
      durationTicks: 56,
      endpointLabels: ["Closed", "Boarding"],
      motions: [
        {
          root: "canopy",
          kind: "hinge",
          axis: across,
          pivot: f.canopy.hinge,
          radians: -radians(82),
        },
      ],
    },
  ];
}
