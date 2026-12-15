import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { V } from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { roadPalette, equipCar } from "../live";
import { localSymbol, stockSymbols } from "../provider";
import { platform } from "./assembly";
import { linkLadaNiva, nivaSymbols } from "./index";
import type { NivaParameters } from "./parameters";

/** @param p - Registered equipment. @param seed - Fleet number.
 * @param level - Distance LOD. @param quality - Independent curve budget.
 * @returns The same driver, closures and collision latches in both launch routes. */
export async function previewNiva(
  p: NivaParameters,
  seed: number,
  level: number,
  quality: GalleryGeometryQuality,
) {
  const car = platform(p, seed);
  const palette = roadPalette(p, car);
  const dash = localSymbol("finish-dash");
  palette[dash] = {
    ...palette[dash],
    rgb: p.dashboard,
    roughness: 0.74,
    metallic: 0.03,
    stock: "polymer",
  };
  const model = await buildGalleryProvider(
    { namespace: "russia", version: "1.0.0", ...{ symbols: [...nivaSymbols, ...stockSymbols] } },
    linkLadaNiva,
    p,
    level,
    seed,
    palette,
    undefined,
    "assembly",
    undefined,
    quality,
  );
  const live = equipCar(model, car, p, 1.8555);
  const { mechanisms, chassis } = live;
  const { deformation } = chassis;
  if (!mechanisms || !deformation?.closures) throw Error("Niva requires four operating panels");
  const lift = p.ride / 1000,
    low = p.tail === "low";
  // Orthonormal column from the two extremal rim vertices in donor space.
  // Hand contact and the rigid hinge must use the same wheel, even at Far.
  const hub: V = [0.41105, 1.01575 + lift, 0.312];
  const norm = Math.hypot(30.1128, 19.6071);
  const up: V = [0, 30.1128 / norm, 19.6071 / norm];
  const axis: V = [0, -up[2], up[1]];
  const pins: Record<string, V> = {
    leftFrontDoor: [0.801, 0.748 + lift, 0.552],
    rightFrontDoor: [-0.801, 0.748 + lift, 0.552],
    bonnet: [0, 0.969 + lift, 1.672],
    boot: [0, 1.466 + lift, -1.389],
  };
  const controls = mechanisms.controls.map((c) => ({
    ...c,
    outputs: c.outputs.map((out) => {
      if (out.kind !== "hinge") return out;
      if (out.part === "cabin.dash.steering") return { ...out, pivot: hub, axis };
      const pivot = pins[out.part.split(".")[0] ?? ""];
      return pivot ? { ...out, pivot } : out;
    }),
  }));
  return {
    ...live,
    mechanisms: { ...mechanisms, controls },
    chassis: {
      ...chassis,
      wheels: chassis.wheels.map((w) => ({
        ...w,
        driveShare: (w.z === car.d.front ? p.frontShare : 1 - p.frontShare) / 2,
      })),
      deformation: {
        ...deformation,
        closures: deformation.closures.map((c) => {
          const part = c.parts[0]?.split(".")[0];
          if (!part) throw Error("No panel bound to Niva latch");
          const sign = part === "leftFrontDoor" ? 1 : -1;
          const latch: V =
            part === "bonnet"
              ? [0, 1.042 + lift, 0.757]
              : part === "boot"
                ? [0, (low ? 0.648 : 0.81) + lift, -1.765]
                : [sign * 0.8, 0.837 + lift, -0.428];
          return { ...c, pivot: pins[part] ?? c.pivot, latch };
        }),
        ...(p.plate && {
          pads: [
            { centre: [0, 0.501 + lift, 1.839] as V, half: [0.252, 0.061, 0.036] as V },
            { centre: [0, 0.702 + lift, -1.754] as V, half: [0.252, 0.061, 0.036] as V },
          ],
        }),
      },
      seats: chassis.seats.map((seat) => {
        const rear = seat.part.includes(".rear"),
          side = seat.part.endsWith("Left") ? 1 : -1;
        const support: V = [
          side * (rear ? 0.324 : 0.41105),
          (rear ? 0.741 : 0.613) + lift,
          rear ? -0.876 : -0.148,
        ];
        return {
          ...seat,
          support,
          ceiling: 1.517 + lift,
          floor: 0.406 + lift,
          toeStop: rear ? -0.332 : 0.635,
          ...(seat.steering && { steering: { ...seat.steering, hub, up, radius: 0.188 } }),
        };
      }),
    },
  };
}
