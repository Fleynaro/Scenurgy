import type { GalleryValues } from "@scenurgy/asset-sdk";
export { timberAccess } from "./access";

/** Native exterior programmes. They reserve different space, not just different paint. */
export type Trade = "merchant-house" | "coaching-inn" | "market-stall";
/** Fully checked inputs supplied by an independent caller, in local metres. */
export type Commission = Readonly<{
  /** Ground programme. */ kind: Trade;
  /** Total available X span. */ maxWidth?: number;
  /** Total available Z span. */ maxDepth?: number;
  /** Explicit native overrides. */ params?: GalleryValues;
  /** Independent keyed streams for this address. */ sample: (name: string) => number;
  /** Discretionary fixtures, zero does not remove the entrance. */ detail: number;
  /** Climate and spending tendencies, each in [0,1]. */ warmth: number;
  /** Roof load bias. */ snow: number;
  /** Joinery and leaded light preference. */ cost: number;
}>;
/** Distinguish infeasible placement from an unsupported edit. */
export class TradeFault extends Error {
  /** @param code - Contract failure, not an unexpected builder error.
   * @param reason - Name the exact unsupported control or size. */
  constructor(
    readonly code: "conflict" | "unsupported",
    reason: string,
  ) {
    super(reason);
  }
}

const stock = ["fruit", "cloth", "pots", "bread"] as const;
const signs = ["key", "tankard", "loaf", "leaf"] as const;

/** @param c - One bounded offer, never an owner ID or a page position.
 * @returns Scalar, reproducible shop/inn/stall recipe. Keep the roof,
 * threshold and courtyard in the same frame for every LOD and the survey.
 * Width/depth encompass the whole lease, not just the stone plinth. */
export function tradeProfile(c: Commission) {
  const { kind, sample, detail, warmth, snow, cost } = c;
  const stall = kind === "market-stall",
    inn = kind === "coaching-inn";
  const values = c.params ?? {};
  const remaining = new Set(Object.keys(values));
  /** @param key - Independent dial. @param initial - Default, not a coercion.
   * @returns Original value; false and zero are real design choices. */
  const take = (key: string, initial: string | number | boolean) =>
    remaining.delete(key) ? values[key] : initial;
  /** @param key - Native dial. @param initial - Fitted design.
   * @param min - Minimum. @param max - Maximum. @param integer - Reject fractions.
   * @returns Valid scalar or explicit refusal; no clamping of authored values. */
  const scalar = (key: string, initial: number, min: number, max: number, integer = false) => {
    const value = take(key, initial);
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < min ||
      value > max ||
      (integer && !Number.isInteger(value))
    )
      throw new TradeFault("conflict", key + " outside the supported interval");
    return value;
  };
  /** @param key - Physical option. @param initial - Inferred presence. @returns Exact boolean. */
  const flag = (key: string, initial: boolean) => {
    const value = take(key, initial);
    if (typeof value !== "boolean") throw new TradeFault("unsupported", key + " must be boolean");
    return value;
  };
  /** @param key - Small motif family. @param options - Admissible silhouettes.
   * @param initial - Stock preference. @returns Chosen editable component. */
  const form = <T extends string>(key: string, options: readonly T[], initial: T): T => {
    const value = take(key, initial);
    for (const option of options) if (option === value) return option;
    throw new TradeFault("unsupported", "Unknown " + key);
  };
  /** @param key - Separate finish selector. @param chips - sRGB artist palette.
   * @returns Packed colour, with zero deliberately allowed. */
  const paint = (key: string, chips: readonly number[]) =>
    scalar(key, chips[Math.floor(sample(key) * chips.length)] ?? 0, 0, 0xffffff, true);

  // Merchant windows and a recessed entry need at least 5.58 m of ground wall.
  // The inn additionally keeps a 3 m through lane beside its eaves, a rear
  // service bay and a turning space. A mobile counter has no accommodation.
  const wMin = stall ? 2.6 : inn ? 10.4 : 6.6,
    dMin = stall ? 2.2 : inn ? 13 : 8;
  const wMax = stall ? 5 : inn ? 17 : 13,
    dMax = stall ? 4 : inn ? 22 : 17;
  const width = scalar(
    "width",
    Math.min(c.maxWidth ?? wMin + sample("w") * (wMax - wMin) * 0.74, wMax),
    wMin,
    wMax,
  );
  const depth = scalar(
    "depth",
    Math.min(c.maxDepth ?? dMin + sample("d") * (dMax - dMin) * 0.72, dMax),
    dMin,
    dMax,
  );
  if (width > (c.maxWidth ?? Infinity) || depth > (c.maxDepth ?? Infinity))
    throw new TradeFault("conflict", "The complete lease must fit the site");
  const floors = stall
    ? 1
    : scalar("floors", sample("levels") < 0.32 + 0.24 * cost ? 3 : 2, 2, 3, true);
  const storeyHeight = stall
    ? 2.35
    : scalar("storeyHeight", 2.96 + 0.38 * sample("soffit") + 0.16 * cost, 2.9, 3.65);
  const laneWidth = inn ? scalar("laneWidth", 3.06 + 0.54 * sample("lane"), 2.8, 3.7) : 0;
  const yardDepth = inn
    ? scalar("yardDepth", Math.max(4.4, depth * (0.3 + 0.05 * sample("court"))), 4.2, depth - 7.7)
    : 0;
  const jetty = stall ? 0 : scalar("jetty", 0.09 + 0.16 * sample("jetty"), 0, 0.26);
  // Each eave has a 51 cm allowance for jetty, barge board and roof drip.
  // On the street reserve a further 1.1 m for the counter and hanging sign.
  const houseWidth = stall ? width : width - laneWidth - 1.02,
    houseDepth = stall ? depth : depth - yardDepth - 2.12;
  const houseX = -laneWidth / 2,
    houseZ = stall ? 0 : (yardDepth - 1.1) / 2;
  const ridgeAlongZ = stall
    ? false
    : flag("ridgeAlongZ", sample("end") < (houseWidth < 8 ? 0.82 : 0.48));
  const run = ridgeAlongZ ? houseWidth : houseDepth;
  const pitch = stall
    ? 0
    : scalar("pitch", Math.min(1.35, 0.72 + 0.4 * sample("slope") + 0.23 * snow), 0.55, 1.45);
  // Long cross-ridge ranges otherwise form oversized roofs over a modest home.
  const ridge = Math.min(6.8, (pitch * run) / 2);
  const bays = stall
    ? 0
    : scalar(
        "bays",
        Math.round(houseWidth / (1.92 + 0.55 * sample("bay"))),
        2,
        Math.floor(houseWidth / 1.55),
        true,
      );
  // Closed storage bays, close-studding and crossed panels change the
  // aperture rhythm independently of a given pigment or compass orientation.
  const joinery = stall
    ? ("plain" as const)
    : form(
        "joinery",
        ["close", "saltire", "plain"] as const,
        inn
          ? "close"
          : sample("braces") < 0.36
            ? "plain"
            : sample("braces") < 0.71
              ? "saltire"
              : "close",
      );
  const lucarne = !stall && flag("lucarne", inn || sample("loft") < 0.34);
  const doorRight = !stall && flag("doorRight", sample("entry") > 0.5);
  const shutters = !stall && flag("shutters", sample("wood") > 0.38);
  const chimney = !stall && flag("chimney", inn || sample("flue") > 0.25);
  const display =
    stall || flag("display", detail > 0 && sample("counter") < detail * (inn ? 0.62 : 0.94));
  const awning = flag(
    "awning",
    stall || (detail > 0 && sample("shade") < detail * (0.64 + 0.34 * warmth)),
  );
  const sign = !stall && flag("sign", detail > 0 && (inn || sample("board") < detail * 0.91));
  const wares = form("wares", stock, stock[Math.floor(sample("wares") * stock.length)] ?? "bread");
  const emblem = stall
    ? ("loaf" as const)
    : form(
        "emblem",
        signs,
        inn
          ? sample("drink") < 0.55
            ? "tankard"
            : "key"
          : wares === "fruit"
            ? "leaf"
            : wares === "bread"
              ? "loaf"
              : "key",
      );
  const canvasColour = paint("canvasColour", [0x664038, 0x37615b, 0x923d30, 0x2f516e, 0xa46f26]);
  const beamColour = paint("beamColour", [0x543429, 0x4a3530, 0x673324, 0x503d2d]);
  const woodColour = paint("woodColour", [0x9a623c, 0x946342, 0xad7b4f]);
  const wallColour = stall
    ? 0
    : paint("wallColour", [0xf0dbc0, 0xdba878, 0xe7ca8e, 0xd5d1b6, 0xc8b39c]);
  const stoneColour = stall ? 0 : paint("stoneColour", [0xa39481, 0xb6a793, 0x9d8d7c, 0xa39d92]);
  const roofColour = stall
    ? canvasColour
    : paint("roofColour", [0x843f30, 0x9c543d, 0x5c5451, 0x834733]);
  const wear = scalar("wear", 0.1 + 0.5 * sample("age"), 0, 1);
  const interior = !stall && flag("interior", false);
  if (remaining.size)
    throw new TradeFault("unsupported", "Unknown control: " + [...remaining].join(", "));
  return {
    kind,
    timber: true,
    ...(!stall && values.interior !== undefined && { interior }),
    width,
    depth,
    floors,
    storeyHeight,
    houseWidth,
    houseDepth,
    houseX,
    houseZ,
    laneWidth,
    yardDepth,
    jetty,
    ridgeAlongZ,
    ridge,
    pitch,
    roof: stall ? "cloth" : "gable",
    bays,
    joinery,
    lucarne,
    doorRight,
    shutters,
    chimney,
    display,
    awning,
    sign,
    wares,
    emblem,
    canvasColour,
    beamColour,
    woodColour,
    wallColour,
    stoneColour,
    roofColour,
    wear,
  } as const;
}
/** Flat wire-safe recipe shared with the settlement planner. */
export type TradeProfile = ReturnType<typeof tradeProfile>;
