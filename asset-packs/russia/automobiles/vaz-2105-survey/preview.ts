import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import type { V } from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { equipCar, roadPalette } from "../live";
import { localSymbol, stockSymbols } from "../provider";
import { platform } from "./assembly";
import { linkVaz2105Survey, surveySymbols } from "./index";
import type { SurveyParameters } from "./parameters";

/** @param p - Complete assignments. @param seed - Plate serial.
 * @param level - Requested distance LOD. @param quality - Independent curve budget.
 * @returns An SDK projection equipped for the same drive/impact runtime as the family. */
export async function previewSurvey(
  p: SurveyParameters,
  seed: number,
  level: number,
  quality: GalleryGeometryQuality,
) {
  const car = platform(p, seed);
  const palette = roadPalette({ ...p, rimStyle: "steel" }, car);
  const lens = localSymbol("finish-lens");
  palette[lens] = {
    ...palette[lens],
    rgb: 0xe2edf2,
    roughness: 0.17,
    metallic: 0.06,
    clearFinish: 1,
    opacity: level === 2 ? 0.66 : 0.49,
  };
  const dash = localSymbol("finish-dash");
  palette[dash] = {
    ...palette[dash],
    rgb: p.dashboard,
    roughness: 0.73,
    metallic: 0.01,
    stock: "polymer",
  };
  const model = await buildGalleryProvider(
    { namespace: "russia", version: "1.0.0", ...{ symbols: [...surveySymbols, ...stockSymbols] } },
    linkVaz2105Survey,
    p,
    level,
    seed,
    palette,
    undefined,
    "assembly",
    undefined,
    quality,
  );
  const live = equipCar(model, car, p, 2.0725);
  const { chassis, mechanisms } = live;
  const { deformation } = chassis;
  if (!mechanisms || !deformation?.closures) throw Error("Survey shell has no closure mechanism");
  const lift = p.ride / 1000;
  const pins: Record<string, V> = {
    bonnet: [0, 0.797 + lift, 2.07],
    boot: [0, 0.904 + lift, -1.3417],
    leftFrontDoor: [0.797, 0.665 + lift, 0.849],
    rightFrontDoor: [-0.797, 0.665 + lift, 0.849],
    leftRearDoor: [0.797, 0.665 + lift, -0.062],
    rightRearDoor: [-0.797, 0.665 + lift, -0.062],
  };
  // Establish the column from the actual lower and upper steering rim:
  // (+0.3357, 0.7151, 0.4417) → (+0.3357, 1.0846, 0.5892).
  // Using a generic car upright here makes the rim wobble in first-person.
  const length = Math.hypot(0.3695, 0.1475);
  const hub: V = [0.33565, 0.89985 + lift, 0.51545];
  const up: V = [0, 0.3695 / length, 0.1475 / length];
  const axis: V = [0, -up[2], up[1]];
  const controls: MechanismControl[] = mechanisms.controls.map((control) => ({
    ...control,
    outputs: control.outputs.map((out) => {
      if (out.kind !== "hinge") return out;
      if (out.part === "cabin.dash.steering") return { ...out, pivot: hub, axis };
      const pivot = pins[out.part.split(".")[0]!];
      return pivot ? { ...out, pivot } : out;
    }),
  }));
  if (level < 2)
    controls.push({
      id: "fuelDoor",
      label: "Fuel filler flap",
      initial: 0,
      durationTicks: 26,
      outputs: [
        {
          kind: "hinge",
          part: "fuelFlap",
          pivot: [-0.785, 0.745 + lift, -1.2971],
          axis: [0, 1, 0],
          radians: 1.36,
        },
      ],
    });
  return {
    ...live,
    mechanisms: { ...mechanisms, controls },
    chassis: {
      ...chassis,
      wheels: chassis.wheels.map((w) => ({ ...w, driveShare: w.z === car.d.rear ? 0.5 : 0 })),
      // The collision latch must use the same pivot as the intact manual leaf.
      deformation: {
        ...deformation,
        closures: deformation.closures.map((closure) => ({
          ...closure,
          pivot: pins[closure.parts[0]!.split(".")[0]!] ?? closure.pivot,
        })),
      },
      seats: chassis.seats.map((seat) => {
        const rear = seat.part.includes(".rear"),
          side = seat.part.endsWith("Left") ? 1 : -1;
        const support: V = [side * 0.33565, (rear ? 0.549 : 0.518) + lift, rear ? -0.54 : 0.171];
        return {
          ...seat,
          support,
          floor: 0.331 + lift,
          ceiling: 1.386 + lift,
          toeStop: rear ? -0.045 : 0.911,
          ...(seat.steering && { steering: { ...seat.steering, hub, up, radius: 0.187 } }),
        };
      }),
    },
  };
}
