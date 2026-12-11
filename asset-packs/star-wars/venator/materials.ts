import type { SurfaceSlot } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { parseLocalId } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { parts, surfaceId } from "../cruiser/materials";
import type { Part } from "../cruiser/materials";
import type { VenatorParameters } from "./parameters";
import type { Paint } from "./skin";

/** Different adjacent plates reflect the same studio light with slightly different
 * roughness. Most of the contrast should come from recesses and ribs, not checkerboarding.
 */
const paintwork = {
  shell: { rgb: 0xbfbcb8, roughness: 0.68, metallic: 0.14 },
  pale: { rgb: 0xcac7c3, roughness: 0.66, metallic: 0.16 },
  ceramic: { rgb: 0xd8d6d1, roughness: 0.59, metallic: 0.12 },
  ash: { rgb: 0xa29f9a, roughness: 0.69, metallic: 0.18 },
  dusk: { rgb: 0xb2b0ac, roughness: 0.65, metallic: 0.22 },
  slate: { rgb: 0x787570, roughness: 0.62, metallic: 0.27 },
  steel: { rgb: 0x555861, roughness: 0.46, metallic: 0.42 },
  trench: { rgb: 0x343639, roughness: 0.67, metallic: 0.26 },
  carbon: { rgb: 0x15191e, roughness: 0.77, metallic: 0.17 },
  gold: { rgb: 0xc5a679, roughness: 0.6, metallic: 0.23 },
  glass: { rgb: 0x172633, roughness: 0.29, metallic: 0.34 },
  window: { rgb: 0x91dafa, roughness: 0.35, emission: 1.32 },
  signal: { rgb: 0xffd799, roughness: 0.35, emission: 1.2 },
  core: { rgb: 0xd8f9ff, roughness: 0.24, emission: 1.9 },
  ion: { rgb: 0x50b6ea, roughness: 0.29, emission: 1.6 },
} satisfies Record<string, GalleryFinish>;
const lacquer = {
  republic: [0x9d2e3d, 0xb0424c],
  scarlet: [0xcc0e12, 0xd82327],
  graphite: [0x393d42, 0x474d55],
  cobalt: [0x214e82, 0x2f679a],
} as const;

/** Separate names preserve the appearance locks of earlier ships in the same pack. */
const prefix = (id: string) => starKey("vnt-" + id);
const swatches: Record<string, GalleryFinish> = { ...paintwork };
for (const [name, [base, faded]] of Object.entries(lacquer)) {
  swatches[name] = { rgb: base, roughness: 0.58, metallic: 0.14 };
  swatches[name + "-faded"] = { rgb: faded, roughness: 0.7, metallic: 0.1 };
}
export const extraSymbols: readonly SymbolDefinition[] = Object.keys(swatches).map((name) => ({
  id: prefix(name),
  kind: "value",
  label: name,
}));

/** @param engineGlow - Percentage of the maximum luminous exit power.
 * @param density - Detail amount also controls wear on non-luminous metal.
 * @returns PBR swatches local to a preview, with independent navigation and engine circuits.
 */
export function finishes(
  engineGlow: number,
  density = 85,
): Readonly<Record<string, GalleryFinish>> {
  return Object.fromEntries(
    Object.entries(swatches).map(([name, value]) => [
      prefix(name),
      name === "core" || name === "ion"
        ? { ...value, emission: ((value.emission ?? 0) * engineGlow) / 100 }
        : value.emission || name === "glass"
          ? value
          : { ...value, weathering: 0.12 + density * 0.0086 },
    ]),
  );
}

/** @param p - Complete recipe. @returns Stable cross-LOD part and finish bindings.
 * A surface role that becomes invisible on a closed door or a distant deck
 * keeps its identity in the prepared asset for the next rebuild.
 */
export function slots(p: VenatorParameters): SurfaceSlot[] {
  const roles: Paint[] = [
    "shell",
    "ash",
    "pale",
    "dusk",
    "slate",
    "ceramic",
    "steel",
    "trench",
    "carbon",
    "stripe",
    "faded",
    "gold",
    "window",
    "signal",
    "core",
    "ion",
  ];
  return (Object.keys(parts) as Part[]).flatMap((part) =>
    roles.map((role): SurfaceSlot => {
      const light = role === "window" || role === "signal";
      const pigment =
        role === "stripe"
          ? p.livery
          : role === "faded"
            ? p.livery + "-faded"
            : light && !p.runningLights
              ? "glass"
              : role;
      return {
        id: surfaceId(part, role),
        part: parseLocalId(part, ""),
        substance: starKey(light || role === "core" || role === "ion" ? "lens" : "alloy"),
        appearance: prefix(pigment),
        optical: { kind: "opaque" },
      };
    }),
  );
}
