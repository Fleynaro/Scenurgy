import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { linkEta2 } from "./builder";
import { eta2Anakin, eta2ObiWan, eta2Fields, decodeEta2Parameters } from "./parameters";
import { finishes } from "./preview";

/** A preset is a sparse art direction decision, never a different shape compiler. */
export const eta2Gallery = {
  id: "eta-2-jedi-starfighter",
  name: "Eta-2 Jedi Starfighter",
  description:
    "Eta-2 Actis-class light interceptor. Change enamel, canopy, split radiators, service socket and deck supports.",
  category: "Vehicles",
  tags: [
    "Star Wars",
    "Eta-2",
    "Actis",
    "Jedi Interceptor",
    "Anakin Skywalker",
    "Obi-Wan Kenobi",
    "Invisible Hand",
  ],
  featured: true,
  fields: [
    ...eta2Fields,
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      group: "Representation",
      options: levels,
    },
  ],
  presets: [
    {
      name: "Anakin Skywalker · Yellow",
      description: "Yellow enamel, blue socket trim, folded wings and closed canopy.",
      values: { ...eta2Anakin, lod: "near" },
    },
    {
      name: "Obi-Wan Kenobi · Red",
      description: "Deep red markings, cool grey foils and a smoked canopy.",
      values: { ...eta2ObiWan, lod: "near" },
    },
    {
      name: "Invisible Hand · Open",
      description:
        "Red parked airframe with empty service socket, raised canopy and exposed pilot seat.",
      values: { ...eta2ObiWan, cover: false, canopy: 62, lod: "near" },
    },
    {
      name: "Coruscant · Deployed",
      description: "Extended heat radiators, illuminated exhaust recesses and no landing feet.",
      values: {
        ...eta2Anakin,
        gear: false,
        upperFoils: 81,
        lowerFoils: 81,
        exhaust: 91,
        opacity: 43,
        lod: "near",
      },
    },
    {
      name: "Refit · Split pose",
      description:
        "Bare silver crown, asymmetric foils, opposite socket and a half-open windscreen.",
      values: {
        ...eta2Anakin,
        paintColor: 0x1c636a,
        foilColor: 0x93c1af,
        canopy: 31,
        portSocket: false,
        bands: 0,
        upperFoils: 66,
        lowerFoils: 12,
        wear: 8,
        polish: 95,
        insignia: false,
        lod: "near",
      },
    },
  ],
  /** @param values - Inspector patch. @returns The pinned production provider, including replay validation. */
  async build(values) {
    const { lod, ...params } = values,
      p = decodeEta2Parameters(params);
    const { starWarsManifest } = await import("../../../worker-assets");
    return buildGalleryProvider(
      starWarsManifest,
      linkEta2,
      p,
      levels.findIndex((v) => v.value === lod),
      202,
      finishes(p),
      { min: [-3.2, 0, -3.3], max: [3.2, 4, 3.3] },
    );
  },
} satisfies GalleryBuilder;
