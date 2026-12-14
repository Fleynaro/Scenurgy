import type { SurfaceSlot } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { parseLocalId } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { surfaceId } from "../cruiser/materials";
import type { FalconParameters } from "./parameters";
import type { Paint } from "./skin";

/** Part identity is independent of detail and of the paint assigned at a particular site. */
export const parts = {
  hull: "SaucerHull",
  portMandible: "FreightMandible",
  starboardMandible: "FreightMandible",
  docks: "DockingCollars",
  cockpit: "OffsetCockpit",
  dish: "SensorDish",
  engines: "DriveBank",
} as const;
export type Part = keyof typeof parts;
const id = (name: string) => starKey("mf-" + name);
const stock = {
  shell: { rgb: 0xafa798, metallic: 0.17, roughness: 0.66 },
  ceramic: { rgb: 0xd3c9b8, metallic: 0.09, roughness: 0.69 },
  pale: { rgb: 0xc4bbab, metallic: 0.15, roughness: 0.66 },
  dusk: { rgb: 0x9e9486, metallic: 0.21, roughness: 0.67 },
  ash: { rgb: 0x827c74, metallic: 0.26, roughness: 0.62 },
  slate: { rgb: 0x6f6b64, metallic: 0.32, roughness: 0.59 },
  steel: { rgb: 0x4b4947, metallic: 0.42, roughness: 0.52 },
  trench: { rgb: 0x302d2a, metallic: 0.28, roughness: 0.71 },
  carbon: { rgb: 0x161619, metallic: 0.13, roughness: 0.8 },
  gold: { rgb: 0xad965d, metallic: 0.25, roughness: 0.63 },
  glass: { rgb: 0x23354c, metallic: 0.24, roughness: 0.4 },
  window: { rgb: 0xffcd89, roughness: 0.37, emission: 1.29 },
  signal: { rgb: 0xff5828, roughness: 0.35, emission: 1.4 },
  ion: { rgb: 0x78e8f8, roughness: 0.32, emission: 1.45 },
  core: { rgb: 0x85faff, roughness: 0.27, emission: 1.68 },
} satisfies Record<Exclude<Paint, "stripe" | "faded">, GalleryFinish>;
const enamel = {
  classic: [0x92412b, 0xb96748],
  blue: [0x28577f, 0x4477a0],
  graphite: [0x383d46, 0x59606d],
} satisfies Record<FalconParameters["livery"], [number, number]>;
const swatches: Record<string, GalleryFinish> = { ...stock };
for (const [name, [base, faded]] of Object.entries(enamel)) {
  swatches[name] = { rgb: base, metallic: 0.16, roughness: 0.63 };
  swatches[name + "-faded"] = { rgb: faded, metallic: 0.12, roughness: 0.74 };
}
export const extraSymbols: readonly SymbolDefinition[] = [
  { id: starKey("lateralDock"), kind: "value", label: "Lateral dock" },
  ...Array.from(new Set(Object.values(parts)))
    .filter((v) => v !== "DriveBank")
    .map((label): SymbolDefinition => ({ id: starKey(label), kind: "type", label })),
  ...Object.keys(swatches).map(
    (name): SymbolDefinition => ({ id: id(name), kind: "value", label: name }),
  ),
];

/** @param engineGlow - Drive emission in percent. @param weathering - Local panel wear in percent.
 * @returns PBR finishes shared across assemblies. A light freighter's plates
 * use a smaller physical pitch than capital-ship armour at the same wear level.
 */
export function finishes(
  engineGlow: number,
  weathering: number,
): Readonly<Record<string, GalleryFinish>> {
  return Object.fromEntries(
    Object.entries(swatches).map(([key, s]) => {
      if (key === "core" || key === "ion")
        return [id(key), { ...s, emission: ((s.emission ?? 0) * engineGlow) / 100 }];
      if (key === "glass" || s.emission) return [id(key), s];
      return [id(key), { ...s, weathering: weathering / 100, weatheringScale: 16 }];
    }),
  );
}

/** @param p - Admitted appearance. @returns Stable slot IDs, including versions hidden at lower detail. */
export function slots(p: FalconParameters): SurfaceSlot[] {
  const roles: Paint[] = [...(Object.keys(stock) as (keyof typeof stock)[]), "stripe", "faded"];
  return (Object.keys(parts) as Part[]).flatMap((part) =>
    roles.map((paint): SurfaceSlot => {
      const lit = paint === "window" || paint === "signal";
      const tone =
        paint === "stripe"
          ? p.livery
          : paint === "faded"
            ? p.livery + "-faded"
            : lit && !p.runningLights
              ? "glass"
              : paint;
      return {
        id: surfaceId(part, paint),
        part: parseLocalId(part, ""),
        appearance: id(tone),
        substance: starKey(
          lit || paint === "glass" || paint === "ion" || paint === "core" ? "lens" : "alloy",
        ),
        optical: { kind: "opaque" },
      };
    }),
  );
}
