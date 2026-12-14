import { passageStudy } from "../../transfer-corridors/study";
import { escapeGalleryDefaults } from "../controls";
import { checkedGalleryValues, type GalleryBuilder, type GalleryField } from "@scenurgy/asset-sdk";
import { galleryArticulation } from "@scenurgy/asset-sdk/gallery-provider";
import { escapePodJoint } from "../../../../props/invisible-hand/escape-pod-hatch/mechanism";
import { buildEscapePodScene, escapePodOccurrencePart } from "./index";
import { decodeHatchStates, hatchStateWireBudget } from "./plan";

const fields: readonly GalleryField[] = [
  {
    key: "bays",
    label: "Capsules per side",
    kind: "range",
    min: 1,
    max: 6,
    step: 1,
    group: "Corridor",
  },
  {
    key: "pitch",
    label: "Bay pitch (m)",
    kind: "range",
    min: 3.1,
    max: 4.2,
    step: 0.05,
    group: "Corridor",
  },
  {
    key: "defaultOpening",
    label: "Hatch opening",
    kind: "range",
    min: 0,
    max: 1,
    step: 0.05,
    group: "Hatches",
  },
  {
    key: "openings",
    label: "Individual hatch positions",
    kind: "json",
    maxBytes: hatchStateWireBudget.maxBytes,
    group: "Hatches",
    help: 'Use station IDs and fractions, e.g. {"port-1":1,"starboard-3":0.5}.',
  },
  {
    key: "bridge",
    label: "Attach to the forward bridge",
    kind: "toggle",
    group: "Access",
  },
  {
    key: "sealed",
    label: "Seal the far access door",
    kind: "toggle",
    group: "Access",
  },
  {
    key: "cutaway",
    label: "Cutaway view",
    kind: "toggle",
    group: "Inspection",
  },
  {
    key: "lod",
    label: "Detail level",
    kind: "range",
    min: 0,
    max: 2,
    step: 1,
    group: "Inspection",
  },
];

const defaults = {
  bays: 4,
  pitch: 3.1,
  defaultOpening: 0,
  openings: "{}",
  bridge: false,
  sealed: true,
  cutaway: false,
  lod: 0,
};

export const escapePodSceneGallery: GalleryBuilder = {
  id: "invisible-hand-escape-pod-access",
  category: "Levels",
  name: "Invisible Hand · Escape Pod Access",
  description:
    "An adjustable row of physical circular entrances and a verified route from the forward bridge.",
  tags: ["Star Wars", "Invisible Hand", "escape pods", "escape gallery", "Levels"],
  heavy: true,
  presetSheet: { url: new URL("./presets.jpg", import.meta.url).href, columns: 3, aspect: 16 / 9 },
  fields,
  presets: [
    {
      name: "Escape Pod Access · Standby",
      description: "The main corridor with individually addressed circular hatches left closed.",
      values: defaults,
    },
    {
      name: "Escape Pod Access · Boarding",
      description: "One open passage and a second hatch held halfway.",
      values: { ...defaults, openings: '{"port-2":1,"starboard-2":0.5}' },
    },
    {
      name: "Route from the Forward Bridge",
      description: "Cutaway of the independently assembled bridge and capsule corridor.",
      values: {
        ...defaults,
        bridge: true,
        cutaway: true,
        lod: 1,
        openings: '{"port-2":1}',
      },
    },
  ],
  async build(raw) {
    const values = checkedGalleryValues({ fields }, raw) as typeof defaults;
    const lod = values.lod;
    if (lod !== 0 && lod !== 1 && lod !== 2) throw RangeError("Invalid escape gallery detail");
    const result = await buildEscapePodScene(lod, {
      corridor: {
        bays: values.bays,
        pitch: values.pitch,
        sealed: values.sealed,
      },
      ...(values.bridge ? { bridge: true } : {}),
      defaultOpening: values.defaultOpening,
      openings: decodeHatchStates(values.openings),
      cutaway: values.cutaway,
    });
    const { width, height, lamp, gain } = escapeGalleryDefaults;
    const articulation = galleryArticulation(
      result.mounts.map(({ id, diameter, openFraction, placement }) =>
        escapePodJoint(diameter, openFraction, {
          path: ["pod." + id],
          // Mirror the actual LevelAssembly namespace, not IDs guessed from materials.
          owner: (local) => escapePodOccurrencePart(id, local),
          rotation: placement.rotation,
        }),
      ),
    );
    articulation.capture(result.construction);
    return articulation.publish({
      ...result,
      stage: passageStudy(result.run, {
        width,
        height,
        tint: lamp,
        glow: gain,
        cutaway: values.cutaway,
      }),
    });
  },
};
