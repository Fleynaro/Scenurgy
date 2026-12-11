import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { SurfaceSlot } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "./identity";
import type { ArclightParameters } from "./parameters";

/** Repeatably pickable subassemblies. The two bows use the same section calculation. */
export const parts = {
  hull: "FlightDeck",
  portWing: "ArmouredSponson",
  starboardWing: "ArmouredSponson",
  bridge: "CommandTower",
  keel: "ServiceKeel",
  engines: "DriveBank",
  hangar: "BayDoors",
} as const;

/** Stable pick identity independent of panel, livery and LOD changes. */
export type Part = keyof typeof parts;

/** Neutral contrasts separate the armoured skin, insets and recessed heat exchangers.
 * The lamp intensity is local to each finish, avoiding per-window lights.
 */
const palette = {
  shell: { rgb: 0xb3b8b9, roughness: 0.59, metallic: 0.21 },
  ceramic: { rgb: 0xd5d6d0, roughness: 0.52, metallic: 0.12 },
  ash: { rgb: 0x929a9f, roughness: 0.58, metallic: 0.28 },
  steel: { rgb: 0x596875, roughness: 0.46, metallic: 0.47 },
  trench: { rgb: 0x222f3b, roughness: 0.75, metallic: 0.17 },
  carbon: { rgb: 0x101925, roughness: 0.73, metallic: 0.18 },
  crimson: { rgb: 0x9c242c, roughness: 0.47, metallic: 0.15 },
  ochre: { rgb: 0xe59627, roughness: 0.46, metallic: 0.14 },
  cobalt: { rgb: 0x285e9e, roughness: 0.48, metallic: 0.22 },
  graphite: { rgb: 0x3a414b, roughness: 0.45, metallic: 0.27 },
  glass: { rgb: 0x173747, roughness: 0.24, metallic: 0.38 },
  aqua: { rgb: 0x78e4ff, roughness: 0.29, emission: 1.45 },
  beacon: { rgb: 0xffad47, roughness: 0.4, emission: 1.7 },
  ion: { rgb: 0x258dff, roughness: 0.33, emission: 1.8 },
  core: { rgb: 0x65d7ff, roughness: 0.28, emission: 1.6 },
} satisfies Record<string, GalleryFinish>;

/** Public inspection swatches keyed by qualified appearance rather than editor labels. */
export const finishes: Readonly<Record<string, GalleryFinish>> = Object.fromEntries(
  Object.entries(palette).map(([name, finish]) => [starKey(name), finish]),
);

/** Functional paint roles are resolved once at prepare time. */
export type Paint =
  | "shell"
  | "ceramic"
  | "ash"
  | "steel"
  | "trench"
  | "carbon"
  | "stripe"
  | "window"
  | "signal"
  | "ion"
  | "core";

const armour = [
  "shell",
  "ceramic",
  "ash",
  "steel",
  "trench",
  "carbon",
  "stripe",
  "window",
  "signal",
] as const;
const paints: Record<Part, readonly Paint[]> = {
  hull: armour,
  portWing: armour,
  starboardWing: armour,
  bridge: armour,
  keel: armour,
  hangar: ["ceramic", "ash", "steel", "stripe", "trench", "shell"],
  engines: ["ash", "steel", "trench", "carbon", "ion", "core"],
};

/** @param part - Logical owner. @param paint - Stable surface role. @returns Slot key shared by CPU geometry and construction. */
export const surfaceId = (part: string, paint: string) => parseLocalId(part + "." + paint, "");

/** @param p - Resolved livery and power state. @returns Stable slots, including reduced details omitted at a distance. */
export function surfaceSlots(p: ArclightParameters): SurfaceSlot[] {
  return (Object.keys(parts) as Part[]).flatMap((part) =>
    paints[part].map((paint): SurfaceSlot => {
      const illuminated = paint === "window" || paint === "signal";
      const appearance =
        paint === "stripe"
          ? p.livery
          : paint === "window"
            ? p.runningLights
              ? "aqua"
              : "glass"
            : paint === "signal"
              ? p.runningLights
                ? "beacon"
                : "glass"
              : paint;
      return {
        id: surfaceId(part, paint),
        part: parseLocalId(part, ""),
        substance: starKey(illuminated || paint === "ion" || paint === "core" ? "lens" : "alloy"),
        appearance: starKey(appearance),
        optical: { kind: "opaque" },
      };
    }),
  );
}

/** Catalog vocabulary includes physical substances and interface contracts as well as paint. */
export const symbols: readonly SymbolDefinition[] = [
  ...Array.from(
    new Set(Object.values(parts)),
    (label): SymbolDefinition => ({ id: starKey(label), kind: "type", label }),
  ),
  ...[...Object.keys(palette), "alloy", "lens", "ventralDock", "rigidExterior"].map(
    (label): SymbolDefinition => ({ id: starKey(label), kind: "value", label }),
  ),
];
