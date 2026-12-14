import type { SurfaceSlot } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { parseLocalId } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../../ships/cruiser/identity";
import type { DeathStarParameters } from "./parameters";

/** Pickable owners stay local to the station. A finished hull hides the construction site. */
export const parts = {
  hull: "StationShell",
  trench: "EquatorialTrench",
  dish: "DishAssembly",
  framework: "DeckFramework",
} as const;
export type StationPart = keyof typeof parts;
const palette = {
  armour: { rgb: 0xa6a5a4, roughness: 0.58, metallic: 0.19 },
  pale: { rgb: 0xc2c0ba, roughness: 0.62, metallic: 0.16 },
  ash: { rgb: 0x878894, roughness: 0.58, metallic: 0.22 },
  slate: { rgb: 0x787987, roughness: 0.68, metallic: 0.23 },
  steel: { rgb: 0x494c59, roughness: 0.58, metallic: 0.29 },
  shadow: { rgb: 0x141723, roughness: 0.79, metallic: 0.12 },
  glass: { rgb: 0x323440, roughness: 0.29, metallic: 0.18 },
  light: { rgb: 0xfff2cf, roughness: 0.37, emission: 1.22 },
  red: { rgb: 0xff6a45, roughness: 0.42, emission: 1.18 },
} satisfies Record<string, GalleryFinish>;
export type Paint = Exclude<keyof typeof palette, "glass">;
const appearance = (role: string) => starKey("station-" + role);

/** One set of construction-bound swatches for all three representations. */
export const finishes: Readonly<Record<string, GalleryFinish>> = Object.fromEntries(
  Object.entries(palette).map(([role, finish]) => [appearance(role), finish]),
);
export const extraSymbols: readonly SymbolDefinition[] = [
  ...Object.values(parts).map(
    (label): SymbolDefinition => ({ id: starKey(label), kind: "type", label }),
  ),
  ...Object.keys(palette).map(
    (label): SymbolDefinition => ({ id: appearance(label), kind: "value", label }),
  ),
  { id: starKey("equatorialDock"), kind: "value", label: "Equatorial dock" },
];

/** @param p - Complete parameters. @returns Active owners at every LOD of this recipe. */
export function owners(p: DeathStarParameters): StationPart[] {
  return p.incompleteness ? ["hull", "trench", "dish", "framework"] : ["hull", "trench", "dish"];
}

/** @param p - Admitted controls. @returns Stable slots, including the unpowered lamp glass. */
export function slots(p: DeathStarParameters): SurfaceSlot[] {
  return owners(p).flatMap((part) =>
    Object.keys(palette)
      .filter((key) => key !== "glass")
      .map((key): SurfaceSlot => {
        const lamp = key === "light" || key === "red";
        return {
          id: parseLocalId(part + "." + key, ""),
          part: parseLocalId(part, ""),
          substance: starKey(lamp ? "lens" : "alloy"),
          appearance: appearance(lamp && !p.runningLights ? "glass" : key),
          optical: { kind: "opaque" },
        };
      }),
  );
}
