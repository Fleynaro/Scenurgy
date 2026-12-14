import type { GalleryBuilder, InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import type { Controls, PropModel } from "../../shared/contract";
import type { Detail } from "../../shared/stock";
import { buildProp } from "../../shared/mount";
import { linkProp } from "../../shared/provider";
import { compound } from "../hangar-equipment/stock";
import { hatch } from "./hatch";
import { escapePodJoint } from "./mechanism";
import { interior } from "./interior";
import { podKinds, podProvider, podType, type PodKind } from "./identity";
import { podSettings, type EscapePodControls, type EscapePodInteriorControls } from "./settings";
import { podMount } from "./stock";

export { podMount, cabinZ } from "./stock";
export { threshold as escapePodThreshold } from "./interior";
export { podKinds, podType, podProvider, escapePodSymbols, type PodKind } from "./identity";
export type { EscapePodControls, EscapePodInteriorControls } from "./settings";

type Example = readonly [string, string, Controls];
const models: Record<
  PodKind,
  PropModel &
    Pick<ReturnType<typeof podSettings>, "fields"> & {
      name: string;
      description: string;
      examples: readonly Example[];
      sheet: string;
    }
> = {
  "escape-pod-hatch": {
    kind: "escape-pod-hatch",
    ...podSettings(true),
    name: "Invisible Hand · Escape pod hatch",
    description:
      "Round escape hatch with opposed sliding leaves, a door cassette and optional pod cabin. Explicit physical poses, not an automatic door.",
    examples: [
      ["Docked", "Closed leaves and a yellow locating arc.", {}],
      [
        "Half stroke",
        "A narrow opening; the leaves still block both sides.",
        { openFraction: 0.5 },
      ],
      ["Boarding", "Open to the ribbed cabin beyond the raised sill.", { openFraction: 1 }],
      [
        "Bare socket",
        "Wider isolated cassette, exposed rear mount; no cabin.",
        {
          diameter: 1.88,
          withCapsule: false,
          openFraction: 1,
          marker: 0xfc7136,
          markerArc: 130,
          lipWidth: 0.14,
          bracketCount: 5,
        },
      ],
    ],
    sheet: new URL("./examples.jpg", import.meta.url).href,
    design: (p) => hatch(p as EscapePodControls),
  },
  "escape-pod-interior": {
    kind: "escape-pod-interior",
    ...podSettings(false),
    name: "Invisible Hand · Escape pod interior",
    description:
      "An open boarding tube with a solid rear wall, continuous deck, optional frames and paired light strips.",
    examples: [
      ["Boarding tube", "Standard cabin with a ten-centimetre inset walking chord.", {}],
      [
        "Short liner",
        "A compact smooth liner with a single warm luminaire pair.",
        {
          diameter: 1.38,
          depth: 0.96,
          ribCount: 0,
          lightPairs: 1,
          lamp: 0xffc270,
          shell: 0x916547,
        },
      ],
      [
        "Long cabin",
        "A deeper ribbed tube with cooler light strips.",
        {
          diameter: 1.89,
          depth: 3.2,
          ribCount: 7,
          lightPairs: 5,
          lightSpread: 1.1,
          lamp: 0x47faff,
          trim: 0x697c88,
        },
      ],
    ],
    sheet: new URL("./interior/examples.jpg", import.meta.url).href,
    design: (p) => interior(p as EscapePodInteriorControls),
  },
};
function build(kind: PodKind, lod: Detail, edits: Controls) {
  const visual = buildProp(models[kind], podMount(kind), lod, edits);
  // Triangles from the SDK's real compound, not the occupied AABB.
  return {
    ...visual,
    contact: compound(visual.construction, { position: [0, 0, 0], rotation: [0, 0, 0, 1] }),
  };
}
/** Wall centre at the origin, Y up, +Z into the aisle. Measured in metres. */
export function buildEscapePodHatch(lod: Detail = 0, edits: Partial<EscapePodControls> = {}) {
  return build("escape-pod-hatch", lod, edits);
}
/** The independent mating face is at local Z=0, facing the gallery. */
export function buildEscapePodInterior(
  lod: Detail = 0,
  edits: Partial<EscapePodInteriorControls> = {},
) {
  return build("escape-pod-interior", lod, edits);
}
export function linkEscapePod(pin: PackPin, kind: PodKind): InstalledProvider {
  return linkProp(pin, models[kind], podProvider(kind), podType(kind), "escapePod");
}
export const linkEscapePodProviders = (pin: PackPin) => podKinds.map((k) => linkEscapePod(pin, k));
const modes = ["near", "mid", "far"] as const;
export function escapePodCards(manifest: {
  readonly namespace: string;
  readonly version: string;
}): GalleryBuilder[] {
  return podKinds.map((kind): GalleryBuilder => {
    const model = models[kind];
    return {
      id: "invisible-hand-" + kind,
      name: model.name,
      description: model.description,
      category: "Props",
      tags: ["Star Wars", "Invisible Hand", "Escape pod", kind],
      fields: [
        {
          key: "lod",
          kind: "select",
          group: "Representation",
          label: "Geometry detail",
          options: modes.map((value) => ({ value, label: value })),
        },
        ...model.fields,
      ],
      presets: model.examples.map(([name, description, patch]) => ({
        name,
        description,
        values: { ...model.settings(patch, true), lod: "near" },
      })),
      presetSheet: { url: model.sheet, columns: model.examples.length, aspect: 1.25 },
      async build({ lod, ...raw }) {
        const level = modes.findIndex((x) => x === lod);
        if (level < 0) throw RangeError("Unknown pod detail");
        const p = model.settings(raw);
        const { buildGalleryProvider, galleryArticulation } = await import(
          "@scenurgy/asset-sdk/gallery-provider"
        );
        const pod = p as EscapePodControls;
        const articulation =
          kind === "escape-pod-hatch"
            ? galleryArticulation([escapePodJoint(pod.diameter, pod.openFraction)])
            : undefined;
        const result = await buildGalleryProvider(
          manifest,
          (pin) => linkEscapePod(pin, kind),
          p,
          level,
          1,
          model.finishes(p),
          { min: [-5, -5, -5], max: [5, 5, 5] },
          "standard",
          (construction) => articulation?.capture(construction),
        );
        return articulation ? articulation.publish(result) : result;
      },
    };
  });
}
