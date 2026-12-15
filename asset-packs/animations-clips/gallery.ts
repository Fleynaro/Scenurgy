import type { GalleryBuilder, GalleryValues } from "@scenurgy/asset-sdk";
import { clipCatalog } from "./catalog.generated";
import { stageProp, usesStageProp } from "./stage-prop";
import { captureSoles } from "./sole";

const card: GalleryBuilder = {
  id: "human-clips",
  name: "Human · Imported Motion",
  category: "Animations",
  description:
    "Original ACCAD motion capture and Quaternius game clips on the clothed Studio human. Separate from procedural motion.",
  tags: ["Motion capture", "Animation", "Human", "ACCAD", "Quaternius", "Анимации"],
  rigged: true,
  heavy: true,
  featured: true,
  fields: [
    {
      key: "clip",
      label: "Motion clip",
      group: "Animation",
      kind: "select",
      options: clipCatalog.map(({ id, label, source }) => ({
        value: id,
        label: label + " · " + (source === "accad" ? "mocap" : "authored"),
      })),
    },
    {
      key: "lod",
      label: "Geometry detail",
      group: "Actor",
      kind: "select",
      options: [
        { value: "near", label: "Near" },
        { value: "mid", label: "Mid" },
        { value: "far", label: "Far" },
      ],
    },
    {
      key: "femininity",
      label: "Body profile",
      group: "Actor",
      kind: "range",
      min: 0,
      max: 1,
      step: 0.01,
    },
    {
      key: "height",
      label: "Height",
      group: "Actor",
      kind: "range",
      min: 1.45,
      max: 2.05,
      step: 0.01,
      unit: "m",
    },
    {
      key: "fat",
      label: "Body fat",
      group: "Actor",
      kind: "range",
      min: 0,
      max: 1,
      step: 0.01,
    },
    {
      key: "muscle",
      label: "Muscle",
      group: "Actor",
      kind: "range",
      min: 0,
      max: 1,
      step: 0.01,
    },
    {
      key: "travel",
      label: "Preview captured travel (one cycle)",
      group: "Animation",
      kind: "toggle",
      help: "Only for studying a finite captured path. Leave off to compare clips in place.",
    },
  ],
  presets: [
    {
      name: "Captured walk",
      description: "Captured right-foot phase, in place.",
      values: values("walk"),
    },
    {
      name: "Captured run",
      description: "Captured run on a taller actor.",
      values: values("run", 0.15, 1.93, 0.16, 0.6),
    },
    {
      name: "Running leap",
      description: "Actual capture: approach, jump, then walk away.",
      values: values("running-leap", 0.74, 1.68, 0.4, 0.35),
    },
    {
      name: "Walking corner",
      description: "Captured turn, with the root path available in preview.",
      values: values("walk-left", 0.85, 1.72, 0.35, 0.42),
    },
    {
      name: "Seated talking",
      description: "Authored game clip on a broader actor.",
      values: values("talk-seated", 0.1, 1.75, 0.76, 0.3),
    },
  ],
  async build(values) {
    // The gallery worker can enumerate this card without fetching source
    // samples or constructing a human. Only this selected clip crosses to UI.
    const [
      { buildGalleryProvider },
      { linkNative },
      { parameters, palette },
      { retargetImported },
    ] = await Promise.all([
      import("@scenurgy/asset-sdk/gallery-provider"),
      import("@scenurgy/characters-pack/studio-native"),
      import("@scenurgy/characters-pack"),
      import("./retarget"),
    ]);
    const level = ["near", "mid", "far"].indexOf(String(values.lod));
    if (level < 0) throw new RangeError("Unknown Studio geometry detail");
    const p = parameters({
      femininity: values.femininity,
      height: values.height,
      fat: values.fat,
      muscle: values.muscle,
      top: "tee",
      bottom: "jeans",
      hair: "crop",
      topColor: 0x3f697e,
      bottomColor: 0x263341,
    });
    const model = await buildGalleryProvider(
      { namespace: "characters", version: "0.0.1" },
      linkNative,
      p,
      level,
      1,
      palette(p, level),
    );
    if (!model.rig) throw new RangeError("Studio humanoid model has no skeleton");
    const motion = await retargetImported(model.rig, String(values.clip), {
      travel: values.travel ? "preview" : "in-place",
      ground: captureSoles(model.rig, model.meshes),
    });
    return {
      ...model,
      ...(usesStageProp(motion.descriptor.id)
        ? { meshes: [...model.meshes, ...stageProp(model.rig)] }
        : {}),
      rig: { ...model.rig, clips: [motion.clip] },
    };
  },
};

function values(
  clip: string,
  femininity = 0.16,
  height = 1.78,
  fat = 0.34,
  muscle = 0.42,
): GalleryValues {
  return { clip, lod: "near", femininity, height, fat, muscle, travel: false };
}

export default [card] as const;
