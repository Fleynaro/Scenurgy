import { flightStudy } from "../study";
import { mainHangarBackdrop } from "../../invisible-hand/main-hangar/gallery";
import { checkedGalleryValues, type GalleryBuilder, type GalleryMesh } from "@scenurgy/asset-sdk";
import {
  planVenatorHangar,
  galleryRecipe,
  hangarFields,
  type Berth,
  type HangarEdits,
  type HangarLod,
} from "./plan";
import { HangarStock } from "./plating";
import { crewWall, flightGate, repairBays } from "./bulkheads";
import { deckhead, apron } from "./deck";

export { planVenatorHangar, type HangarEdits, type HangarLod, type HangarPlan } from "./plan";
export { hangarBudget } from "./plating";

/** Inspection-only cut. Do not destructively edit the SDK packet or identify
 * parts by material: the same alloy batch includes visible and hidden ranges. */
function survey(m: GalleryMesh): GalleryMesh[] {
  const ranges = m.surfaces?.filter((r) => !/^(?:roof|starboard)(?:\.|$)/u.test(r.part));
  if (!ranges?.length) return [];
  if (ranges.length === m.surfaces?.length) return [m];
  const indices = new Uint16Array(ranges.reduce((n, r) => n + r.indexCount, 0));
  let next = 0;
  const surfaces = ranges.map((r) => {
    const firstIndex = next;
    indices.set(m.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount), firstIndex);
    next += r.indexCount;
    return { ...r, firstIndex };
  });
  return [{ ...m, indices, surfaces }];
}

/** @param berth - Physical orientation (dorsal trench or side mouth).
 * @param lod - Only the selected stock is allocated.
 * @param edits - Dimensioned shell and independent finish inputs.
 * @returns A full LevelOccurrence, separate intact and optional survey draws,
 * actual physical data and the socket used by a sibling layout builder. */
async function build(berth: Berth, lod: HangarLod, edits: HangarEdits) {
  const p = planVenatorHangar(berth, { ...edits, lod }),
    w = new HangarStock(p, lod);
  const complete = w.pour(() => {
    apron(w);
    repairBays(w);
    crewWall(w, -1);
    if (p.main) crewWall(w, 1);
    else flightGate(w);
    deckhead(w);
  });
  const sealed = await w.seal(complete);
  return {
    ...p,
    plan: p,
    ...sealed,
    complete,
    meshes: p.c.cutaway ? complete.flatMap(survey) : complete,
  };
}
/** Full-length dorsal flight trench. Raw module defaults to hull-owned leaves. */
export const buildVenatorMainHangar = (lod: HangarLod = 0, edits: HangarEdits = {}) =>
  build("main", lod, edits);
/** Auxiliary starboard bay, authored with its flight portal at local +Z. */
export const buildVenatorAftHangar = (lod: HangarLod = 0, edits: HangarEdits = {}) =>
  build("aft", lod, edits);

type Example = readonly [string, string, HangarEdits];
const examples: Record<Berth, readonly Example[]> = {
  main: [
    [
      "Open dorsal trench",
      "Long central lane, paired aprons, exposed workbays and retracted red shutters.",
      { shutters: true },
    ],
    [
      "Restricted aperture",
      "Two static red leaves over a short, amber-lit flight deck.",
      {
        shutters: true,
        opening: 0.37,
        length: 208,
        bays: 9,
        pads: 6,
        line: 0xffc480,
        doorShift: 0.14,
        paint: 0x8e7973,
      },
    ],
    [
      "Sealed cross-section",
      "Inspect the crew transfer and angled bay reveals from the side.",
      { shutters: true, opening: 0, length: 112, bays: 6, pads: 4, rake: 0.18, cutaway: true },
    ],
  ],
  aft: [
    ["Auxiliary flight bay", "Two sloped landing aprons facing the starboard atmosphere gate.", {}],
    [
      "Lateral repair berth",
      "Four apron stations, broad pressure transfer and clear flight mouth.",
      {
        width: 58,
        length: 98,
        bays: 6,
        pads: 2,
        paired: true,
        atmosphere: false,
        doorWidth: 4.8,
        doorShift: -0.15,
        line: 0x92dcff,
        lamp: 0xc1f3ff,
      },
    ],
    [
      "Inspection cut",
      "Exposed side bays and single flat apron, no force field.",
      { pads: 1, padRise: 0, cutaway: true, atmosphere: false, bays: 3 },
    ],
  ],
};
/** Independent Gallery cards are ordinary validated recipes for the same
 * production builders; no craft, personnel or scene lighting is generated. */
function card(berth: Berth, name: string): GalleryBuilder {
  const fields = hangarFields(berth);
  return {
    id: "venator-" + berth + "-hangar",
    name: "Venator · " + name,
    category: "Levels",
    description:
      "Adjust the flight opening, crew threshold, lane markings, side recesses and working lights.",
    tags: ["Star Wars", "Venator", "Hangar", "Flight deck", "Republic"],
    heavy: true,
    presetSheet: {
      url:
        berth === "main"
          ? new URL("./main-presets.jpg", import.meta.url).href
          : new URL("./aft-presets.jpg", import.meta.url).href,
      columns: 3,
      aspect: 16 / 9,
    },
    fields,
    presets: examples[berth].map(([name, description, edits]) => ({
      name,
      description,
      values: galleryRecipe(berth, edits),
    })),
    async build(values) {
      const c = checkedGalleryValues({ fields }, values) as HangarEdits;
      const { meshes, facts, plan } = await build(berth, c.lod as HangarLod, c);
      const stage = flightStudy(plan);
      // The survey shows the underside. The studio ground and a directional
      // sky card would both occlude part of this orbit. Neither is ship geometry.
      if (c.cutaway) return { stage, presentation: "space", meshes, facts };
      if (berth === "main") return { stage, meshes, facts };
      const sky = mainHangarBackdrop(c.lod as HangarLod, c.seed);
      // The existing preview chart looks toward −Z. Turn it outward to the +Z gate.
      for (let k = 0; k < sky.positions.length; k += 3) {
        sky.positions[k] = -(sky.positions[k] ?? 0);
        sky.positions[k + 2] = -(sky.positions[k + 2] ?? 0);
      }
      return { stage, presentation: "space", meshes: [...meshes, sky], facts };
    },
  };
}
export const venatorHangarCards = [card("main", "Main hangar"), card("aft", "Aft hangar")];
