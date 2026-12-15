import { variation } from "../workshop/settings";

/** A farm is a composition, not one monolithic house mesh. All distances
 * below are metres. Local +Z points out to the lane, +X across the row. */
export type RuralKind = "longhouse" | "byre" | "croft";
type Values = Readonly<Record<string, number | string | boolean>>;
type Request = Readonly<{
  kind: RuralKind;
  seed: number;
  params?: Values;
  maxWidth?: number;
  maxDepth?: number;
  detail?: number;
  cultivation?: number;
  snow?: number;
  cost?: number;
  warmth?: number;
}>;
export class RuralFault extends Error {
  constructor(
    readonly code: "unsupported" | "invalid" | "conflict",
    message: string,
  ) {
    super(message);
  }
}
const bounds = {
  longhouse: [4.25, 8, 8, 18],
  byre: [3.2, 6.2, 4, 13],
  croft: [12, 44, 15, 48],
} as const;
const roofKeys = [
  "eaves",
  "rise",
  "doorRight",
  "boarded",
  "wallColour",
  "strawColour",
  "frameColour",
];

/** @param request - Site-independent commissioning data; explicit values
 * may not be clipped to make an incompatible reservation appear to fit.
 * @returns All geometry choices, including the numeric local layout seed.
 * Omitted costs change the available finishes, not the century. */
export function ruralProfile(request: Request) {
  const { kind, params: p = {}, seed } = request,
    yard = kind === "croft",
    shed = kind === "byre";
  for (const name of Object.keys(p)) {
    if (
      ![
        "width",
        "depth",
        "layoutSeed",
        "wear",
        ...(yard ? ["gateWidth", "houseRight", "wattle"] : roofKeys),
      ].includes(name)
    )
      throw new RuralFault("unsupported", "No " + name + " control for " + kind);
  }
  function value(name: string, fallback: number, min = 0, max = 1, whole = false) {
    const v = p[name] ?? fallback;
    if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < min ||
      v > max ||
      (whole && !Number.isInteger(v))
    )
      throw new RuralFault("invalid", "Invalid " + name + " for " + kind);
    return v;
  }
  function flag(name: string, fallback: boolean) {
    const v = p[name] ?? fallback;
    if (typeof v !== "boolean") throw new RuralFault("invalid", "Expected a flag for " + name);
    return v;
  }
  const [loX, hiX, loZ, hiZ] = bounds[kind];
  const layoutSeed = value("layoutSeed", seed >>> 0, 0, 0xffffffff, true);
  const pick = (tag: string) => variation(layoutSeed, tag);
  const defaultWidth = yard ? 18 : shed ? 4.3 : 5.7,
    defaultDepth = yard ? 25 : shed ? 6.6 : 12.4;
  if ((request.maxWidth ?? Infinity) < loX || (request.maxDepth ?? Infinity) < loZ)
    throw new RuralFault("conflict", "No room for " + kind + " and eaves");
  const width = value("width", Math.min(defaultWidth, request.maxWidth ?? Infinity), loX, hiX);
  const depth = value("depth", Math.min(defaultDepth, request.maxDepth ?? Infinity), loZ, hiZ);
  if (
    width > (request.maxWidth ?? Infinity) + 0.00001 ||
    depth > (request.maxDepth ?? Infinity) + 0.00001
  )
    throw new RuralFault("conflict", "No room for the requested " + kind);
  const detail = request.detail ?? 1,
    cost = request.cost ?? 0.42,
    snow = request.snow ?? 0,
    cultivation = request.cultivation ?? 0.84,
    warmth = request.warmth ?? 0.51;
  if ([detail, cost, snow, cultivation, warmth].some((a) => !Number.isFinite(a) || a < 0 || a > 1))
    throw new RuralFault("invalid", "Rural axes must lie in [0,1]");
  const eaves = value(
    "eaves",
    shed ? 2.05 + 0.34 * pick("post") : 2.38 + 0.46 * pick("post") + 0.17 * cost,
    2,
    3.6,
  );
  const rise = value(
    "rise",
    yard ? 1.5 : (width / 2 - 0.15) * (0.76 + 0.26 * pick("slope")),
    1,
    4.8,
  );
  return {
    kind,
    width,
    depth,
    layoutSeed,
    detail,
    snow,
    cultivation,
    warmth,
    wear: value("wear", 0.35 + 0.55 * pick("wear")),
    gateWidth: value("gateWidth", 2.24 + 0.58 * pick("gate"), 2.1, 3.1),
    houseRight: flag("houseRight", pick("bank") > 0.5),
    wattle: flag("wattle", pick("barrier") > 0.42),
    doorRight: flag("doorRight", true),
    eaves,
    rise,
    boarded: flag("boarded", pick("boards") < (shed ? 0.79 : 0.16)),
    wallColour: value("wallColour", pick("lime") < 0.42 ? 0xd7c7a6 : 0xc5ac86, 0, 0xffffff, true),
    strawColour: value("strawColour", pick("dry") < 0.47 ? 0x9d7945 : 0xb89a62, 0, 0xffffff, true),
    frameColour: value("frameColour", pick("bark") < 0.58 ? 0x67432c : 0x543d30, 0, 0xffffff, true),
  };
}
export type RuralProfile = ReturnType<typeof ruralProfile>;
/** @param p - The whole homestead, including the reserved verges.
 * @returns Independent child footprints and an unobstructed work strip.
 * The main house and byre face each other across the cart walk. Their
 * opposing side entries both have a direct branch to the public gate.
 * The spare side can instead hold a single water point, never a fake mill. */
export function toft(p: RuralProfile) {
  if (p.kind !== "croft")
    throw new RuralFault("invalid", "A toft requires the complete croft reservation");
  const { width, depth, layoutSeed } = p;
  const pick = (name: string) => variation(layoutSeed, name);
  const side = p.houseRight ? 1 : -1,
    half = width / 2;
  const gate = depth / 2 - 0.76 - 0.55 * pick("verge");
  const front = gate - 1.27 - 0.53 * pick("yard");
  const w = Math.min(half - 1.72, 4.98 + 1.65 * pick("span"));
  const d = Math.min(front + depth / 2 - 3.68, 9.1 + 5.55 * pick("span-z"));
  const house = {
    width: w,
    depth: d,
    x: side * (half - 0.39 - w / 2),
    z: front - d / 2,
    doorRight: side < 0,
  };
  const h = Math.min(half - 1.75, 3.56 + 1.38 * pick("shed"));
  const reach = Math.min(d - 2.65, 4.57 + 3.85 * pick("length"));
  // A rear fold leaves a broad uninterrupted threshing space at the lane.
  // Even on a short tenancy a through route remains between both buildings.
  const head = front - d - 0.34,
    tail = 0.37 - depth / 2;
  const rear = d > reach + 3.95 && pick("court") < 0.47;
  const byre =
    width >= 13.4 && depth >= 17.5 && pick("annex") < 0.74
      ? {
          width: h,
          depth: reach,
          x: -side * (half - 0.42 - h / 2),
          z: rear ? head + 0.42 + reach / 2 : front - 2.51 - reach / 2,
          doorRight: side > 0,
        }
      : undefined;
  const fixture =
    pick("water") < 0.63 * p.detail
      ? {
          classId: !byre && pick("well") < 0.43 ? "draw-well" : "stock-trough",
          x: -side * (1.48 + half * 0.45),
          z: front - 0.84,
        }
      : undefined;
  // On a smallholding without a stable the kitchen rows reach beside
  // the hall. Their end leaves a four-metre headland for water and fuel.
  const spareHead = byre ? head : front - 4.19;
  return { gate, house, byre, fixture, head, spareHead, tail, passage: 1.78 };
}

/** @param p - Native profile, not a landmark's bounding approximation.
 * @returns A streetward gate or the measured lateral door surface, on
 * the y=0 bearing. A byre is a separate stock item, not a label on a shed. */
export function ruralAccess(p: RuralProfile) {
  if (p.kind === "croft") {
    const { gate, tail, head, passage, house, byre } = toft(p);
    return {
      grade: 0,
      entrance: { x: 0, z: gate },
      passage,
      width: p.gateWidth,
      tail,
      head,
      house,
      byre,
    };
  }
  return {
    grade: 0,
    entrance: { x: (p.doorRight ? 1 : -1) * (p.width / 2 - 0.41), z: 0 },
    width: p.kind === "byre" ? 1.63 : 1.08,
  };
}
