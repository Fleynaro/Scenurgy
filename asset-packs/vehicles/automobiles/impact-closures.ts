import type { MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { VehicleChassis } from "../fabrication/chassis";
import type { Car } from "./mesh";
import { doorBays } from "./side-doors";
import { deck } from "./coachwork";
import { liftgateBody, closureLimits } from "./service-bays";

type Closure = NonNullable<NonNullable<VehicleChassis["deformation"]>["closures"]>[number];

/** @param manifest - Existing installed leaves before drive-only partitioning.
 * @param car - Resolved hull and door bays. @returns Data-only latch receivers.
 * Use the same leaf surfaces, pivot and arc as manual operation, including
 * the liner, window, mirror, spoiler and hatch glass. No inferred pickups,
 * missing doors, fixed quarter glass or welded pillars. */
export function impactClosures(manifest: MechanismManifest | undefined, car: Car) {
  const controls = manifest?.controls ?? [];
  const { d } = car;
  const closures: Closure[] = [];
  function add(
    id: string,
    fraction: number,
    receiver: Omit<Closure, "parts" | "axis" | "pivot" | "radians">,
  ) {
    const control = controls.find((c) => c.id === id);
    const pin = control?.outputs[0];
    if (!control || pin?.kind !== "hinge") return;
    closures.push({
      ...receiver,
      parts: control.outputs.map((o) => o.part),
      axis: pin.axis,
      pivot: pin.pivot,
      radians: pin.radians * fraction,
    });
  }
  for (const end of [1, -1]) {
    const lift = end < 0 && liftgateBody(car);
    const sweep = lift ? (d.survey?.rearRake ?? 0) : 0;
    add(end > 0 ? "hood" : "trunk", lift ? 0.23 : 0.3, {
      outward: [0, 0, end],
      centre: [0, d.belt * 0.78, end * d.nose + sweep * 0.5],
      half: [0.84 * d.half, 0.43 * car.p.height, 0.12 + sweep * 0.5],
      yield: 0.22,
      fold: lift ? 0 : 0.72,
      // A hatch or dropped lid latches on its rear face, not its top sheet.
      latch:
        end < 0 && d.survey?.liftgate
          ? d.end(end, 0, d.survey.liftgate.sill)
          : deck(
              car,
              end,
              0,
              end > 0 && d.survey?.frontHinged
                ? closureLimits(car, end).inner
                : closureLimits(car, end).outer,
              0,
            ),
      compliance: lift ? 0.43 : 0.8,
    });
  }
  for (const bay of doorBays(car))
    for (const side of [-1, 1]) {
      add((car.isLeft(side) ? "left" : "right") + (bay.front ? "FrontDoor" : "RearDoor"), 0.26, {
        outward: [side, 0, 0],
        centre: [side * d.half, d.belt * 0.85, (bay.from + bay.to) / 2],
        half: [0.1, 0.4 * car.p.height, (bay.to - bay.from) / 2],
        yield: 0.28,
        fold: 0,
        latch: [side * d.half, d.belt * 0.85, bay.from],
        compliance: 0.48,
        belt: [d.belt * 0.55, d.belt * 0.9],
      });
    }
  return closures;
}
