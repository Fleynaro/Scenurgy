import type { GalleryModel } from "@scenurgy/asset-sdk";
import type { MechanismControl, MechanismVector } from "@scenurgy/asset-sdk/mechanisms";
import { articulate, hinge, installedStock, scaled, within } from "../fabrication/showroom";
import { hand, sides } from "./forms";
import { layout, rad, type Layout } from "./layout";
import type { MotorcycleParameters } from "./parameters";

/** @param part - Indexed owner emitted by wheels.ts.
 * @returns True only for the stock on the rotating side of the front
 * bearing. The through-pin, suspension, calipers and mudguard are fixed.
 * The rear sprocket and its fixed-length chain are deliberately unrelated. */
function onSpindle(part: string) {
  return (
    within(part, "bike.front.tyre") ||
    within(part, "bike.front.rim") ||
    part === "bike.front.hub" ||
    part === "bike.front.drum" ||
    ((within(part, "bike.front.leftBrake") || within(part, "bike.front.rightBrake")) &&
      !part.endsWith(".caliper"))
  );
}

/** @param p - Checked controls, including guard and bar dimensions.
 * @param d - Actual yoke location derived from the swept tyre envelope.
 * @param side - -1 left or +1 right, in riding coordinates.
 * @returns Inboard end of the grip, where the corresponding lever roots. */
function lever(p: MotorcycleParameters, d: Layout, side: number): MechanismVector {
  const low = p.bar === "clipOn";
  const rise =
    p.bar === "drag"
      ? 0.008
      : low
        ? p.barRise * 0.18
        : p.bar === "ape"
          ? 0.21 + p.barRise
          : p.barRise;
  return scaled(
    [
      side * (p.barWidth / 2 - 0.129),
      d.crown + (low ? -0.06 : 0.042) + rise,
      d.neck - p.pullback * 0.81,
    ],
    p.scale,
  );
}

/** @param model - Current material batches. @param p - Same checked fabrication pins.
 * @returns Bench motions only; no pretend ride physics. A rotated hand
 * lever does not stop a vehicle and a raised stand does not change contacts. */
export function motorcycleFittings(model: GalleryModel, p: MotorcycleParameters) {
  const d = layout(p);
  const stock = installedStock(model);
  const controls: MechanismControl[] = [];
  const rotating = stock.filter(onSpindle);
  if (rotating.length)
    controls.push({
      id: "turn",
      path: ["front", "spindle"],
      label: "Turn front wheel",
      initial: 0,
      durationTicks: 90,
      outputs: hinge(rotating, scaled(d.front.at, p.scale), [1, 0, 0], rad(137)),
    });

  // Choose the small service stroke that remains clear of both grips.
  // The bar is 19 mm in radius and the lever tube is 6 mm: even at the
  // 340 mm pullback extreme, 3.5 degrees leaves over 26 mm centre spacing.
  for (const s of sides) {
    const name = hand(s);
    const part = "bike.cockpit." + name + ".lever";
    if (!stock.includes(part)) continue;
    controls.push({
      id: "pull",
      path: ["cockpit", name],
      label: s < 0 ? "Clutch lever" : "Brake lever",
      initial: 0,
      durationTicks: 10,
      outputs: hinge([part], lever(p, d, s), [0, 1, 0], s * rad(3.5)),
    });
  }

  if (p.stand !== "none") {
    const feet = stock.filter(
      (part) => within(part, "bike.frame.leftStand") || within(part, "bike.frame.rightStand"),
    );
    // The installed shoe points forward of its pivot. A rearward rotation
    // would drive the plate below ground. Lift toward the free space below
    // the engine instead. The leading upper corner bounds the whole arc:
    // shoe top is at 16 mm, 64 mm ahead of the pivot plus 41 mm half-length.
    const height = Math.max(d.lower + 0.08, d.rear.r + 0.035);
    let degrees = 55;
    while (
      degrees > 0 &&
      height - (height - 0.016) * Math.cos(rad(degrees)) + 0.105 * Math.sin(rad(degrees)) >
        p.clearance - 0.012
    )
      degrees--;
    if (feet.length && degrees)
      controls.push({
        id: "lift",
        path: ["frame", "stand"],
        label: p.stand === "side" ? "Lift side stand" : "Lift centre stand",
        initial: 0,
        durationTicks: 24,
        outputs: hinge(
          feet,
          scaled([0, height, d.back + 0.036], p.scale),
          [1, 0, 0],
          -rad(degrees),
        ),
      });
  }
  return articulate(model, stock, controls);
}
