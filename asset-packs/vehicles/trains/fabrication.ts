import { Car } from "./mesh";
import type { Member } from "./formation";
import { chassis, runningGear } from "./running-gear";
import { connections } from "./connections";
import { passenger } from "./passenger";
import { freight } from "./freight";
import { locomotive, roofEquipment } from "./power";
import { noseRun } from "./passenger/layout";
import { engines, coaches } from "./parameters";
import { place } from "./track";

/** @param d - One solved occurrence. @param seed - Stable paint chips.
 * @returns One rigid car frame followed by all its independent swivels.
 * These sections are a worker-local plan. The renderer never chooses a
 * body algorithm and the construction path never needs a preview mesh. */
export function fabricate(d: Member, seed = 0, interactive = false): Car[] {
  const { p } = d,
    kind = p.kind;
  const body = new Car(p, { ...d, kind }, seed, interactive),
    result = [body];
  const coach = (coaches as readonly string[]).includes(kind);
  if (kind !== "steam") {
    chassis(body, d, coach ? noseRun(body) : 0);
    if (kind !== "maglev" && kind !== "monorail") {
      for (const [i, f] of d.trucks.entries()) {
        const truck = new Car(
          p,
          {
            ...body.d,
            id: d.id + ".truck" + String(i),
            origin: place(d, f.origin),
            yaw: d.yaw + f.yaw,
          },
          seed,
        );
        runningGear(truck, d);
        result.push(truck);
      }
    }
  }
  if (coach) passenger(body);
  else if ((engines as readonly string[]).includes(kind)) locomotive(body);
  else freight(body);
  if (kind === "electric" || (coach && kind !== "baggage" && kind !== "retro")) roofEquipment(body);
  connections(body, d);
  return result;
}
