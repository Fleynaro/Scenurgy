import type { SurfaceSlot } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { parseLocalId } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../ships/cruiser/identity";
import { parts, surfaceId } from "../ships/cruiser/materials";
import type { Part } from "../ships/cruiser/materials";

import type { Paint } from "./paint";

/** @param namespace - Stable appearance prefix, independent of the material values.
 * @param paintwork - Physical finishes and lamps for this edition.
 * @param lacquer - Per-scheme base and worn enamel colours.
 * @returns Matching catalog definitions, PBR previews and prepared bindings.
 */
export function hullFinishes(
  namespace: string,
  paintwork: Readonly<Record<Exclude<Paint, "stripe" | "faded"> | "glass", GalleryFinish>>,
  lacquer: Readonly<Record<string, readonly [number, number]>>,
) {
  const prefix = (id: string) => starKey(namespace + id);
  const swatches: Record<string, GalleryFinish> = { ...paintwork };
  for (const [name, [base, faded]] of Object.entries(lacquer)) {
    swatches[name] = { rgb: base, roughness: 0.58, metallic: 0.14 };
    swatches[name + "-faded"] = { rgb: faded, roughness: 0.7, metallic: 0.1 };
  }
  const extraSymbols: readonly SymbolDefinition[] = Object.keys(swatches).map((name) => ({
    id: prefix(name),
    kind: "value",
    label: name,
  }));

  /** @param name - Paint recipe, including arbitrary user livery swatches.
   * @returns The *outermost* treatment, not the load-bearing alloy behind
   * it. Newly mixed lacquers and their worn variants also belong to enamel.
   * Reuse existing panel courses, never stamp another panel grid on top. */
  function skin(name: string) {
    if (name === "ceramic") return "ceramic";
    if (name === "steel" || name === "gold" || name === "trench") return "metal";
    return "enamel";
  }

  /** @param engineGlow - Percentage of the maximum luminous exit power.
   * @param density - Detail amount also controls wear on non-luminous metal.
   * @returns PBR swatches local to a preview, with independent navigation and engine circuits.
   */
  function finishes(engineGlow: number, density = 85): Readonly<Record<string, GalleryFinish>> {
    return Object.fromEntries(
      Object.entries(swatches).map(([name, value]) => [
        prefix(name),
        name === "core" || name === "ion"
          ? { ...value, emission: ((value.emission ?? 0) * engineGlow) / 100 }
          : value.emission || name === "glass"
            ? value
            : {
                ...value,
                weathering: 0.12 + density * 0.0086,
                weatheringScale: 1,
                stock: skin(name),
                stockStrength: 0.34 + 0.58 * value.roughness,
              },
      ]),
    );
  }

  /** @param p - Complete recipe. @returns Stable cross-LOD part and finish bindings.
   * A surface role that becomes invisible on a closed door or a distant deck
   * keeps its identity in the prepared asset for the next rebuild.
   */
  function slots(p: { livery: string; runningLights: boolean }): SurfaceSlot[] {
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

  return { extraSymbols, finishes, slots };
}
