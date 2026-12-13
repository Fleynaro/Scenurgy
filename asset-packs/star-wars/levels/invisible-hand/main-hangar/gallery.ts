import { checkedGalleryValues, type GalleryBuilder, type GalleryPreset } from "@scenurgy/asset-sdk";
import {
  mainHangarFields,
  recipe,
  type MainKind,
  type MainEdits,
  type HangarLod,
} from "./controls";
import { buildMainHangar, buildMainHangarPart } from "./assembly";
import { starfieldCard as mainHangarBackdrop } from "../../shared/preview-sky";

export { mainHangarBackdrop };

type Variant = readonly [string, string, MainEdits];
const examples: Record<MainKind, readonly Variant[]> = {
  room: [
    [
      "Open flight deck",
      "Six marked landing pads, open crew transfers and a blue atmosphere curtain.",
      {},
    ],
    [
      "Sealed maintenance shift",
      "Four square exits, shutter engaged, exposed crossbeams and low work lighting.",
      {
        flightClosed: true,
        doorCount: 2,
        profile: "square",
        width: 73,
        depth: 95,
        bays: 9,
        gain: 0.74,
        paint: 0x797c83,
        beamPairs: 3,
      },
    ],
    [
      "Inspection gallery",
      "Peel away one wall and the ceiling; adjust the same joints and markings.",
      { cutaway: true, spaceView: false },
    ],
    [
      "Narrow tender bay",
      "Warm, asymmetric side access and blank mechanical covers, one set of rail seats.",
      {
        port: false,
        width: 51,
        depth: 56,
        height: 18.4,
        bays: 5,
        beamPairs: 1,
        profile: "round",
        doorShift: 0.09,
        aperture: 0.76,
        head: 0.55,
        paint: 0x9d9280,
        soffit: 0x46443b,
        signal: 0xadd2f4,
        roofPanels: 9,
        covers: 0,
      },
    ],
  ],
  gate: [
    ["Blue flight mouth", "Broad open chamfer and translucent atmospheric screen.", {}],
    [
      "Closed pressure wall",
      "Solid eight-section shutter with narrower aperture.",
      { flightClosed: true, width: 49, head: 0.54, aperture: 0.8, leaves: 8, bevel: 0.2 },
    ],
    [
      "Clear flight gate",
      "Only the illuminated guide rim remains.",
      { atmosphere: false, spaceView: false, bevel: 0.056, line: 0xf9bb8a },
    ],
  ],
  wall: [
    ["Crew connection", "One actual chamfered crew doorway with upper service plate.", {}],
    [
      "Closed service hatch",
      "A sealed secondary leaf with sloping shoes, amber lamps and louvres.",
      { bayAt: 0.29, covers: 2 },
    ],
    [
      "Tall vault",
      "A high vaulted transfer with a contrasting pair of merlons.",
      {
        doorHeight: 5.65,
        doorWidth: 4.9,
        profile: "vault",
        paint: 0x80776e,
        frame: 0x514738,
        depth: 90,
        bays: 5,
        covers: 4,
      },
    ],
  ],
  truss: [
    ["Carrier ceiling", "Twin crane rails and four bright transverse carrier plates.", {}],
    [
      "Deep rail hall",
      "Three crossbeam pairs, separated tracks, narrow rail profile.",
      {
        depth: 96,
        width: 79,
        beamPairs: 3,
        track: 0.32,
        spots: 5,
        roofPanels: 17,
        soffit: 0x5c554a,
        girder: 2.1,
      },
    ],
  ],
};
// Same-order contact sheets are presentation only. In particular, no
// thumbnail is sampled when constructing a wall, an aperture or its sky.
const previews = {
  room: new URL("./presets.jpg", import.meta.url).href,
  wall: new URL("./wall-bay/presets.jpg", import.meta.url).href,
  gate: new URL("./flight-gate/presets.jpg", import.meta.url).href,
  truss: new URL("./roof-truss/presets.jpg", import.meta.url).href,
};
function card(kind: MainKind, suffix: string, name: string, description: string): GalleryBuilder {
  const fields = mainHangarFields(kind),
    presets = examples[kind].map<GalleryPreset>((args) => recipe(kind, ...args));
  return {
    id: "invisible-hand-main-hangar" + suffix,
    name: "Invisible Hand · " + name,
    description,
    category: "Levels",
    tags: ["Star Wars", "Invisible Hand", "Hangar", "Assembly", "Architecture"],
    heavy: kind === "room",
    presetSheet: {
      url: previews[kind],
      columns: kind === "room" ? 2 : presets.length,
      aspect: 16 / 9,
    },
    fields,
    presets,
    async build(values) {
      const c = checkedGalleryValues({ fields }, values) as MainEdits,
        lod = c.lod as HangarLod;
      const r =
        kind === "room" ? await buildMainHangar(lod, c) : await buildMainHangarPart(kind, lod, c);
      if ((kind === "gate" || kind === "room") && c.spaceView && !c.flightClosed)
        return {
          presentation: "space",
          meshes: [...r.meshes, mainHangarBackdrop(lod, c.seed)],
          facts: r.facts,
        };
      return { meshes: r.meshes, facts: r.facts };
    },
  };
}
export const mainHangarCards = [
  card(
    "room",
    "",
    "Main Hangar Shell",
    "Empty fitted hangar. Configure the crew routes, apron, rails and flight shield independently.",
  ),
  card(
    "wall",
    "-wall",
    "Hangar bulkhead bay",
    "Mountable service panel with a genuine Levels crew transfer.",
  ),
  card("gate", "-gate", "Hangar flight gate", "Open, screened or sealed air-side bulkhead."),
  card(
    "truss",
    "-truss",
    "Hangar deckhead",
    "Modular transverse carrier beams and longitudinal rails.",
  ),
] satisfies readonly GalleryBuilder[];
