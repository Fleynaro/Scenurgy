import type { GalleryBuilder, GalleryPreset } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { linkNabooN1 } from "./builder";
import { coatKey } from "./identity";
import type { Finish } from "./identity";
import {
  defaults,
  fields,
  decodeNabooN1Parameters,
  finishes,
  N1_HANGAR_FINISH,
} from "./parameters";
import type { NabooN1Controls } from "./parameters";

/** @param name - Example name. @param description - Material or shape changes.
 * @param values - Independent editable overrides. @returns A complete, standalone editor preset. */
function preset(
  name: string,
  description: string,
  values: Partial<NabooN1Controls> = {},
): GalleryPreset {
  return { name, description, values: { ...defaults, ...values, lod: "near" } };
}
/** Inspector discovery. No preset name enters the shape or material algorithms. */
export const nabooN1Gallery: GalleryBuilder = {
  id: "naboo-n1-starfighter",
  name: "Naboo N-1 Starfighter",
  category: "Vehicles",
  featured: true,
  description:
    "Polished twin nacelles, a swept chromium prow and a long central tail. Separate lacquer, trim, canopy and dome controls.",
  tags: ["Star Wars", "Naboo", "Theed", "N-1", "Starfighter", "Spacecraft"],
  fields: [
    ...fields,
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      group: "Representation",
      options: levels,
    },
  ],
  presetSheet: {
    url: new URL("./presets.jpg", import.meta.url).href,
    columns: 2,
    aspect: 644 / 506,
  },
  presets: [
    preset("Naboo gold", "Bright Naboo yellow, blue dome inlays and polished chromium."),
    preset(
      "Theed hangar",
      "Dark ochre lacquer and silvered canopy under warm hangar light.",
      N1_HANGAR_FINISH,
    ),
    preset("Pearl study", "A broader wing with a long cowling and a pale ceramic finish.", {
      span: 113,
      bodyWidth: 90,
      sweep: 30,
      cowlLength: 115,
      hullColor: 0xf1e9d8,
      bandColor: 0x98773b,
      glassColor: 0x26435b,
      wear: 1,
    }),
    preset("Cobalt study", "Swept, shorter nacelle tails and a closed blank dome mount.", {
      hullColor: 0x124471,
      chromeColor: 0xa0b8cc,
      bandColor: 0xeb9d51,
      sideTailLength: 73,
      canopyHeight: 84,
      capLength: 122,
      span: 94,
      dome: false,
      pinstripes: false,
      polish: 51,
      wear: 44,
    }),
  ],
  /** @param values - Validated draft. @returns A gallery view of the installed versioned provider. */
  async build(values) {
    const { starWarsManifest } = await import("../../../worker-assets");
    const { lod, ...rest } = values,
      p = decodeNabooN1Parameters(rest);
    const palette = finishes(p);
    const swatches = Object.fromEntries(
      (Object.keys(palette) as Finish[]).map((key) => [coatKey(key), palette[key]]),
    );
    // This design has no stochastic geometry. Its fixed seed is only the
    // provider envelope's reproducibility key, not a hidden design decision.
    return buildGalleryProvider(
      starWarsManifest,
      linkNabooN1,
      p,
      levels.findIndex((entry) => entry.value === lod),
      1,
      swatches,
    );
  },
};
export default nabooN1Gallery;
