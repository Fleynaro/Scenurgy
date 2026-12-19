import type { GalleryValues } from "@scenurgy/asset-sdk";
export { masonryAccess, type HillAccess } from "./access";

/** Separate spatial programmes. No opaque composite style or seed pin. */
export type HillKind = "masonry-house" | "masonry-loggia" | "masonry-court";
export type HillCommission = Readonly<{
  kind: HillKind;
  maxWidth?: number;
  maxDepth?: number;
  params?: GalleryValues;
  /** Unit stream keyed by the component, not by order of assembly. */
  sample: (k: string) => number;
  warmth: number;
  royalty: number;
  cost: number;
  detail: number;
  snow: number;
}>;

export class HillFault extends Error {
  /** @param code - Caller-correctable failure. @param message - Offending dial. */
  constructor(
    readonly code: "conflict" | "unsupported",
    message: string,
  ) {
    super(message);
  }
}

/** @param c - Authored constraints and stable contextual samples.
 * @returns A flat, serialisable design for these dimensions; measurements are
 * native metres. Explicit zero and false cannot be replaced by taste. */
export function hillProfile(c: HillCommission) {
  const p = c.params ?? {},
    used = new Set(Object.keys(p));
  const { kind, sample } = c,
    home = kind === "masonry-house",
    gallery = kind === "masonry-loggia",
    court = kind === "masonry-court";
  const probe = (k: string, alternative: number | string | boolean) =>
    used.delete(k) ? p[k] : alternative;
  const n = (k: string, value: number, min: number, max: number, int = false) => {
    const v = probe(k, value);
    if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < min ||
      v > max ||
      (int && !Number.isInteger(v))
    )
      throw new HillFault("conflict", k + " outside the supported interval");
    return v;
  };
  const f = (k: string, value: boolean) => {
    const v = probe(k, value);
    if (typeof v !== "boolean") throw new HillFault("unsupported", k + " must be boolean");
    return v;
  };
  const dye = (k: string, choices: readonly number[]) =>
    n(k, choices[Math.floor(sample(k) * choices.length)] ?? 0, 0, 0xffffff, true);
  const w0 = home ? 5.4 : gallery ? 8.6 : 7.2,
    d0 = home ? 7 : gallery ? 8 : 6.2,
    w1 = home ? 11 : gallery ? 15 : 16,
    d1 = home ? 15 : gallery ? 15 : 15;
  const width = n(
    "width",
    Math.min(c.maxWidth ?? w0 + (w1 - w0) * sample("span") * 0.76, w1),
    w0,
    w1,
  );
  const depth = n(
    "depth",
    Math.min(c.maxDepth ?? d0 + (d1 - d0) * sample("plot") * 0.76, d1),
    d0,
    d1,
  );
  if (width > (c.maxWidth ?? Infinity) || depth > (c.maxDepth ?? Infinity))
    throw new HillFault("conflict", "Hill stock exceeds its lease");
  const left = !court && f(gallery ? "stairLeft" : "doorLeft", sample("side") < 0.5);
  const side = left ? -1 : 1;
  const foundationDrop = n("foundationDrop", 0, 0, 2.4);
  const floor = court
    ? 0
    : gallery
      ? n("galleryRise", 2.85, 2.65, 3.14)
      : n("storeyHeight", 2.72 + 0.42 * sample("ceiling"), 2.62, 3.35);
  const floors = home
    ? n("floors", sample("floor") < 0.14 ? 1 : sample("floor") < 0.77 ? 2 : 3, 1, 3, true)
    : gallery
      ? 2
      : 0;
  const eaveHeight = home ? floor * floors : gallery ? floor + 2.87 : 0;
  const stairWidth = gallery ? n("stairWidth", 1.32, 1.18, 1.64) : 0;
  // Keep roof tails and side stair within the same reservation each tier.
  const bodyWidth = width - 0.8 - (gallery ? stairWidth + 0.44 : 0);
  const bodyX = gallery ? (-side * (stairWidth + 0.44)) / 2 : 0;
  const bodyFront = depth / 2 - 1.02,
    bodyBack = -depth / 2 + 0.47,
    bodyDepth = bodyFront - bodyBack;
  const routeWidth = court ? n("routeWidth", 2.35, 1.68, width - 4.26) : 0;
  const entryX = home ? side * (bodyWidth * 0.22) : bodyX;
  const rise = court ? n("rise", 0, 0, 2.4) : gallery ? floor : 0;
  const shade = court && f("shade", c.detail > 0 && sample("shade") < 0.66 + 0.28 * c.warmth);
  const bench = court && f("bench", c.detail > 0);
  const bays = gallery
    ? n("bays", bodyWidth > 7.6 ? 3 : 2, 2, Math.floor(bodyWidth / 2.45), true)
    : home
      ? n(
          "bays",
          bodyWidth < 6.3 ? 2 : Math.floor(bodyWidth / 2.38),
          1,
          Math.floor(bodyWidth / 1.55),
          true,
        )
      : 0;
  const interior = home && f("interior", false);
  const porch = home && f("porch", false);
  const shutters = home && f("shutters", sample("light") < 0.72);
  const chimney = home && f("chimney", sample("warm") > 0.32);
  const renderPlaster = home && f("plaster", sample("lime") < 0.65);
  const doubleLight = home && f("twinLights", bodyWidth >= 6.1 && c.cost > 0.52);
  const stoneColour = dye("stoneColour", [0xb89267, 0xc2a278, 0xa99071, 0xcbb38e, 0x9a8065]);
  const wallColour = court
    ? stoneColour
    : dye("wallColour", [0xd6b88e, 0xe1ba8d, 0xb98d67, 0xd4c5a5, 0xd9af7e, 0xce956e]);
  const roofColour = dye("roofColour", [0x824635, 0xa45434, 0x93583b, 0xba7450, 0x754633]);
  const shutterColour = home
    ? dye("shutterColour", [0x415849, 0x466260, 0x72513d, 0x6b3730])
    : 0x594934;
  const stoneBands = n("stoneBands", gallery ? 0.74 : 0.3 + 0.38 * sample("dress"), 0, 1);
  const wear = n("wear", 0.12 + 0.46 * sample("age"), 0, 1);
  const ridgeAlongZ = !court && f("ridgeAlongZ", sample("roofAxis") < 0.36);
  const pitch = court
    ? 0.23
    : n("pitch", 0.31 + 0.17 * c.snow + 0.14 * sample("roofSlope"), 0.21, 0.63);
  const hip = court ? 0 : n("hip", gallery ? 0.48 : sample("hip") < 0.53 ? 0.44 : 0, 0, 0.78);
  const ridge = court ? 0 : (pitch * ((ridgeAlongZ ? bodyWidth : bodyDepth) + 0.48)) / 2;
  const arcadeRise = gallery
    ? n("arcadeRise", 0.58 + (0.28 * (c.royalty + sample("arch"))) / 2, 0.43, 0.85)
    : 0;
  if (used.size)
    throw new HillFault("unsupported", "Unknown hill control: " + [...used].join(", "));
  return {
    kind,
    masonry: true,
    ...(home && p.interior !== undefined && { interior }),
    width,
    depth,
    left,
    // Echo the validated control names. The resolver asserts that a pinned
    // choice such as false or zero survives the survey exactly.
    doorLeft: home && left,
    stairLeft: gallery && left,
    storeyHeight: home ? floor : 0,
    galleryRise: gallery ? floor : 0,
    plaster: renderPlaster,
    twinLights: doubleLight,
    side,
    foundationDrop,
    floor,
    floors,
    eaveHeight,
    stairWidth,
    bodyWidth,
    bodyX,
    bodyFront,
    bodyBack,
    bodyDepth,
    routeWidth,
    entryX,
    rise,
    shade,
    bench,
    bays,
    porch,
    shutters,
    chimney,
    renderPlaster,
    doubleLight,
    stoneColour,
    wallColour,
    roofColour,
    shutterColour,
    stoneBands,
    wear,
    ridgeAlongZ,
    pitch,
    hip,
    ridge,
    arcadeRise,
    roof: court ? "shed" : hip > 0 ? "hip" : "gable",
  } as const;
}

export type HillProfile = ReturnType<typeof hillProfile>;
