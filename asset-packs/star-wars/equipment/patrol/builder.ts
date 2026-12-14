import {
  fittedShell,
  wearableColor,
  WearableMesh,
  type GalleryField,
  type GalleryMesh,
  type GalleryValues,
  type WearableBuilder,
  type WearableFitContext,
} from "@scenurgy/asset-sdk";
import { amount, paint, toggle, value, Finishes } from "./finish";
import { crestHelmet } from "./crest";
import { helmet, cuirass, belt } from "./shells";
import { bindBoots, boots, gloves, plates } from "./limbs";

const upper = ["leftUpperArm", "rightUpperArm"];
const lower = ["leftForearm", "rightForearm"];
const legs = ["leftThigh", "rightThigh", "leftShin", "rightShin"];
const feet = ["leftFoot", "rightFoot"];
const hands = ["leftHand", "rightHand"];

/** @param ctx - Verified current wearer. @param regions - Local cuts.
 * @param p - Material roles. @returns Flexible seams retaining joint weights,
 * finger motion and sparse local facial/appendage channels where applicable. */
function lining(ctx: WearableFitContext, regions: readonly string[], p: Finishes) {
  return regions.flatMap((region) =>
    fittedShell(ctx, region).map((mesh) => ({ ...mesh, ...p.lining, part: "knit." + mesh.part })),
  );
}

/** Descriptor for a detachable panel family. Missing an item never makes a
 * sibling draw it implicitly. All defaults are part of the saved definition. */
interface CutDetails {
  /** Stable suffix after the pack prefix. */ readonly key: string;
  /** Inspector title. */ readonly title: string;
  /** Belts sit on top of the sealed lower garment. */ readonly layer?: "armor" | "accessory";
  /** Canonical attachment channels. */ readonly slots: readonly string[];
  /** Anatomical fits. */ readonly regions: readonly string[];
  /** Hard surface for independent mounted accessories, if any. */
  readonly occupied?: WearableBuilder["occupied"];
  /** Explicit required attachments; limb plates default to the region socket. */ readonly anchors?: readonly string[];
  /** Opaque hidden regions when no corresponding replacement knit is needed. */ readonly mask?: readonly string[];
  /** Additional channels specific to this shape. */ readonly fields: readonly GalleryField[];
  /** Complete fine controls. */ readonly defaults: GalleryValues;
  /** Counted scratches are meaningful only on sufficiently large planar panels. */ readonly scratched?: boolean;
}

/** Connected shell with disjoint material ranges. It cannot also emit loose
 * rigid trim or invent a replacement knit behind the visible face. */
interface Membrane extends CutDetails {
  /** A closed membrane must actually enclose the unmodified anatomy. */
  readonly mask: readonly [];
  /** @param ctx - Measured wearer. @param mesh - Admitted LOD.
   * @param p - Paint set. @returns Complete, indexed skin batches. */
  partition(ctx: WearableFitContext, mesh: WearableMesh, p: Finishes): readonly GalleryMesh[];
}

/** Detachable rigid panels on a shared fitted knit. */
export interface Cut extends CutDetails {
  /** @param ctx - Measured body. @param mesh - Trim writer. @param p - Finishes.
   * @param regions - Paired limb cuts. @returns Nothing; appends to the local writer. */
  draw(ctx: WearableFitContext, mesh: WearableMesh, p: Finishes, regions: readonly string[]): void;
  /** @param ctx - Actual bind sockets. @param draws - Freshly emitted trim
   * batches, never body or shared shell buffers. @returns Nothing; only the
   * owning cut may replace its rigid default influences at articulated seams. */
  bind?(ctx: WearableFitContext, draws: readonly GalleryMesh[]): void;
}

/** One runtime instance per detachable offer. Shared livery controls apply
 * to the selected piece only, so for example a shoulder stripe can be edited
 * without repainting the breast panel. */
export class PatrolPiece implements WearableBuilder {
  readonly category = "armor";
  readonly layer: "armor" | "accessory";
  readonly maxCompression;
  readonly name;
  readonly id;
  readonly slots;
  readonly coverage;
  readonly occupied?: NonNullable<WearableBuilder["occupied"]>;
  readonly anchors;
  readonly hiddenRegions;
  readonly exclusiveSlots;
  readonly clearance = 0.001;
  readonly thickness = 0.004;
  readonly tags = ["space", "patrol", "armor", "costume", "sci-fi"];
  readonly description;
  readonly fields: readonly GalleryField[];
  readonly defaults;
  readonly presets;
  /** @param cut - Geometry, attachment channels and wearer requirements.
   * @param series - Optional collection identity and its own default finish.
   * A collection must not change the pins or defaults of an older outfit. */
  constructor(
    private readonly cut: Cut | Membrane,
    series?: {
      readonly prefix: string;
      readonly title: string;
      readonly description: string;
      readonly finish: GalleryValues;
    },
  ) {
    // Fitted knit may compress locally to preserve folds; the independent
    // rigid membrane uses full nominal depth at every support instead.
    this.maxCompression = "partition" in cut ? 0 : 0.999;
    this.id = (series?.prefix ?? "star-wars.patrol.") + cut.key;
    this.name = (series?.title ?? "Patrol") + " • " + cut.title;
    this.description =
      series?.description ??
      "Original segmented patrol costume. Separately fitted, removable and repaintable.";
    this.slots = cut.slots;
    this.layer = cut.layer ?? "armor";
    this.coverage = cut.regions;
    if (cut.occupied) this.occupied = cut.occupied;
    this.anchors = cut.anchors ?? cut.regions;
    this.exclusiveSlots = cut.slots.includes("body:eyewear") ? cut.slots : [];
    this.hiddenRegions = cut.mask ?? cut.regions;
    this.fields = [
      paint("panels", "Panel colour"),
      paint("accent", "Inlays"),
      paint("liner", "Lining"),
      amount("gloss", "Enamel gloss", 0, 100),
      amount("wear", "Weathering", 0, 100),
      ...(cut.scratched ? [amount("scratches", "Fine scratches", 0, 15, "")] : []),
      ...cut.fields,
    ];
    this.defaults = {
      panels: 0xe6ecec,
      accent: 0xc78836,
      liner: 0x1b222e,
      wear: 8,
      gloss: 69,
      ...series?.finish,
      ...(cut.scratched ? { scratches: 3 } : {}),
      ...cut.defaults,
    };
    this.presets = [
      {
        name: series?.title ?? "Polar patrol",
        description: series?.description ?? "Ivory lacquer and amber inlays",
        values: this.defaults,
      },
      {
        name: "Oxide",
        description: "Worn blue slate with red inlays",
        values: { ...this.defaults, panels: 0x506779, accent: 0xc64939, wear: 63, gloss: 27 },
      },
      {
        name: "Parade",
        description: "Clean titanium finish",
        values: {
          ...this.defaults,
          panels: 0xf6f3ea,
          accent: 0x16607e,
          gloss: 92,
          wear: 0,
          ...(cut.scratched ? { scratches: 0 } : {}),
        },
      },
    ];
  }
  /** @param ctx - Admitted fit. @returns Actual rigid panels plus flexible
   * foundations where needed, with no replacement mesh for hidden anatomy. */
  build(ctx: WearableFitContext) {
    const p = new Finishes(ctx.values, ctx.body.level),
      mesh = new WearableMesh(ctx.body.level);
    if ("partition" in this.cut) return this.cut.partition(ctx, mesh, p);
    this.cut.draw(ctx, mesh, p, this.anchors);
    const draws = mesh.build();
    this.cut.bind?.(ctx, draws);
    return [...(this.cut.mask ? [] : lining(ctx, this.coverage, p)), ...draws];
  }
}

/** Standalone fine-gauge undersuit. Keeps its own appearance even when all
 * optional plates are removed. No head or hand geometry is supplied. */
export class Undersuit implements WearableBuilder {
  /** @param id - Saved owner key. @param name - Label. @param body - Torso dye.
   * @param rib - Sleeve dye. All four defaults preserve existing patrol pins. */
  constructor(
    readonly id = "star-wars.patrol.undersuit",
    readonly name = "Patrol • flight knit",
    body = 0x162031,
    rib = 0x253040,
  ) {
    this.defaults = { body, rib, roughness: 79, weave: 57 };
  }
  readonly category = "clothing";
  readonly layer = "underlayer";
  readonly maxCompression = 0.999;
  readonly slots = ["body:torso", "body:arms", "body:legs"];
  readonly coverage = ["neck", "chest", "abdomen", "pelvis", ...upper, ...lower, ...legs];
  readonly hiddenRegions = this.coverage;
  readonly anchors = [];
  readonly clearance = 0.0006;
  readonly thickness = 0.0014;
  readonly fields = [
    paint("body", "Knit"),
    paint("rib", "Sleeves"),
    amount("roughness", "Roughness", 20, 100),
    amount("weave", "Weave", 0, 100),
  ];
  readonly defaults;
  /** @param ctx - Actual anatomy. @returns Flexible unbroken body field. */
  build(ctx: WearableFitContext) {
    const v = ctx.values;
    return this.coverage.flatMap((region) =>
      fittedShell(ctx, region).map((mesh) => ({
        ...mesh,
        part: "flight." + mesh.part,
        material: "flight.knit",
        roughness: value(v, "roughness") / 100,
        color: wearableColor(
          value(v, upper.includes(region) || lower.includes(region) ? "rib" : "body"),
        ),
        ...(ctx.body.level === 0
          ? ({ detail: { kind: "weave", strength: value(v, "weave") / 100 } } as const)
          : {}),
      })),
    );
  }
}

const sleeve = [
  amount("length", "Panel length", 52, 100),
  amount("fullness", "Flare", 95, 130),
  toggle("band", "Contrast piping"),
];
const defaults = { length: 92, fullness: 108, band: true };

/** The catalog is data over related algorithms, not a monolithic complete
 * suit. The equipment coordinator resolves all compatibility and masking. */
export const patrolCuts: readonly Cut[] = [
  {
    key: "helmet",
    title: "panoramic helmet",
    slots: ["body:headwear", "body:eyewear"],
    regions: ["head"],
    anchors: ["head", "leftEye", "rightEye"],
    mask: ["head", "ears", "hair", "beard"],
    draw: helmet,
    scratched: true,
    fields: [
      {
        kind: "select",
        key: "helmetType",
        label: "Profile",
        options: [
          { value: "polar", label: "Polar" },
          { value: "highline", label: "High crown" },
          { value: "panorama", label: "Wide visor" },
        ],
      },
      paint("visor", "Visor tint"),
      amount("visorRise", "Visor height", 73, 122),
      toggle("pods", "Ear caps"),
    ],
    defaults: { helmetType: "polar", visor: 0x132637, visorRise: 100, pods: true },
  },
  {
    key: "cuirass",
    title: "chest and ribs",
    slots: ["body:torso"],
    regions: ["chest", "abdomen"],
    anchors: ["chest", "spine", "lumbar"],
    draw: cuirass,
    // The actual torso, ribs and any rear relief form one barrier. Paint
    // scuffs are optical decoration, not physical mounting points.
    occupied: {
      region: "chest",
      required: ["carapace"],
      roles: Object.fromEntries(
        Array.from({ length: 15 }, (_, i) => ["scuff." + String(i), "detail"] as const),
      ),
    },
    scratched: true,
    fields: [
      amount("bands", "Rib count", 2, 6, ""),
      toggle("emblem", "Enamel badge"),
      toggle("spine", "Raised backplate"),
    ],
    defaults: { bands: 4, emblem: true, spine: true },
  },
  {
    key: "pauldrons",
    title: "shoulder cups",
    slots: ["body:shoulder-left", "body:shoulder-right"],
    regions: upper,
    draw: plates,
    fields: sleeve,
    defaults,
  },
  {
    key: "gauntlets",
    title: "forearm cuffs",
    slots: ["body:wrists"],
    regions: lower,
    draw: plates,
    fields: sleeve,
    defaults,
  },
  {
    key: "greaves",
    title: "thigh and shin panels",
    slots: ["body:legs"],
    // Keep the pelvis and both upper leg loops on the same knit cut.
    // A base layer ending at this joint need not have the same offset.
    regions: ["pelvis", ...legs],
    anchors: legs,
    draw: plates,
    fields: [...sleeve, toggle("knees", "Knee caps")],
    defaults: { ...defaults, knees: true },
  },
  {
    key: "belt",
    layer: "accessory",
    title: "utility belt",
    slots: ["body:waist"],
    regions: ["pelvis"],
    anchors: ["hips"],
    mask: [],
    draw: belt,
    scratched: true,
    fields: [amount("height", "Belt width", 37, 92, "mm"), amount("pouches", "Pouches", 0, 6, "")],
    defaults: { height: 58, pouches: 4 },
  },
  {
    key: "gloves",
    title: "gloves",
    slots: ["body:hands"],
    regions: hands,
    draw: gloves,
    fields: [amount("knuckle", "Back panel", 22, 45)],
    defaults: { knuckle: 35 },
  },
  {
    key: "boots",
    title: "boots",
    slots: ["body:feet"],
    regions: feet,
    mask: feet,
    anchors: [...feet, "leftShin", "rightShin"],
    draw: boots,
    bind: bindBoots,
    fields: [amount("rise", "Boot rise", 12, 92, "mm")],
    defaults: { rise: 58 },
  },
];
export const patrol: readonly WearableBuilder[] = [
  new Undersuit(),
  ...patrolCuts.map((cut) => new PatrolPiece(cut)),
];

/** Not part of the default cut list: this replacement must be explicitly
 * selected and must never change the historical Polar or Classic sets. */
export const crestCarrier = new PatrolPiece({
  key: "crest",
  title: "crest-fit helmet",
  slots: ["body:headwear", "body:eyewear"],
  regions: ["head"],
  anchors: ["head", "leftEye", "rightEye"],
  mask: [],
  partition: crestHelmet,
  fields: [
    paint("visor", "Visor tint"),
    amount("visorRise", "Visor height", 73, 122),
    amount("visorArc", "Visor sweep", 90, 164, "°"),
    amount("relief", "Crest clearance", 2, 14, "mm"),
  ],
  defaults: { visor: 0x132637, visorRise: 100, visorArc: 132, relief: 6 },
});
