import { galleryLightRig, type AssetConstruction, type GalleryModel } from "@scenurgy/asset-sdk";
import type { V } from "./section";
import { symbol } from "./controls";

/** @param p - Original lens colour and rated power. @param stock - Same-build plan.
 * @param lod - Rendered representation. @param label - Circuit name.
 * @param range - Local intensity falloff distance, in metres.
 * @param outside - A real point just outside a luminous surface, not the case origin.
 * @param circuits - One bank for a set of bands, or two for separate clock faces.
 * @returns Models switches for explicitly luminous workshop slots only. Coarse LOD
 * can remove every band; a surviving nozzle or clock bezel is never its substitute. */
export function inlays(
  p: { readonly light: number; readonly emission: number },
  stock: AssetConstruction,
  lod: number,
  label: string,
  range: number,
  outside: (centre: V) => V,
  circuits: 1 | 2 = 1,
): Pick<GalleryModel, "stage" | "lightControls"> {
  if (!p.light) return {};
  const visible = new Set(stock.lods[lod]?.exactParts);
  const material = symbol("finish.light");
  const lenses = new Set(
    stock.slots
      .filter((slot) => slot.appearance === material && visible.has(slot.part))
      .map((slot) => slot.part),
  );
  const heads = stock.parts
    .filter((part) => lenses.has(part.id))
    .map(({ id, pose }) => ({
      id,
      lens: id,
      label: circuits === 2 ? (pose.position[2] < 0 ? "Rear " : "Front ") + label : label,
      at: outside(pose.position),
      color: p.light,
      range,
      intensity: 0.3 * range * range,
      on: p.emission > 0,
      continuous: true,
      emission: p.emission || 0.75,
    }));
  if (!heads.length) return {};
  const { lights, lightControls } = galleryLightRig(heads, circuits);
  return { stage: { profile: "landscape", lights }, lightControls };
}
