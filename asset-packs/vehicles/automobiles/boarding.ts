import type { SeatPort } from "../fabrication/chassis";
import type { Canopy } from "./cabin";
import { previewCabinDatums } from "./layout";
import type { Car, V } from "./mesh";

/** @param car - Resolved shell. @returns Geometry used for both the live hinge
 * and hand contacts. Put the column normal to the rim; otherwise the steering
 * wheel wobbles axially and the hands drift as the hub turns. */
export function steeringColumn({ d, p }: Car) {
  const rise = Math.min(0.105, (p.height - d.belt) * 0.215);
  // Extend a telescopic column on long-rake bodies. Otherwise the seat can
  // be inside the shell at belt height with its occupant's head above glass.
  const reach = Math.max(0.32, d.frontBase - 0.235 - (d.roofFront + 0.17));
  const hub: V = [
    (d.survey?.leftX ?? -1) * d.glassWidth * 0.46,
    d.belt - 0.028 + rise,
    d.frontBase - 0.235 - reach,
  ];
  const drop = 0.041 + rise;
  const length = Math.hypot(drop, reach);
  const up: V = [0, reach / length, drop / length];
  const axis: V = [0, -up[2], up[1]];
  return { hub, up, axis, radius: 0.161, part: "cabin.dash.steering" };
}

/** @param car - Current vehicle. @param at - Its actual glass section.
 * @param rear - Select row. @param articulated - Only the live cabin has rails.
 * @returns Glazing station of the backrest. A fixed fraction of cabin length
 * puts a van driver over a metre from the wheel. Invert the same monotone
 * station curve used for the seat rather than translating only the actor. */
export function seatStation(car: Car, at: Canopy, rear: boolean, articulated: boolean): number {
  if (!articulated) return rear ? 0.245 : 0.57;
  const back = steeringColumn(car).hub[2] - 0.53;
  // Slide the rear row toward the tail only if required. Leave overhead
  // clearance at the sloped rear window and keep the belt anchor inside.
  const target = rear
    ? Math.max(car.d.roofRear - 0.063, Math.min(at(0.48, 0.245, 0.48)[2], back - 0.73))
    : back;
  let low = rear ? 0.078 : 0.24,
    high = rear ? 0.34 : 0.9;
  for (let i = 0; i < 18; i++) {
    const mid = (low + high) / 2;
    if (at(0.48, mid, 0.48)[2] < target) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** @param car - Installed preview recipe. @param at - Same section as fabrication.
 * @param stock - Exact active addresses at this LOD. @param columnLock - Signed hand-wheel lock, radians.
 * @returns Only usable seat ports. An absent cushion or insufficient clearance
 * is not a request to put a person in midair. The next row limits rear footwell travel. */
export function seatPorts(
  car: Car,
  at: Canopy,
  stock: readonly string[],
  columnLock: number,
): SeatPort[] {
  const { floor, seat } = previewCabinDatums(car.d);
  const column = steeringColumn(car);
  const seats: SeatPort[] = [];
  const front = seatStation(car, at, false, true);
  for (const rear of [false, true]) {
    const t = rear ? seatStation(car, at, true, true) : front;
    const driverSide = car.d.survey?.leftX ?? -1;
    for (const sign of [driverSide, -driverSide]) {
      const part =
        "cabin.interior." + (rear ? "rear" : "front") + (car.isLeft(sign) ? "Left" : "Right");
      if (!stock.includes(part)) continue;
      const [x, , back] = at(sign * 0.48, t, 0.48);
      const support: V = [x, seat + 0.074 + 0.046, back + 0.203];
      const toeStop = rear ? at(sign * 0.48, front, 0.48)[2] - 0.018 : car.d.frontBase - 0.042;
      const ceiling = at(0.65, t, 1)[1] - 0.025;
      if (toeStop - support[2] < 0.47 || ceiling - support[1] < 0.48) continue;
      const steering =
        !rear && car.isLeft(sign) && stock.includes(column.part)
          ? { ...column, lock: columnLock }
          : undefined;
      const entryDoor = (car.isLeft(sign) ? "left" : "right") + (rear ? "RearDoor" : "FrontDoor");
      seats.push({
        part,
        support,
        floor,
        ceiling,
        toeStop,
        ...(steering && { steering }),
        ...(stock.includes(entryDoor) && { entryDoor }),
      });
    }
  }
  return seats;
}
