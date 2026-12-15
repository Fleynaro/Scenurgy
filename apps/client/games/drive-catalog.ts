import type { GalleryValues } from "@scenurgy/asset-sdk";

/** Lightweight admission for editor handoffs. Importing the authored vehicle
 * gallery here would add mesh builders to the world editor and open route. */
export const roadModels = {
  "vehicles/modern-car": { title: "Car", passengers: 3 },
  "russia/vaz-2105": { title: "VAZ classics · 2104–2107", passengers: 3 },
  "russia/vaz-2105-survey": { title: "VAZ-2105 · Survey", passengers: 3 },
  "russia/vaz-2114": { title: "VAZ-2114 / 2115 · Самара II", passengers: 3 },
  "russia/lada-niva": { title: "Lada Niva · Нива 4×4", passengers: 3 },
  "russia/vaz-2108": { title: "VAZ-2108 · Самара", passengers: 3 },
  "russia/vaz-2110": { title: "VAZ-2110 / 2111 / 2112", passengers: 3 },
  "vehicles/motorcycle": { title: "Motorcycle", passengers: 2 },
  "vehicles/modular-truck": { title: "Truck", passengers: 3 },
  "russia/zil": { title: "ЗИЛ · ЗИС и ЗИЛ", passengers: 3 },
  "star-wars/juggernaut": { title: "HAVw A6 Juggernaut", passengers: 2 },
  "vehicles/passenger-bus": { title: "Bus", passengers: 3 },
} as const;

export type RoadModel = keyof typeof roadModels;
export const defaultRoadModel: RoadModel = "vehicles/modern-car";

/** Admit only installed road products. A plane must not silently become a car. */
export function supportsDrive(value: unknown): value is RoadModel {
  return typeof value === "string" && Object.hasOwn(roadModels, value);
}

/** Browser select values are strings and must still pass admission. */
export const driveModels = Object.keys(roadModels).filter(supportsDrive);

/** The current road solver drives one chassis. Reject articulated settings
 * explicitly instead of dropping a trailer or replacing the selected build. */
export function driveConfigurationError(
  model: RoadModel,
  values: GalleryValues,
): string | undefined {
  if (model === "vehicles/modular-truck" && Number(values.trailerCount ?? 0) > 0)
    return "Test drive supports rigid trucks and tractors without trailers. Choose a trailer-free preset.";
  if (model === "vehicles/passenger-bus" && Number(values.sections ?? 1) > 1)
    return "Test drive currently supports single-section buses. Choose a rigid bus preset.";
  if (model === "vehicles/passenger-bus" && values.driverCab === false)
    return "Choose a bus with its driver cab installed.";
  return undefined;
}
