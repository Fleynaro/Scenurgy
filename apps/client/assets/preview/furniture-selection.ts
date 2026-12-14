import gallery from "@scenurgy/furniture-pack/gallery";
import type { AssetPreviewChoice } from "./asset-preview-protocol";

/** @param choice - A bounded Studio choice.
 * @returns The same public example and numeric recipe as Models, without the
 * separate representation control: the provider receives the selected level. */
export function furnitureSelection(choice: Pick<AssetPreviewChoice, "object" | "preset">) {
  const card = gallery.find((item) => item.id === choice.object);
  const preset = card?.presets[choice.preset];
  if (!card || !preset) throw new RangeError("Missing Studio furniture example");
  const params = { ...preset.values };
  delete params.lod;
  return { card, preset, params };
}
