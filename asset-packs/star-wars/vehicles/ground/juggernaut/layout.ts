import type { MotionVec } from "@scenurgy/asset-sdk";
import type { SeatPort } from "@scenurgy/vehicles-pack/motion";
import type { Controls } from "./index";

export const deck = 12.8,
  sill = 5.92,
  door = "side-platform",
  leaf = "a6.port.leaf",
  wheel = "a6.cab.column";
export const tyreRadius = 4.0885;
export const axleZ = [18.6975, 10.3435, 1.9245, -6.5235, -14.9065];
export const station = (index: number, sign: number) =>
  "a6.axle" + String(index) + (sign > 0 ? ".left" : ".right");
export const rotating = (index: number, sign: number) => station(index, sign) + ".wheel";
/** All placement and gameplay ports use one right-handed frame. Only X is
 * stretched, except the steering wheel itself which retains a circular rim. */
export function layout(p: Controls) {
  const seats: SeatPort[] = [
    [1.03, 21.5],
    [-1.03, 21.5],
    [0, 19.35],
  ].map(([x = 0, z = 0], i) => {
    const floor = deck + (i === 2 ? 0.18 : 0);
    const across = x * p.width;
    return {
      part: "a6.cab.seat" + String(i),
      support: [across, floor + 0.46, z],
      floor,
      ceiling: 15.82,
      toeStop: z + 1.17,
      ...(i === 0 && {
        entryDoor: door,
        steering: {
          part: wheel,
          hub: [across, floor + 0.785, z + 0.448] as const,
          radius: 0.19,
          up: [0, 0.8, 0.6] as const,
          lock: -Math.PI * 1.4,
        },
      }),
    };
  });
  const stations = axleZ.flatMap((z, i) =>
    [-1, 1].map((side) => ({
      station: station(i, side),
      hub: [side * 9.6855 * p.width, tyreRadius, z] as MotionVec,
      stroke: p.stroke,
      steer: 1 - 0.5 * i,
    })),
  );
  // Local eye path. First stop is on the deployed loading platform, not
  // floating on the ground ten metres below the cab. Back out with S.
  const eyes: MotionVec[] = [
    [sill * p.width + 2.39, deck + 1.61, -3],
    [2.3 * p.width, deck + 1.61, -3],
    [0.6 * p.width, deck + 1.61, -2.45],
    [0, deck + 1.61, -0.9],
    [0, deck + 1.61, 15.7],
    [0.5 * p.width, deck + 1.61, 17],
    [1.18 * p.width, deck + 1.61, 18.5],
    [1.18 * p.width, deck + 1.61, 19.93],
  ];
  return {
    seats,
    offset: 0,
    stations,
    passage: { door, eyes },
    profile: "oversized" as const,
    halfWidth: 12.712 * p.width,
    halfLength: 24.701,
    height: 30.168,
    maxSteer: 0.136,
    handling: {
      massKg: 82000,
      acceleration: p.drive,
      braking: p.brake,
      maxSpeed: p.maxSpeed,
      reverseSpeed: 6,
      grip: 1.04,
    },
  };
}
