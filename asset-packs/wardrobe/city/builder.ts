import {
  fittedShell,
  wearableBounds,
  wearableColor,
  WearableMesh,
  type GalleryField,
  type GalleryMesh,
  type WearableBuilder,
  type WearableFinish,
  type WearableFitContext,
  type WearablePoint,
} from "@scenurgy/asset-sdk";
import { dye, dial, num, textile, strip, frontAt } from "../notions";

const sides = ["left", "right"] as const;
const torso = ["chest", "abdomen", "leftUpperArm", "rightUpperArm"];

/** A cut declares everything it masks. No filename, anatomical hierarchy or
 * body-preset branch is needed to put the same tee on a different body. */
interface Pattern {
  /** Item name within this pack. */ readonly key: string;
  /** Catalog title. */ readonly name: string;
  /** Layer occupancy, independent from the anatomical regions below. */ readonly slots: readonly string[];
  /** The exposed neutral surfaces used to build this pattern. */ readonly coverage: readonly string[];
  /** Named sockets used by the reinforcing details. */ readonly anchors: readonly string[];
  /** Fitted textile thickness in metres. */ readonly depth: number;
  /** Each cut adds only controls for details that it actually constructs. */ readonly controls: readonly GalleryField[];
  /** Initial complete settings. */ readonly defaults: Record<string, number | boolean>;
  /** @param ctx - Admitted skin, proportions and fields. @param cut - Geometry of the closed shell.
   * @param mesh - Batched trim writer. @param accent - Shared trim finish. */
  trim(
    ctx: WearableFitContext,
    cut: readonly GalleryMesh[],
    mesh: WearableMesh,
    accent: WearableFinish,
  ): void;
}

/** Conformal patterns retain all underlying blend weights. Only the small
 * trims are rigid. A long seam consists of short pieces anchored to the
 * torso joint spanning each section rather than a single fixed pole. */
class CityGarment implements WearableBuilder {
  readonly category = "clothing";
  readonly strategy = "hybrid";
  readonly maxCompression = 0.999;
  readonly clearance = 0.0015;
  readonly id;
  readonly name;
  readonly slots;
  readonly coverage;
  readonly anchors;
  readonly thickness;
  readonly hiddenRegions;
  readonly fields: readonly GalleryField[];
  readonly defaults;
  readonly presets;
  readonly description =
    "Tailored to the current body's surface and rig. Independent dyes, trim and cloth finish.";
  readonly tags = ["clothing", "streetwear", "everyday"];

  /** @param pattern - Bounded cut and its material controls.
   * @param layer - Relative depth in the outfit, not render order. */
  constructor(
    private readonly pattern: Pattern,
    readonly layer: "base" | "outer",
  ) {
    this.id = "wardrobe." + pattern.key;
    this.name = pattern.name;
    this.slots = pattern.slots;
    this.coverage = pattern.coverage;
    this.hiddenRegions = pattern.coverage;
    this.anchors = pattern.anchors;
    this.thickness = pattern.depth;
    this.fields = [
      dye("cloth", "Fabric"),
      dye("edging", "Trim"),
      dial("roughness", "Fabric roughness", 20, 100),
      dial("wear", "Fading", 0, 100),
      ...pattern.controls,
    ];
    this.defaults = { roughness: 76, wear: 4, ...pattern.defaults };
    this.presets = [
      { name: "Union", description: "Everyday fitted cut", values: this.defaults },
      {
        name: "Night train",
        description: "Deep indigo and light piping",
        values: { ...this.defaults, cloth: 0x1b273f, edging: 0xb4d6cd, roughness: 60, wear: 16 },
      },
    ];
  }

  /** @param ctx - Current body's measured semantic surfaces.
   * @returns Cloth skin plus separately identifiable trim. */
  build(ctx: WearableFitContext) {
    const mesh = new WearableMesh(ctx.body.level),
      v = ctx.values;
    const cloth = {
      ...textile(v, "cloth", num(v, "roughness") / 100, mesh.level),
      weathering: num(v, "wear") / 100,
    };
    const trim = textile(v, "edging", 0.72, mesh.level);
    const cut = this.coverage.flatMap((region) =>
      fittedShell(ctx, region).map((source) => ({
        ...source,
        ...cloth,
        part: "fabric." + source.part,
      })),
    );
    this.pattern.trim(ctx, cut, mesh, trim);
    return [
      ...cut,
      ...mesh.build().map((draw) => ({ ...draw, fitRegion: this.coverage[0] ?? this.pattern.key })),
    ];
  }
}

/** @param ctx - Current neckline and selected garment depth.
 * @param cut - Just this pattern's skin.
 * @param mesh - Destination for the short collar. @param trim - Ribbed textile.
 * @returns Nothing. The plane is taken from the top of the actual chest,
 * independently of neck length, and the collar travels on the neck. */
function collar(
  ctx: WearableFitContext,
  cut: readonly GalleryMesh[],
  mesh: WearableMesh,
  trim: WearableFinish,
) {
  const n = ctx.anchor("neck"),
    b = wearableBounds(cut);
  const h = num(ctx.values, "collar") / 1000,
    r = wearableBounds(ctx.meshes("neck")),
    gap = ctx.offset("chest");
  mesh.panel(
    "collar",
    trim,
    ctx.joint(n.joint),
    [n.at[0], b.top + h * 0.36, n.at[2]],
    [r.width + 2 * gap, h, r.depth + 2 * gap],
    0.93,
  );
}

const tee: Pattern = {
  key: "tee",
  name: "Union • tee",
  slots: ["body:torso", "body:arms"],
  coverage: torso,
  anchors: ["neck", "chest"],
  depth: 0.002,
  controls: [
    dial("collar", "Rib height", 5, 28, "mm"),
    dial("bars", "Chest bands", 0, 3, ""),
    dial("bandWidth", "Band width", 10, 60),
  ],
  defaults: { cloth: 0xb8d8d7, edging: 0x193453, collar: 11, bars: 2, bandWidth: 38 },
  trim(ctx, cut, mesh, trim) {
    collar(ctx, cut, mesh, trim);
    const chest = wearableBounds(ctx.meshes("chest")),
      joint = ctx.joint(ctx.anchor("chest").joint);
    for (let i = 0; i < num(ctx.values, "bars"); i++) {
      const y = chest.y + chest.height * (0.18 - i * 0.06),
        w = (chest.width * num(ctx.values, "bandWidth")) / 100;
      // Follow the sternum valley rather than bridging an entire curved chest.
      let a: WearablePoint | undefined;
      const steps = mesh.level === 0 ? 6 : mesh.level === 1 ? 4 : 2;
      for (let j = 0; j <= steps; j++) {
        const x = chest.x + w * (j / steps - 0.5),
          z = frontAt(cut, x, y, chest.front) + 0.0012;
        const b: WearablePoint = [x, y, z];
        if (a) strip(mesh, "bar." + String(i) + "." + String(j), trim, joint, a, b, 0.009, 0.003);
        a = b;
      }
    }
  },
};

const jacket: Pattern = {
  key: "jacket",
  name: "Union • zip jacket",
  slots: ["body:torso", "body:arms"],
  coverage: [...torso, "leftForearm", "rightForearm"],
  anchors: ["neck", "chest", "lumbar", "spine", "leftHand", "rightHand"],
  depth: 0.008,
  controls: [
    dial("collar", "Collar height", 14, 58, "mm"),
    dial("zip", "Zip tape", 4, 19, "mm"),
    dial("cuff", "Cuff length", 12, 60, "mm"),
    dye("metal", "Hardware"),
    { kind: "toggle", key: "badge", label: "Chest patch" },
  ],
  defaults: {
    cloth: 0x244a53,
    edging: 0x112f36,
    metal: 0xd9ae61,
    collar: 33,
    zip: 10,
    cuff: 36,
    badge: true,
  },
  trim(ctx, cut, mesh, trim) {
    collar(ctx, cut, mesh, trim);
    const chest = wearableBounds(ctx.meshes("chest")),
      abdomen = wearableBounds(ctx.meshes("abdomen"));
    const metal: WearableFinish = {
      material: "union.fastener",
      color: wearableColor(num(ctx.values, "metal")),
      metallic: 0.72,
      roughness: 0.35,
    };
    const n = mesh.level === 0 ? 16 : mesh.level === 1 ? 13 : 10;
    const width = num(ctx.values, "zip") / 1000;
    let a: WearablePoint | undefined;
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        y = abdomen.bottom + (chest.top - abdomen.bottom) * (0.008 + 0.98 * t);
      const z = frontAt(cut, chest.x, y, t < 0.5 ? abdomen.front : chest.front * 0.33) + 0.003;
      const b: WearablePoint = [chest.x, y, z];
      const joint = ctx.joint(ctx.anchor(t < 0.26 ? "spine" : t < 0.48 ? "lumbar" : "chest").joint);
      if (a) strip(mesh, "zip." + String(i), trim, joint, a, b, width, 0.008);
      if (i === n - 1)
        mesh.panel("pull", metal, joint, [chest.x, y, z + 0.006], [0.013, 0.029, 0.009]);
      a = b;
    }
    if (ctx.values.badge) {
      const x = chest.x + chest.width * 0.237,
        y = chest.y + chest.height * 0.14;
      const z = frontAt(cut, x, y, chest.front);
      mesh.panel(
        "label",
        metal,
        ctx.joint(ctx.anchor("chest").joint),
        [x, y, z + 0.001],
        [chest.width * 0.135, 0.018, 0.007],
      );
    }
    for (const side of sides) {
      const wrist = ctx.anchor(side + "Hand"),
        radius =
          wearableBounds(ctx.meshes(side + "Forearm")).width * 0.36 + ctx.offset(side + "Forearm");
      const h = num(ctx.values, "cuff") / 1000;
      mesh.panel(
        side + ".cuff",
        trim,
        ctx.joint(wrist.joint),
        [wrist.at[0], wrist.at[1] + h * 0.44, wrist.at[2] - 0.004],
        [2 * radius, h, 2.12 * radius],
        0.88,
      );
    }
  },
};

const trousers: Pattern = {
  key: "trousers",
  name: "Union • cargo trousers",
  slots: ["body:legs"],
  coverage: ["pelvis", "leftThigh", "rightThigh", "leftShin", "rightShin"],
  anchors: ["hips", "leftThigh", "rightThigh"],
  depth: 0.004,
  controls: [
    dial("waistband", "Waistband height", 17, 54, "mm"),
    dial("size", "Pocket width", 34, 74),
    { kind: "toggle", key: "cargo", label: "Cargo pockets" },
    { kind: "toggle", key: "tabs", label: "Pull tabs" },
  ],
  defaults: { cloth: 0x3b414e, edging: 0x242837, waistband: 31, size: 57, cargo: true, tabs: true },
  trim(ctx, cut, mesh, trim) {
    const b = wearableBounds(ctx.meshes("pelvis")),
      h = num(ctx.values, "waistband") / 1000,
      gap = ctx.offset("pelvis");
    mesh.panel(
      "waistband",
      trim,
      ctx.joint(ctx.anchor("hips").joint),
      [b.x, b.top - h * 0.44, b.z],
      [b.width + gap * 2, h, b.depth + gap * 2 + 0.012],
      0.75,
    );
    if (!ctx.values.cargo) return;
    for (const side of sides) {
      const limb = wearableBounds(ctx.meshes(side + "Thigh")),
        joint = ctx.joint(ctx.anchor(side + "Thigh").joint);
      const w = (limb.width * num(ctx.values, "size")) / 100,
        x = limb.x,
        y = limb.y + limb.height * 0.071;
      const z = frontAt(cut, x, y, limb.front) + 0.005;
      mesh.panel(side + ".cargo", trim, joint, [x, y, z], [w, w * 0.88, 0.025]);
      if (ctx.values.tabs && mesh.level !== 2)
        mesh.panel(
          side + ".tab",
          trim,
          joint,
          [x, y + 0.28 * w, z + 0.012],
          [0.85 * w, w * 0.22, 0.015],
        );
    }
  },
};

/** Grounded textile sneakers. Ankle sockets move the shaped sole and upper;
 * no shell below the floor and no copied toe bumps. */
class Runner implements WearableBuilder {
  readonly id = "wardrobe.runners";
  readonly category = "clothing";
  readonly name = "Union • trainers";
  readonly description =
    "Sculpted rubber cupsoles, mesh uppers, contrasting laces and optional heel counters.";
  readonly slots = ["body:feet"];
  readonly coverage = ["leftFoot", "rightFoot"];
  readonly hiddenRegions = this.coverage;
  readonly anchors = this.coverage;
  readonly layer = "outer";
  readonly strategy = "landmark";
  readonly thickness = 0.008;
  readonly clearance = 0.002;
  readonly fields: readonly GalleryField[] = [
    dye("upper", "Upper"),
    dye("sole", "Rubber"),
    dye("laces", "Lacing"),
    dial("height", "Sole thickness", 8, 29, "mm"),
    dial("rows", "Lace rows", 0, 6, ""),
    dial("collar", "Ankle rise", 0, 48, "mm"),
    { kind: "toggle", key: "heel", label: "Heel counter" },
  ];
  readonly defaults = {
    upper: 0xe4dbbd,
    sole: 0xede8e3,
    laces: 0x384d59,
    height: 18,
    rows: 4,
    collar: 12,
    heel: true,
  };
  /** @param ctx - Bounded anatomical surfaces with ankle anchors.
   * @returns Independently addressable shoes measured from the sole plane. */
  build(ctx: WearableFitContext) {
    const mesh = new WearableMesh(ctx.body.level),
      v = ctx.values;
    const upper = textile(v, "upper", 0.74, mesh.level),
      lace = textile(v, "laces", 0.83, mesh.level);
    const sole: WearableFinish = {
      material: "union.rubber",
      color: wearableColor(num(v, "sole")),
      roughness: 0.85,
    };
    for (const region of this.coverage) {
      const b = wearableBounds(ctx.meshes(region)),
        at = ctx.anchor(region),
        joint = ctx.joint(at.joint);
      const w = b.width + 2 * ctx.offset(region),
        d = b.depth + 2 * ctx.offset(region),
        h = num(v, "height") / 1000;
      const top = b.top + num(v, "collar") / 1000;
      mesh.panel(region + ".sole", sole, joint, [b.x, b.bottom + h / 2, b.z], [w, h, d], 0.65);
      mesh.loft(
        region + ".upper",
        upper,
        joint,
        [b.x, b.bottom, b.z],
        [
          [0.8 * h, 0.47 * w, 0.48 * d],
          [h + 0.23 * b.height, 0.46 * w, 0.46 * d],
          [Math.max(h + 0.28 * b.height, 0.72 * b.height), 0.42 * w, 0.31 * d, 0, -0.135 * d],
          [
            Math.max(h + 0.34 * b.height, top - b.bottom),
            0.39 * w,
            0.22 * d,
            at.at[0] - b.x,
            at.at[2] - b.z,
          ],
        ],
        0.76,
      );
      const count = num(v, "rows");
      for (let i = 0; i < count && mesh.level < 2; i++) {
        const t = (i + 1) / (count + 1);
        mesh.panel(
          region + ".lace." + String(i),
          lace,
          joint,
          [
            b.x,
            b.bottom +
              Math.max(h + 0.28 * b.height, 0.72 * b.height) +
              t *
                (Math.max(h + 0.34 * b.height, top - b.bottom) -
                  Math.max(h + 0.28 * b.height, 0.72 * b.height)),
            b.z + 0.175 * d * (1 - t) + (at.at[2] - b.z + 0.22 * d) * t + 0.001,
          ],
          [0.47 * w, 0.005, 0.008],
          0.83,
        );
      }
      if (v.heel)
        mesh.panel(
          region + ".heel",
          lace,
          joint,
          [b.x, b.bottom + h + 0.22 * b.height, b.z - d * 0.436],
          [0.44 * w, b.height * 0.47, 0.022],
        );
    }
    return mesh.build();
  }
}

/** Independent provider list. A short sleeve does not force shorts or trainers. */
export const city: readonly WearableBuilder[] = [
  new CityGarment(tee, "base"),
  new CityGarment(jacket, "outer"),
  new CityGarment(trousers, "base"),
  new Runner(),
];
