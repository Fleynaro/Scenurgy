import type { VehicleChassis } from "../fabrication/chassis";
import { within } from "../fabrication/showroom";
import type { Car } from "./mesh";
import { finishID } from "./materials";

type Finish = NonNullable<VehicleChassis["finishDamage"]>;

/** @param car - Actual apron geometry. @param stock - Only the parts actually built at this detail level.
 * @returns Independent replaceable groups. A corner lamp owns its individual
 * projectors, signal and running strip, but not the similarly named intake.
 * The broad optical bridge has its own socket; a broken corner need not
 * switch off a perfectly intact light at the other side of the car. */
export function finishDamage(stock: readonly string[], car: Car): Finish {
  const assemblies: Finish["assemblies"][number][] = [];
  const lenses = [
    finishID("head"),
    finishID("red"),
    finishID("fog"),
    finishID("amber"),
    finishID("lens"),
    finishID("reflector"),
  ];
  for (const sign of [1, -1]) {
    const end = sign === 1 ? "front" : "rear";
    const outward = [0, 0, sign] as const;
    for (const root of [
      end + ".left",
      end + ".right",
      end + ".lightBar",
      ...(sign === 1
        ? ["front.leftFog", "front.rightFog", "front.leftIntake.fog", "front.rightIntake.fog"]
        : ["boot.left", "boot.right", "boot.lightBar", "boot.spoiler.stop"]),
    ]) {
      const parts = stock.filter((part) => within(part, root));
      if (parts.length) assemblies.push({ kind: "lamp", parts, outward, yield: 0.23, lenses });
    }
    // The painted lower shell, intake cowls and valance leave as one torn-off
    // assembly. Do not pull off the whole nose, the plate plinth or grille.
    const layer =
      sign === 1
        ? [
            "front",
            "front.splitter",
            "front.guard",
            "front.leftIntake",
            "front.rightIntake",
            "front.inlet",
          ]
        : ["rear", "rear.diffuser", "rear.leftReflector", "rear.rightReflector"];
    const parts = stock.filter((part) => layer.includes(part));
    // The shared 50% row at both Near and Mid sits just below the
    // main optics. The plate plinth stays on the inner reinforcement.
    const skirt = {
      part: sign === 1 ? "nosePanel" : "tailPanel",
      ceiling: car.d.end(sign, 0, 0.5)[1] + 0.001,
    };
    if (parts.length) assemblies.push({ kind: "bumper", parts, outward, skirt, yield: 0.61 });
  }
  return {
    paint: {
      materials: [finishID("body"), finishID("roof"), finishID("accent")],
      exposed: 0x747472,
      yield: 0.028,
    },
    assemblies,
  };
}
