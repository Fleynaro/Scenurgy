import {
  wearableColor,
  type GalleryField,
  type GalleryMesh,
  type GalleryValues,
  type WearableBuilder,
  type WearableFitContext,
} from "@scenurgy/asset-sdk";
import { Face } from "../../human/head/frame";
import { hairstyle } from "../../human/head/hair";
import { finish, palette } from "../../human/materials";
import { Draft } from "../../human/mesh";
import { defaults, parameters } from "../../human/parameters";
import { morphology, traitLabels, type Traits } from "../../species/traits";
import { response, scalar, swatch } from "../textile";

/** @param values - The optional public phenotype vector, not an ancestry ID.
 * @returns Whether it contains all resolved shape channels for this chart.
 * Raw mixture controls must never be passed through inheritance a second time. */
function hasChart(values: GalleryValues): values is GalleryValues & Traits {
  return Object.keys(traitLabels).every((name) => {
    const v = values[name];
    return typeof v === "number" && v >= 0 && v <= 1;
  });
}

/**
 * @param context - Live body proportions and selected fabric/headwear cut.
 * @returns The original portrait chart only. No torso, body meshes, motion
 * library or second materialization of the actor is constructed here.
 */
function fittedFace(context: WearableFitContext) {
  const { body, values } = context;
  const traits = body.traits ?? {};
  // This cut needs the head chart, not just nominal human height. Refuse
  // a foreign rig missing that data rather than fitting a hard-coded head.
  for (const field of ["headSize", "faceWidth", "faceDepth", "hair"]) {
    if (!Object.hasOwn(traits, field)) throw Error("Missing headwear measurement " + field);
  }
  const stable = Object.fromEntries(
    Object.entries(traits).filter(([name]) => Object.hasOwn(defaults, name)),
  );
  // Validate every sculpt control against its original domain. Stature is
  // already resolved by the actor and may exceed the base human input range.
  const admitted = parameters({
    ...stable,
    height: defaults.height,
    headwear: values.headwear,
    headwearColor: values.headwearColor,
    bandColor: values.bandColor,
    brimWidth: values.brimWidth,
  });
  const sculpt = { ...admitted, height: body.target.stature };
  const resolved = hasChart(traits) ? { ...sculpt, [morphology]: traits } : sculpt;
  return new Face(resolved);
}

/** The four existing tailored hats as a single optional independent cut.
 * The brim and cap share the same curved seat as the compressed hairstyle. */
export class Headwear implements WearableBuilder {
  readonly id = "characters/headwear";
  readonly name = "Fitted headwear";
  readonly category = "accessory";
  readonly description = "Cap, knitted beanie, felt fedora or field hat with a fitted hairstyle.";
  readonly tags = ["hat", "cap", "beanie", "fedora", "bucket"];
  readonly slots = ["body:headwear"];
  readonly exclusiveSlots = this.slots;
  readonly layer = "accessory";
  readonly anchors = ["head"];
  readonly coverage = ["head"];
  /** Replace only the loose locks. Horns, ears, brow and beard stay present. */
  readonly hiddenRegions = ["hair"];
  /** The original chart allows 11 sculpt mm for crown ease and cloth.
   * Reserve its nominal depth, not the projected length of an optional bill. */
  readonly clearance = 0.008;
  readonly thickness = 0.003;
  readonly fields: readonly GalleryField[] = [
    {
      kind: "select",
      key: "headwear",
      label: "Cut",
      group: "Pattern",
      options: [
        { value: "cap", label: "Baseball cap" },
        { value: "beanie", label: "Knit beanie" },
        { value: "fedora", label: "Fedora" },
        { value: "bucket", label: "Field hat" },
      ],
    },
    {
      ...response("brimWidth", "Brim width"),
      visibleWhen: [{ headwear: ["cap", "fedora", "bucket"] }],
    },
    swatch("headwearColor", "Crown and brim"),
    swatch("bandColor", "Band and button"),
    response("roughness", "Fabric roughness"),
    response("weave", "Fabric weave"),
    response("wear", "Fading"),
  ];
  readonly defaults = {
    headwear: "cap",
    brimWidth: defaults.brimWidth,
    headwearColor: defaults.headwearColor,
    bandColor: defaults.bandColor,
    roughness: 0.72,
    weave: 0.39,
    wear: 0,
  };
  readonly presets = [
    {
      name: "Watch cap",
      description: "Amber knit with folded cuff.",
      values: {
        ...this.defaults,
        headwear: "beanie",
        headwearColor: 0xc48236,
        bandColor: 0x8a491e,
        roughness: 0.91,
      },
    },
    {
      name: "Felt",
      description: "Pinched crown and a dark ribbon.",
      values: {
        ...this.defaults,
        headwear: "fedora",
        headwearColor: 0x623d32,
        bandColor: 0x20191b,
        roughness: 0.87,
      },
    },
    {
      name: "Field",
      description: "Weathered khaki canvas and a broad brim.",
      values: {
        ...this.defaults,
        headwear: "bucket",
        headwearColor: 0x6a7352,
        bandColor: 0x434b39,
        brimWidth: 0.86,
        wear: 0.24,
      },
    },
  ];

  /** @param context - One body, its palette and a fully admitted cut.
   * @returns Batches in the original bind frame. Preserve individual
   * crown, band, brim, button and hair intervals even when sharing a finish. */
  build(context: WearableFitContext): GalleryMesh[] {
    const { body, values } = context;
    const level = body.level;
    if (level !== 0 && level !== 1 && level !== 2) throw Error("Unsupported headwear detail");
    const face = fittedFace(context);
    const draft = new Draft(["hair"]);
    // All existing hair and hat parts bind rigidly to the head. A single
    // temporary joint suffices for this deferred emitter. Translate its
    // palette index below; never assume all actors order joints identically.
    const head = context.anchor("head");
    const joint = context.joint(head.joint);
    draft.joint("head", null, head.at);
    hairstyle(draft, face);
    const finishes = palette(face.p, level);
    return draft.render(level, new AbortController().signal).map((batch) => {
      const { id, positions, normals, indices, colors, mapping, skin, surfaces } = batch;
      const material = finish(id);
      const fabric = id !== "hair";
      const paint = finishes[material];
      if (!skin || !paint) throw Error("Missing headwear binding " + id);
      // Only fresh local buffers are mutated. Each first lane is the
      // temporary head with weight 1; all unused lanes remain valid zeroes.
      for (let i = 0; i < skin.indices.length; i += 4) skin.indices[i] = joint;
      const detail =
        fabric && level === 0
          ? { kind: "weave" as const, strength: scalar(values, "weave") }
          : paint.detail;
      return {
        part: fabric ? "hat" : "hair",
        surfaces: surfaces.map((range) => ({ ...range, part: range.slot })),
        material,
        color: wearableColor(paint.rgb),
        roughness: fabric ? scalar(values, "roughness") : paint.roughness,
        ...(fabric ? { weathering: scalar(values, "wear") } : {}),
        ...(detail ? { detail } : {}),
        ...(colors ? { colors } : {}),
        ...(mapping.kind === "uv0" ? { flow: mapping.uv } : {}),
        positions,
        normals,
        indices,
        skin,
      };
    });
  }
}
