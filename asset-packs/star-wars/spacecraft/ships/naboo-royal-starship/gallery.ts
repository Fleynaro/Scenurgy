import type { GalleryBuilder, GalleryEmissionControl } from "@scenurgy/asset-sdk";
import { levels } from "../../shared/carrier-gallery";
import { royalDefaults, royalFields } from "./parameters";
import { royalFinishes } from "./assembly";
import { decodeRoyalParameters } from "./parameters";
import { linkNabooRoyalStarship } from "./builder";
import { paint } from "./identity";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";

const parked = { ...royalDefaults, lod: "near" } as const;
/** Inspection examples only. No switch on preset identity reaches fabrication. */
export default {
  id: "naboo-royal-starship",
  name: "Naboo Royal Starship",
  description:
    "J-type 327 Nubian royal yacht. Shape the chrome shell, flight deck, nacelles and landing gear.",
  category: "Vehicles",
  tags: ["Star Wars", "Naboo", "Royal Starship", "J-type 327 Nubian", "Theed"],
  featured: true,
  fields: [
    ...royalFields,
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
      name: "Theed · Royal hangar",
      description:
        "76 m polished royal yacht on its skids, with the starboard sill ready for a stair.",
      values: parked,
    },
    {
      name: "Departure",
      description: "Clean flight silhouette, exposed silver contours and blue position lights.",
      values: {
        ...parked,
        landingGear: false,
        boarding: false,
        runningLights: true,
        polish: 100,
        panelSeams: false,
        windowColor: 0x172437,
      },
    },
    {
      name: "Ceremonial trim",
      description: "Warm silver plates, champagne collars, a wide cockpit and a lower nose.",
      values: {
        ...parked,
        polish: 84,
        hullColor: 0xe7dec8,
        trimColor: 0xc89b43,
        bowLift: -0.7,
        bridgeWidth: 108,
        panes: 9,
        visor: 132,
      },
    },
    {
      name: "Service berth",
      description: "Scuffed finish, tighter stance, raised bow and narrow windscreen.",
      values: {
        ...parked,
        polish: 35,
        wear: 63,
        length: 63,
        beam: 91,
        bowLift: 0.9,
        visor: 87,
        panes: 5,
        stance: 85,
      },
    },
  ],
  /** @param values - Gallery assignment. @returns Validated output from the linked worker operation. */
  async build(values) {
    const { lod, ...params } = values;
    const p = decodeRoyalParameters(params);
    const { starWarsManifest } = await import("../../../worker-assets");
    const model = await buildGalleryProvider(
      starWarsManifest,
      linkNabooRoyalStarship,
      p,
      levels.findIndex((v) => v.value === lod),
      327,
      royalFinishes(p),
      {
        min: [-30, 0, -50],
        max: [30, 16, 50],
      },
    );
    const power: GalleryEmissionControl = {
      kind: "emission", id: "power", path: ["engines"], label: "Engine power",
      durationTicks: 40, initial: 0.16, coldReflectance: 0.065,
      parts: ["port.pod.drive", "starboard.pod.drive"],
      ratings: [{ material: paint("light"), emission: 2.6, rgb: p.lightColor }],
    };
    return { ...model, emissionControls: [...(model.emissionControls ?? []), power] };
  },
} satisfies GalleryBuilder;
