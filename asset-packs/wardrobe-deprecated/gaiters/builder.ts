import {
  WearableMesh,
  type GalleryField,
  type WearableBuilder,
  type WearableFinish,
  type WearableFitContext,
} from "@scenurgy/asset-sdk";
import { dial, dye, num, textile } from "../notions";
import { sleeveSections } from "./sections";

/** A measured strip of the same continuous tube. Colour changes occur
 * between rows, never by laying a second, nearly coplanar surface on top. */
interface Band {
  /** Stable pick owner within one side. */ readonly id: string;
  /** Shared PBR batch. */ readonly finish: WearableFinish;
  /** Upper endpoint as a fraction of the full sleeve length. */ readonly end: number;
  /** Number of axial spans. */ readonly spans: number;
  /** Radial roll of a binding, metres. */ readonly roll: number;
}

/** @param ctx - Validated colour, textile and pattern controls.
 * @returns One cut for both legs. Only normalized stations are shared;
 * the sections and palette joints are remeasured on each side. */
function pattern(ctx: WearableFitContext) {
  const {
    values: v,
    body: { level },
  } = ctx;
  const fabric = {
    ...textile(v, "canvas", num(v, "roughness") / 100, level),
    weathering: num(v, "wear") / 100,
  };
  const welt = textile(v, "binding", 0.83, level),
    tape = textile(v, "tape", 0.38, level);
  const border = num(v, "border") / 100,
    width = num(v, "width") / 100;
  const count = num(v, "stripes"),
    roll = num(v, "roll") / 1000;
  // Each flash is followed by a half-width strip of canvas. Even three
  // broad flashes between two deep bindings leave the main shaft positive.
  const start = 1 - border - count * width * 1.5;
  const edgeSpans = level === 0 ? 4 : level === 1 ? 2 : 1;
  const bands: Band[] = [
    { id: "hem", finish: welt, end: border, spans: edgeSpans, roll },
    {
      id: "shaft",
      finish: fabric,
      end: start,
      spans: level === 0 ? 12 : level === 1 ? 7 : 4,
      roll: 0,
    },
  ];
  for (let i = 0; i < count; i++) {
    const end = start + (i * 1.5 + 1) * width;
    bands.push(
      { id: "flash." + String(i), finish: tape, end, spans: 1, roll: 0 },
      { id: "inset." + String(i), finish: fabric, end: end + 0.5 * width, spans: 1, roll: 0 },
    );
  }
  bands.push({ id: "cuff", finish: welt, end: 1, spans: edgeSpans, roll });
  return bands;
}

/** @param ctx - One body's undeformed, indexed surfaces and layer ledger.
 * @param mesh - Active SDK tessellator and finish batches.
 * @param bands - Normalized low-to-high panel layout.
 * @param side - Anatomical side, not a hardcoded sign of the world coordinate.
 * @returns The occupied horizontal interval, including rolled edges, in metres. */
function sleeve(ctx: WearableFitContext, mesh: WearableMesh, bands: readonly Band[], side: string) {
  const region = side + "Shin";
  const knee = ctx.anchor(region),
    ankle = ctx.anchor(side + "Foot");
  const joint = ctx.joint(knee.joint);
  const height = knee.at[1] - ankle.at[1];
  if (!(height > 0)) throw RangeError("Gaiters require an upright shin");
  const low = ankle.at[1] + (height * num(ctx.values, "lower")) / 100;
  const high = ankle.at[1] + (height * num(ctx.values, "upper")) / 100;
  const heights = [low],
    rolls = [0];
  let begin = 0;
  for (const { spans, end, roll } of bands) {
    for (let i = 1; i <= spans; i++) {
      const t = i / spans;
      heights.push(low + (high - low) * (begin + t * (end - begin)));
      // Positive-only half sine: raise the welt between shared boundaries,
      // never cut into the allowance just to model an inward crease.
      rolls.push(i === spans ? 0 : roll * Math.sin(Math.PI * t));
    }
    begin = end;
  }
  const allowance = ctx.offset(region) + num(ctx.values, "ease") / 1000;
  const rings = sleeveSections(ctx.meshes(region), heights, mesh.steps, allowance, rolls);
  let min = Infinity,
    max = -Infinity;
  for (const [y, radius, depth, x = 0, z = 0] of rings) {
    const t = (y - ankle.at[1]) / height;
    // A region on another limb cannot silently bind to this joint. Do not
    // use the bone itself as a centre: the calf grows towards the back.
    const dx = x - (ankle.at[0] + t * (knee.at[0] - ankle.at[0]));
    const dz = z - (ankle.at[2] + t * (knee.at[2] - ankle.at[2]));
    if (Math.hypot(dx / radius, dz / depth) >= 1) throw RangeError("Shin outside gaiter section");
    min = Math.min(min, x - radius);
    max = Math.max(max, x + radius);
  }
  let first = 0;
  for (const { id, finish, spans } of bands) {
    // Reuse the exact boundary row, even across a material batch split.
    mesh.loft(
      side + "." + id,
      finish,
      joint,
      [0, 0, 0],
      rings.slice(first, first + spans + 1),
      1,
      undefined,
      "open",
    );
    first += spans;
  }
  return { min, max };
}

/** A stateless pair of protective calf sleeves. The ankle channel reserves
 * the top of a boot shaft; base trousers and low outer shoes remain legal. */
export class Gaiters implements WearableBuilder {
  readonly id = "wardrobe.gaiters";
  readonly name = "Trail • alpine gaiters";
  readonly description =
    "Measured calf shells with rolled bindings and inlaid visibility bands. Wear over shorts or trousers.";
  readonly category = "clothing";
  readonly tags = ["outdoors", "trail", "gaiters", "sleeves"];
  readonly slots = ["body:legs", "body:feet"];
  readonly layer = "armor";
  readonly strategy = "landmark";
  readonly coverage = ["leftShin", "rightShin"];
  readonly anchors = [...this.coverage, "leftFoot", "rightFoot"];
  readonly hiddenRegions = [];
  /** Keep a 2 mm air space below a nominal 1.5 mm coated textile. */
  readonly clearance = 0.002;
  readonly thickness = 0.0015;
  readonly fields: readonly GalleryField[] = [
    dye("canvas", "Canvas"),
    dye("binding", "Binding"),
    dye("tape", "Visibility tape"),
    dial("lower", "Hem above ankle", 20, 42),
    dial("upper", "Cuff above ankle", 60, 88),
    dial("ease", "Extra room", 0, 8, "mm"),
    dial("border", "Binding depth", 4, 15),
    dial("roll", "Edge relief", 0, 3, "mm"),
    dial("stripes", "Visibility bands", 0, 3, ""),
    dial("width", "Band width", 2, 6),
    dial("roughness", "Canvas roughness", 20, 100),
    dial("wear", "Fading", 0, 100),
  ];
  readonly defaults = {
    canvas: 0x355d60,
    binding: 0x192f3b,
    tape: 0xffb450,
    lower: 21,
    upper: 84,
    ease: 1,
    border: 8,
    roll: 2,
    stripes: 2,
    width: 3,
    roughness: 71,
    wear: 6,
  };
  readonly presets = [
    {
      name: "Summit",
      description: "Tall waxed canvas and amber double tape.",
      values: this.defaults,
    },
    {
      name: "Moraine",
      description: "Short clay-coloured sleeves with dark rolled edges.",
      values: {
        ...this.defaults,
        canvas: 0xa05032,
        binding: 0x3c2d2c,
        lower: 27,
        upper: 64,
        border: 13,
        roll: 3,
        stripes: 0,
        wear: 19,
      },
    },
  ];

  /** @param ctx - Verified shins, knee and ankle pivots, and selected LOD.
   * @returns Up to three material draws. A shared lateral extent is a
   * conservative refusal, never permission to shrink a pinned garment. */
  build(ctx: WearableFitContext) {
    const mesh = new WearableMesh(ctx.body.level),
      bands = pattern(ctx);
    const left = sleeve(ctx, mesh, bands, "left"),
      right = sleeve(ctx, mesh, bands, "right");
    // All triangles stay in the interval of their corners. Allow a 0.1 mm
    // numeric margin before Float32 upload; +X is the wearer's left.
    if (!(left.min - right.max > 0.0001)) throw RangeError("Overlapping gaiter envelopes");
    return mesh.build();
  }
}
