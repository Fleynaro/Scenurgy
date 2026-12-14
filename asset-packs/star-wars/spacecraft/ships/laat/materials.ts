import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { SurfaceSlot } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { parseLocalId } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { surfaceId } from "../cruiser/materials";
import type { LaatParameters } from "./parameters";

/** Selection and optical ownership follow physical subassemblies, including the optional blisters. */
export const components = {
  hull: "GunshipHull",
  portWing: "AnhedralWing",
  starboardWing: "AnhedralWing",
  canopy: "TandemCockpit",
  cabin: "TroopCompartment",
  doors: "SlidingHatch",
  pods: "ObservationBlister",
  nacelles: "DorsalNacelle",
} as const;
export type Part = keyof typeof components;

/** @param p - Admitted ship. @returns Only assemblies that have geometry in all three representations. */
export function owners(p: LaatParameters): Part[] {
  return (Object.keys(components) as Part[]).filter((part) => part !== "pods" || p.sidePods);
}
const stock = {
  shell: { rgb: 0xb9b6a5, roughness: 0.64, metallic: 0.12 },
  pale: { rgb: 0xd7d3c3, roughness: 0.55, metallic: 0.12 },
  ash: { rgb: 0x9c9b90, roughness: 0.62, metallic: 0.18 },
  seam: { rgb: 0x73736e, roughness: 0.56, metallic: 0.28 },
  steel: { rgb: 0x52535a, roughness: 0.42, metallic: 0.39 },
  trench: { rgb: 0x303036, roughness: 0.72, metallic: 0.23 },
  carbon: { rgb: 0x14171c, roughness: 0.57, metallic: 0.19 },
  olive: { rgb: 0x7e7f4b, roughness: 0.75, metallic: 0.1 },
  gold: { rgb: 0xd59434, roughness: 0.62, metallic: 0.14 },
  glass: { rgb: 0x29323c, roughness: 0.23, metallic: 0.31, opacity: 0.77 },
  clear: { rgb: 0x89979c, roughness: 0.16, metallic: 0.31, opacity: 0.17 },
  window: { rgb: 0xa6dcf9, roughness: 0.27, emission: 1.25 },
  signal: { rgb: 0xf8ae3c, roughness: 0.35, emission: 1.42 },
} satisfies Record<string, GalleryFinish>;
const enamel = {
  crimson: [0x712f31, 0x8b4540],
  cobalt: [0x1b4b78, 0x466988],
  ochre: [0xb66c1f, 0xce8b3e],
  graphite: [0x343844, 0x4b5160],
} as const;
export type Paint = keyof typeof stock | "stripe" | "faded";
const swatches: Record<string, GalleryFinish> = { ...stock };
for (const [key, [full, worn]] of Object.entries(enamel)) {
  swatches[key] = { rgb: full, roughness: 0.55, metallic: 0.13 };
  swatches[key + "-worn"] = { rgb: worn, roughness: 0.64, metallic: 0.1 };
}
const pigment = (label: string) => starKey("laat-" + label);
export const extraSymbols: readonly SymbolDefinition[] = [
  ...Array.from(
    new Set(Object.values(components)),
    (label): SymbolDefinition => ({ id: starKey(label), label, kind: "type" }),
  ),
  ...Object.keys(swatches).map(
    (label): SymbolDefinition => ({ id: pigment(label), label, kind: "value" }),
  ),
  { id: starKey("boardingDeck"), kind: "value", label: "Boarding deck" },
];
/** @param weathering - Surface wear percentage. @returns Local PBR finishes. Glass and lamps stay clear. */
export function finishes(weathering: number): Readonly<Record<string, GalleryFinish>> {
  return Object.fromEntries(
    Object.entries(swatches).map(([name, coat]) => [
      pigment(name),
      coat.opacity || coat.emission
        ? coat
        : { ...coat, weathering: weathering / 100, weatheringScale: 14 / 1.19 },
    ]),
  );
}
/** @param p - Prepared paint, electrical and blister options. @returns Stable part-local slots.
 * Lens transmission is declared on the physical surface for observers, independent of raster blending.
 */
export function slots(p: LaatParameters): SurfaceSlot[] {
  const roles: Paint[] = [...(Object.keys(stock) as (keyof typeof stock)[]), "stripe", "faded"];
  return owners(p).flatMap((part) =>
    roles.map((role): SurfaceSlot => {
      const lamp = role === "window" || role === "signal";
      const tint =
        role === "stripe"
          ? p.livery
          : role === "faded"
            ? p.livery + "-worn"
            : lamp && !p.runningLights
              ? "carbon"
              : role;
      const glass = role === "clear" || role === "glass";
      return {
        id: surfaceId(part, role),
        part: parseLocalId(part, ""),
        substance: starKey(lamp || glass ? "lens" : "alloy"),
        appearance: pigment(tint),
        optical: glass
          ? { kind: "transmissive", transmittance: role === "clear" ? 0.83 : 0.23 }
          : { kind: "opaque" },
      };
    }),
  );
}
