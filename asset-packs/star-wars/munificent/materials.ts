import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";

import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

import type { MunificentParameters } from "./parameters";
import type { Paint } from "./skin";

/** Selection keys are also construction identities. Keep the two forward
 * leaves independent so a ray can distinguish the side of the cargo slot.
 * The narrower tail pair shares an owner because it forms one drive hood.
 */
export const parts = {
  hull: "FrigateSpine",
  portShell: "FrigateCarapace",
  starboardShell: "FrigateCarapace",
  hood: "DriveHood",
  wings: "TransverseSpars",
  waist: "ArticulatedWaist",
  bridge: "CommandTower",
  fins: "TailFins",
  engines: "DriveBank",
} as const;
export type Part = keyof typeof parts;

/** @param name - Palette key. @returns A pack-qualified appearance symbol.
 * Old saves resolve their original swatches even if another ship has the same label.
 */
export const id = (name: string) => starKey("mun-" + name);

// Three closely spaced silver tones survive a strong key light. Introducing
// a large random contrast here would make the uninterrupted shell look tiled.
// The ribs and buried faces use progressively darker and less reflective alloys.
const stock = {
  shell: { rgb: 0x989d9e, metallic: 0.23, roughness: 0.59 },
  pale: { rgb: 0xb2b5b2, metallic: 0.22, roughness: 0.6 },
  dusk: { rgb: 0x858c91, metallic: 0.21, roughness: 0.6 },
  ceramic: { rgb: 0xe7e7db, metallic: 0.08, roughness: 0.65 },
  ash: { rgb: 0x70777d, metallic: 0.27, roughness: 0.62 },
  slate: { rgb: 0x565a60, metallic: 0.31, roughness: 0.57 },
  steel: { rgb: 0x41434a, metallic: 0.38, roughness: 0.51 },
  trench: { rgb: 0x29282c, metallic: 0.23, roughness: 0.7 },
  carbon: { rgb: 0x121216, metallic: 0.15, roughness: 0.78 },
  gold: { rgb: 0xbfa056, metallic: 0.29, roughness: 0.51 },
  glass: { rgb: 0x18242d, metallic: 0.28, roughness: 0.33 },
  // Emission belongs to the material. Thousands of point lights around
  // the windows would dominate the cost of a distant formation.
  window: { rgb: 0xffe99f, roughness: 0.34, emission: 1.22 },
  mint: { rgb: 0x8af5bc, roughness: 0.3, emission: 1.21 },
  signal: { rgb: 0xf49245, roughness: 0.33, emission: 1.24 },
  core: { rgb: 0xffedaf, roughness: 0.35, emission: 2.35 },
  ion: { rgb: 0xffab50, roughness: 0.32, emission: 1.21 },
} satisfies Record<Exclude<Paint, "stripe" | "faded">, GalleryFinish>;

// Two paired colours let the band cross a worn plate without breaking its
// outline. Keys are checked against the decoder so a new livery needs a tint.
const enamel = {
  separatist: [0x304e78, 0x42648a],
  banking: [0x9e7428, 0xb5944b],
  graphite: [0x323842, 0x484f59],
} satisfies Record<MunificentParameters["livery"], [number, number]>;
const swatches: Record<string, GalleryFinish> = { ...stock };
for (const [name, [base, faded]] of Object.entries(enamel)) {
  swatches[name] = { rgb: base, metallic: 0.19, roughness: 0.64 };
  swatches[name + "-faded"] = { rgb: faded, metallic: 0.14, roughness: 0.7 };
}

// Keep the discovery manifest inert. Loading the pack must not import
// drawing code before the worker has verified the installation digest.
// Catalog tests resolve every type emitted by the actual construction.
const featureTypes = [
  "AccessPanel",
  "Antenna",
  "ArmourBay",
  "ArticulationLink",
  "AuxiliaryTower",
  "Bearing",
  "BridgeSupport",
  "BulkheadSection",
  "CoolingSleeve",
  "DriveBulkhead",
  "DriveCoupling",
  "DriveEmitter",
  "DriveFeed",
  "DriveManifold",
  "DriveNozzle",
  "DrivePedestal",
  "DriveSump",
  "ExpansionJoint",
  "FinCrown",
  "FinRib",
  "FinVane",
  "ForeRail",
  "ForedeckRecess",
  "FrigateDrive",
  "FrigateWing",
  "HoodLining",
  "HullInsignia",
  "HullStringer",
  "InspectionPanels",
  "KeelPlate",
  "KeelWeb",
  "LongitudinalGirder",
  "NavigationLight",
  "ObservationDeck",
  "ObservationRoof",
  "ObservationVisor",
  "OutboardHub",
  "ServiceCollar",
  "ServiceDuct",
  "ServiceKeel",
  "SideGallery",
  "SparJoint",
  "TailFin",
  "VentGrille",
  "VentralFairing",
  "VentralHousing",
  "WindowBank",
  "WindowFrame",
  "WindowPane",
  "WingSaddle",
  "WingStrap",
  "WingTip",
];

/** Register the role types introduced by this class. The existing tower and
 * drive bank already have stable meanings in the first Star Wars manifest.
 */
export const extraSymbols: readonly SymbolDefinition[] = [
  ...Array.from(new Set([...Object.values(parts), ...featureTypes]))
    .filter((v) => v !== "DriveBank" && v !== "CommandTower" && v !== "ServiceKeel")
    .map((label): SymbolDefinition => ({ id: starKey(label), kind: "type", label })),
  ...Object.keys(swatches).map(
    (name): SymbolDefinition => ({ id: id(name), kind: "value", label: name }),
  ),
];

/** @param engineGlow - Visible drive brightness, in percent.
 * @param weathering - Strength of local pigment loss, in percent.
 * @returns A detached preview palette. The worker may build many variants
 * concurrently, so neither control is allowed to mutate shared swatches.
 */
export function finishes(
  engineGlow: number,
  weathering: number,
): Readonly<Record<string, GalleryFinish>> {
  return Object.fromEntries(
    Object.entries(swatches).map(([key, s]) => {
      // A stationary ship can have lit windows with dark engines and vice versa.
      if (key === "core" || key === "ion")
        return [id(key), { ...s, emission: ((s.emission ?? 0) * engineGlow) / 100 }];
      // Scratches project onto metal in metres. Lenses have no painted seams.
      if (key === "glass" || s.emission) return [id(key), s];
      return [id(key), { ...s, weathering: weathering / 100 }];
    }),
  );
}
