import { levelView } from "../../shared/view";
import { hallStudy } from "../study";
import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryField,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { starfieldDome } from "../../shared/preview-sky";
import type { HallDetail } from "./controls";
import type { TempleHall } from "./kit/seal";
import { archiveProfile, buildJediArchives } from "./archives";
import { skylightProfile, buildTempleSkylightHall } from "./skylight";
import { processionProfile, buildTempleProcessionalHall } from "./processional";

export {
  archiveProfile,
  buildJediArchives,
  skylightProfile,
  buildTempleSkylightHall,
  processionProfile,
  buildTempleProcessionalHall,
};
export { jediHallSymbols } from "./identity";
export { hallBudget, verifyJediHall, seal as finishTempleHall, type TempleHall } from "./kit/seal";
export { type HallDetail } from "./controls";
export { Piece, Stock } from "./kit/stock";
export { arch, column, effigy, endWall, windowBay, blindDoor } from "./kit/masonry";
export { archiveStack, readingStation, memorial } from "./archives/fittings";
export { capsuleLight } from "./skylight/roof";
export { flight, sideFlights } from "./skylight/stairs";
export { pavement, standard, votive } from "./processional/ornament";

/** Do not infer a piece of Temple geography from a familiar view. These are
 * three independent, addressable Models entries, not a connected floor plan. */
function card<P extends GalleryValues>(
  id: string,
  name: string,
  description: string,
  profile: { fields: GalleryField[]; resolve: (p?: Partial<P>) => P },
  build: (lod: HallDetail, edits: Partial<P>) => Promise<TempleHall>,
  url: string,
  options: readonly (readonly [string, string, Partial<P>])[],
): GalleryBuilder {
  const fields = profile.fields;
  return {
    id,
    name,
    description,
    fields,
    category: "Levels",
    tags: ["Jedi Temple", "Coruscant", "hall", "architecture", "Levels"],
    heavy: true,
    presetSheet: { url, columns: 3, aspect: 16 / 9 },
    presets: options.map(([title, help, params]) => ({
      name: title,
      description: help,
      values: profile.resolve(params),
    })),
    async build(input, project = levelView) {
      const settings = profile.resolve(checkedGalleryValues({ fields }, input) as Partial<P>);
      const lod = settings.lod as HallDetail;
      const r = await build(lod, settings);
      // The camera backdrop is never in the contact mesh, resident budget,
      // construction or optical evidence of this room.
      const stage = hallStudy(settings);
      return project(
        settings.nightSky
          ? {
              presentation: "space",
              meshes: [...r.meshes, starfieldDome(lod, Number(settings.seed))],
              facts: r.facts,
              stage,
            }
          : { meshes: r.meshes, facts: r.facts, stage },
        r,
      );
    },
  };
}
export function jediHallCards(manifest: {
  readonly namespace: string;
  readonly version: string;
}): GalleryBuilder[] {
  if (!manifest.namespace || !manifest.version) throw RangeError("Missing Temple pack identity");
  return [
    card(
      "jedi-archives",
      "Jedi Archives",
      "Two levels of luminous data stacks, reading stations and memorials under a ribbed vault.",
      archiveProfile,
      buildJediArchives,
      new URL("./archives/presets.jpg", import.meta.url).href,
      [
        ["Jedi Archives", "Cyan records and a central reading aisle.", {}],
        [
          "Amber annex",
          "Short reading room with splayed views to warm crystal banks.",
          {
            depth: 32,
            divisions: 6,
            shelves: 10,
            spines: 26,
            desks: 2,
            memorials: 2,
            coolLight: 0xffaf58,
            floor: 0xffd6a6,
            wall: 0x6a4240,
            spokes: 9,
          },
        ],
        [
          "Silent vault",
          "Wide empty nave, sparse illumination, one lower entry.",
          {
            width: 31,
            depth: 49,
            aisle: 11,
            vaultRise: 5.8,
            desks: 0,
            lit: 0.2,
            stone: 0x405065,
            floor: 0x54606b,
            rearExit: false,
          },
        ],
      ],
    ),
    card(
      "jedi-temple-skylight-hall",
      "Jedi Temple · Skylight Hall",
      "Blue-carpeted stair hall with oval skylights, paired side terraces and a raised arcade.",
      skylightProfile,
      buildTempleSkylightHall,
      new URL("./skylight/presets.jpg", import.meta.url).href,
      [
        ["Skylight hall", "Four glazed roof openings above twin terraces.", {}],
        [
          "Copper stairs",
          "Broad compact flight with low landing and a single terrace pair.",
          {
            width: 34,
            depth: 33,
            flanks: 1,
            lights: 3,
            rise: 1.8,
            stairs: 12,
            doorPairs: 1,
            fabric: 0x8a3437,
            glass: 0x754637,
            softLight: 0xffca69,
            ribs: 2,
            effigies: 1,
          },
        ],
        [
          "High arcade",
          "A long green nave with six narrow lights and a deep proscenium.",
          {
            depth: 49,
            height: 14,
            lights: 6,
            effigies: 0,
            doorPairs: 3,
            ribs: 5,
            stairs: 20,
            rise: 2.9,
            slotRatio: 0.36,
            fabric: 0x27655d,
            gold: 0xe9deaa,
            wall: 0x7d958e,
          },
        ],
      ],
    ),
    card(
      "jedi-temple-processional-hall",
      "Jedi Temple · Processional Hall",
      "Elevated colonnade over a second passage, with draped standards, high windows and votive lamps.",
      processionProfile,
      buildTempleProcessionalHall,
      new URL("./processional/presets.jpg", import.meta.url).href,
      [
        ["Processional hall", "Marble crossing with gold-embroidered banners.", {}],
        [
          "Festival crossing",
          "Long crimson standards and a dense line of amber beacons.",
          {
            depth: 54,
            bays: 9,
            points: 6,
            fabrics: 1,
            beacons: 1,
            widthRatio: 0.57,
            drop: 0.9,
            fabric: 0x8d2833,
            stone: 0xa38561,
            coolLight: 0xffac3c,
            figures: 2,
          },
        ],
        [
          "Daylight court",
          "Pale pillars and an open view across the raised walkway.",
          {
            depth: 34,
            width: 26,
            bays: 6,
            fabrics: 0,
            beacons: 0,
            figures: 0,
            angle: 0,
            stone: 0xc4b698,
            wall: 0xa59b85,
            windowCount: 7,
            opacity: 0.2,
            gold: 0x76999c,
            nightSky: false,
          },
        ],
      ],
    ),
  ];
}
