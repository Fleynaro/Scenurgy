import { decodeStrictJson } from "@scenurgy/contracts";
import type { Assembly } from "../construction/assembly";
import type { V } from "../construction/frame";
import {
  count,
  finish,
  lamp,
  pathInput,
  range,
  stockChoice,
  tint,
  toggle,
  wood,
  type Values,
} from "../construction/inputs";
import type { AssetConstruction } from "@scenurgy/asset-sdk";
import { markingCircuits, register } from "../construction/provider";

const controls = {
  routes: pathInput(
    "Custom sign blades",
    "[] for regular layout, or 1–8 [bearing in degrees, blade length m, route number 0–99]. Bearings +X toward +Z. Bottom first.",
  ),
  arms: count("Sign blades", 3, 1, 8),
  bearing: range("First bearing", 0, -180, 180, 1, "°"),
  turn: range("Incremental turn", 146, -180, 180, 1, "°"),
  clearance: range("Bottom edge height", 1.75, 0.65, 3.4, 0.01, "m"),
  thick: range("Board gauge", 0.042, 0.025, 0.096, 0.001, "m"),
  height: range("Board height", 0.23, 0.115, 0.32, 0.005, "m"),
  length: range("Board length", 0.96, 0.61, 1.74, 0.01, "m"),
  gap: range("Vertical clearance", 0.06, 0.018, 0.29, 0.001, "m"),
  nose: range("Arrowhead share", 0.17, 0, 0.25),
  radius: range("Shaft radius", 0.052, 0.035, 0.124, 0.001, "m"),
  taper: range("Pole tip / base", 0.88, 0.55, 1),
  cap: range("Terminal rise", 0.083, 0, 0.26, 0.001, "m"),
  post: stockChoice("Pole stock", "metal", "wood"),
  board: stockChoice("Board stock", "paint", "wood", "metal"),
  round: toggle("Round mast", true),
  trimLines: toggle("Outboard rules", true),
  number: count("First route number", 17, 0, 99),
  digits: toggle("Two-sided route numbers", true),
  glowing: toggle("Luminous markings", false),
  paint: tint("Board coating", 0x136b57),
  wood,
  ...finish,
  trim: tint("Fittings and unlit marks", 0xecc678),
  ...lamp,
};
type Settings = Values<typeof controls>;
interface Direction {
  /** Local yaw in degrees. */ readonly bearing: number;
  /** Span from post fitting to tip, metres. */ readonly length: number;
  /** Unsigned decimal, no arbitrary signage text. */ readonly number: number;
}
/** @param p - Bounded list permits independent turns, lengths and numbers.
 * A regular fallback never masks a malformed explicit site instruction. */
function layout(p: Settings): Direction[] {
  const list = decodeStrictJson(p.routes, {
    maxArrayItems: 32,
    maxNodes: 64,
    maxObjectFields: 1,
    maxBytes: 2048,
    maxDepth: 3,
  });
  if (!Array.isArray(list) || list.length > 8)
    throw RangeError("Expected up to eight blade records");
  if (!list.length)
    return Array.from({ length: p.arms }, (_, j) => ({
      bearing: p.bearing + p.turn * j,
      length: p.length,
      number: (p.number + j) % 100,
    }));
  return list.map((item: unknown) => {
    if (
      !Array.isArray(item) ||
      item.length !== 3 ||
      item.some((v) => typeof v !== "number" || !Number.isFinite(v))
    )
      throw RangeError("Invalid sign record");
    const bearing = Number(item[0]),
      length = Number(item[1]),
      number = Number(item[2]);
    if (
      Math.abs(bearing) > 180 ||
      length < 0.61 ||
      length > 1.74 ||
      !Number.isInteger(number) ||
      number < 0 ||
      number > 99
    )
      throw RangeError("Invalid bearing, length or route number");
    return { bearing, length, number };
  });
}
/** Seven strips in local (width, height) units. Each glyph is geometry
 * with a stable owner; no generated texture, external font or script. */
const segments = [
  [0, 1, 1, 0.16],
  [0.46, 0.5, 0.16, 0.9],
  [0.46, -0.5, 0.16, 0.9],
  [0, -1, 1, 0.16],
  [-0.46, -0.5, 0.16, 0.9],
  [-0.46, 0.5, 0.16, 0.9],
  [0, 0, 1, 0.16],
] as const;
const mask = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111] as const;
class DirectionPostBuilder {
  readonly controls = controls;
  /** Only actual lights, never painted substitutes or absent coarse markings. */
  practicals(p: Settings, stock: AssetConstruction, level: number) {
    return p.glowing ? markingCircuits(p, stock, level, "Route markings") : {};
  }
  /** @param w - Static fittings and optical faces. @param p - Local route directions. */
  compose(w: Assembly, p: Settings) {
    const arms = layout(p),
      r = p.radius,
      h = p.height,
      top = p.clearance + arms.length * (h + p.gap) + 0.035,
      vertical = (y: number): V => [0, y, 0],
      finish = p.glowing ? "light" : "trim";
    w.foot("mast", vertical(0));
    w.rod(
      "mast",
      "post",
      "pole",
      p.post,
      vertical(0),
      vertical(top),
      r,
      { taper: p.taper },
      p.round,
    );
    w.rod(
      "mast",
      "base",
      "shoe",
      p.post,
      vertical(0),
      vertical(p.clearance * 0.21),
      r * 1.64,
      { taper: 0.78 },
      p.round,
    );
    w.rod(
      "mast",
      "band",
      "foot",
      "trim",
      vertical(p.clearance * 0.16),
      vertical(p.clearance * 0.18),
      r * 1.45,
      { last: 1 },
      p.round,
    );
    if (p.cap > 0)
      w.rod(
        "mast",
        "cap",
        "tip",
        "trim",
        vertical(top),
        vertical(top + p.cap),
        r * 1.28,
        { taper: 0.14 },
        p.round,
      );
    for (const [j, arm] of arms.entries()) {
      const group = "blade." + String(j),
        y = p.clearance + j * (h + p.gap) + h / 2,
        angle = (arm.bearing * Math.PI) / 180,
        c = Math.cos(angle),
        s = Math.sin(angle),
        at = (u: number, v = 0, d = 0): V => [c * u - s * d, y + v, s * u + c * d],
        start = r * 1.12,
        end = start + arm.length,
        base = end - arm.length * p.nose,
        span = base - start;
      w.datum(group, at(end), angle);
      w.rod(
        group,
        "collar",
        "clamp",
        "trim",
        vertical(y - h * 0.42),
        vertical(y + h * 0.42),
        r * 1.34,
        {},
        p.round,
      );
      w.box(group, "shield", "face", p.board, at(start + span / 2), [span, h, p.thick], { angle });
      if (p.nose > 0)
        w.rod(
          group,
          "pointer",
          "tip",
          p.board,
          at(base),
          at(end),
          [h / 2, p.thick / 2],
          { taper: 0.037 },
          false,
        );
      // Above the minimum visible size a route is readable from either
      // direction. Mirror the local advance on the reverse face, not the
      // code. Every segment has a unique side/digit/strip address.
      for (const side of [-1, 1]) {
        const id = side === 1 ? "near" : "rear",
          d = side * (p.thick / 2 + 0.0018);
        if (p.trimLines)
          for (const sign of [-1, 1]) {
            w.box(
              group,
              "band",
              id + (sign === 1 ? ".top" : ".bottom"),
              finish,
              at(start + span * 0.53, h * 0.41 * sign, d),
              [span * 0.87, h * 0.05, 0.004],
              { angle, last: 1 },
            );
          }
        if (p.digits) {
          const chars = String(arm.number),
            unit = Math.min(h * 0.305, span * 0.17);
          for (let k = 0; k < chars.length; k++) {
            const ch = chars.charAt(k);
            const bits = mask[Number(ch)] ?? 0;
            for (const [m, [x, v, width, high]] of segments.entries()) {
              if (!(bits & (1 << m))) continue;
              const u =
                start + span * 0.52 + side * unit * (x + (k - (chars.length - 1) / 2) * 1.55);
              w.box(
                group,
                "glyph",
                id + "." + String(k) + "." + String(m),
                finish,
                at(u, v * unit, d),
                [width * unit, high * unit, 0.004],
                { angle, last: 1 },
              );
            }
          }
        }
        w.rod(
          group,
          "fastener",
          id,
          "trim",
          at(start + span * 0.09, 0, (side * p.thick) / 2),
          at(start + span * 0.09, 0, side * (p.thick / 2 + 0.006)),
          0.011,
          { last: 0, fine: true },
        );
      }
    }
  }
}
export default register(new DirectionPostBuilder(), {
  id: "direction-post",
  name: "Directional route posts",
  category: "Wayfinding",
  kg: 26,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description:
    "Clock each sign blade independently and place two-sided route digits on real tapered boards.",
  presets: [
    ["Canal walks", "Numbered paths with gold rules.", {}],
    [
      "Wooded fork",
      "Long unpainted arrows without route codes.",
      {
        routes: "[[0,1.35,0],[180,1.22,0]]",
        height: 0.175,
        thick: 0.063,
        post: "wood",
        board: "wood",
        round: false,
        clearance: 1.3,
        radius: 0.078,
        cap: 0.21,
        wood: 0x956041,
        trim: 0x382415,
        digits: false,
        trimLines: false,
        wear: 0.71,
      },
    ],
    [
      "Interchange",
      "Clocked transit codes on five square-ended tabs.",
      {
        routes: "[[0,1.2,44],[180,1.04,9],[37,0.81,3],[-151,0.92,73],[0,1.45,26]]",
        nose: 0,
        cap: 0,
        trimLines: false,
        trim: 0xf6f2df,
        paint: 0x1c4291,
        metal: 0x788a9a,
        gap: 0.023,
        height: 0.2,
      },
    ],
    [
      "Night marker",
      "Amber two-sided display on a wide reflective shaft.",
      {
        arms: 2,
        bearing: -23,
        turn: 179,
        radius: 0.084,
        glowing: true,
        board: "metal",
        light: 0xff8738,
        emission: 1.7,
        metal: 0x242f37,
        length: 1.13,
        height: 0.31,
        number: 61,
        cap: 0.015,
      },
    ],
  ],
});
