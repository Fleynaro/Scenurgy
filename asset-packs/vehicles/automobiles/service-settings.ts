import type { GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";

/** Complete private Gallery recipe. These controls never enter a World v1 recipe. */
export interface ServiceSettings {
  /** Physical package topology: straight bank, split banks, motor bay or no power unit. */
  readonly powerUnit: "inline" | "vee" | "electric" | "empty";
  /** Align the engine's long axis with the chassis or across it. */
  readonly engineMount: "transverse" | "longitudinal";
  /** Uniform horizontal fit inside the engine bay, as a percentage of available space. */
  readonly engineSize: number;
  /** Vertical package fit, as a percentage of space between the tray and bonnet. */
  readonly engineHeight: number;
  /** Burnished cover colour; other materials use the vehicle's live PBR palette. */
  readonly engineCover: "dark" | "satin" | "painted";
  /** Build the battery, cooling assemblies and reservoir when topology permits. */
  readonly engineAuxiliaries: boolean;
  /** Percentage depth of the carpeted luggage well between the sill and underbody. */
  readonly cargoDepth: number;
  /** Adds a contoured liner and separate tie-down loops. */
  readonly cargoFittings: boolean;
}
export const serviceDefaults = {
  powerUnit: "inline",
  engineMount: "transverse",
  engineSize: 68,
  engineHeight: 65,
  engineCover: "dark",
  engineAuxiliaries: true,
  cargoDepth: 72,
  cargoFittings: true,
} as const satisfies GalleryValues & ServiceSettings;

function choice<T extends readonly string[]>(key: string, value: unknown, allowed: T): T[number] {
  if (typeof value === "string" && allowed.includes(value)) return value;
  throw new ContractFault(
    "InvalidRequirement",
    "/automobiles/" + key,
    "Invalid service package choice",
  );
}
function percentage(key: string, value: unknown, min: number): number {
  if (typeof value === "number" && Number.isInteger(value) && value >= min && value <= 100)
    return value;
  throw new ContractFault(
    "InvalidRequirement",
    "/automobiles/" + key,
    "Invalid service package percentage",
  );
}
function toggle(key: string, value: unknown): boolean {
  if (typeof value === "boolean") return value;
  throw new ContractFault(
    "InvalidRequirement",
    "/automobiles/" + key,
    "Invalid service package toggle",
  );
}
/** Missing keys are accepted by direct old Gallery calls; the editor normalises imports. */
export function serviceSettings(values: GalleryValues): ServiceSettings {
  return {
    powerUnit: choice("powerUnit", values.powerUnit ?? serviceDefaults.powerUnit, [
      "inline",
      "vee",
      "electric",
      "empty",
    ] as const),
    engineMount: choice("engineMount", values.engineMount ?? serviceDefaults.engineMount, [
      "transverse",
      "longitudinal",
    ] as const),
    engineSize: percentage("engineSize", values.engineSize ?? serviceDefaults.engineSize, 25),
    engineHeight: percentage(
      "engineHeight",
      values.engineHeight ?? serviceDefaults.engineHeight,
      25,
    ),
    engineCover: choice("engineCover", values.engineCover ?? serviceDefaults.engineCover, [
      "dark",
      "satin",
      "painted",
    ] as const),
    engineAuxiliaries: toggle(
      "engineAuxiliaries",
      values.engineAuxiliaries ?? serviceDefaults.engineAuxiliaries,
    ),
    cargoDepth: percentage("cargoDepth", values.cargoDepth ?? serviceDefaults.cargoDepth, 20),
    cargoFittings: toggle("cargoFittings", values.cargoFittings ?? serviceDefaults.cargoFittings),
  };
}
const engine = "Engine bay";
const cargo = "Cargo compartment";
export const serviceFields = [
  {
    key: "powerUnit",
    kind: "select",
    label: "Power unit",
    group: engine,
    options: [
      { value: "inline", label: "Inline engine" },
      { value: "vee", label: "V engine" },
      { value: "electric", label: "Electric motor and inverter" },
      { value: "empty", label: "Empty bay" },
    ],
  },
  {
    key: "engineMount",
    kind: "select",
    label: "Engine orientation",
    group: engine,
    options: [
      { value: "transverse", label: "Transverse" },
      { value: "longitudinal", label: "Longitudinal" },
    ],
  },
  {
    key: "engineSize",
    kind: "range",
    label: "Engine footprint",
    group: engine,
    min: 25,
    max: 100,
    step: 1,
    unit: "%",
  },
  {
    key: "engineHeight",
    kind: "range",
    label: "Engine height",
    group: engine,
    min: 25,
    max: 100,
    step: 1,
    unit: "%",
  },
  {
    key: "engineCover",
    kind: "select",
    label: "Engine cover",
    group: engine,
    options: [
      { value: "dark", label: "Dark polymer" },
      { value: "satin", label: "Satin metal" },
      { value: "painted", label: "Body paint" },
    ],
  },
  {
    key: "engineAuxiliaries",
    kind: "toggle",
    label: "Cooling and auxiliary hardware",
    group: engine,
  },
  {
    key: "cargoDepth",
    kind: "range",
    label: "Cargo well depth",
    group: cargo,
    min: 20,
    max: 100,
    step: 1,
    unit: "%",
  },
  { key: "cargoFittings", kind: "toggle", label: "Cargo fittings", group: cargo },
] as const satisfies readonly GalleryField[];
