import type { Assembly } from "../construction/assembly";
import type { V } from "../construction/frame";
import {
  count,
  finish,
  range,
  tint,
  toggle,
  wood,
  type Values,
} from "../construction/inputs";
import { register } from "../construction/provider";

// Independent little assemblies are packed in metres along local +X. +Z is
// always the water side; all fronts can therefore share a coastal bearing.
const controls = {
  shades: count("Sunshades", 1, 0, 4),
  radius: range("Canopy radius", 1.45, 0.9, 1.95, 0.05, "m"),
  clearance: range("Hem clearance", 1.95, 1.6, 2.4, 0.05, "m"),
  pitch: range("Canopy rise", 0.52, 0.2, 0.8, 0.02, "m"),
  pairs: count("Panel pairs", 5, 3, 8),
  striped: toggle("Alternating gores", true),
  chairs: count("Recliners per shade", 2, 0, 2),
  recline: range("Backrest rise", 0.42, 0.18, 0.58, 0.02, "m"),
  table: toggle("Side table", true),
  hire: toggle("Rental counter", false),
  watch: toggle("Raised lookout", false),
  deck: range("Observation deck height", 1.84, 1.2, 2.6, 0.04, "m"),
  overhang: range("Sun visor", 0.43, 0.25, 0.7, 0.01, "m"),
  flag: toggle("Signal pennant", true),
  net: toggle("Volleyball court", false),
  span: range("Net span", 8, 5, 10, 0.2, "m"),
  top: range("Playing height", 2.35, 1.9, 2.6, 0.05, "m"),
  boards: count("Surfboards on rack", 0, 0, 6),
  gap: range("Aisle width", 0.95, 0.45, 2.5, 0.05, "m"),
  ...finish,
  wood,
  paint: tint("Canvas and siding", 0xd0442d),
  trim: tint("Stripe and rails", 0xfff8dd),
  metal: tint("Steel coating", 0x244658),
  priority: tint("Flag and board edge", 0xffb230),
};
type Settings = Values<typeof controls>;
const close = { last: 0, solid: false } as const,
  mid = { last: 1, solid: false } as const;

/** @param w - Shared stock assembly. @param p - Recline and finishes.
 * @param id - Separate chair address. @param x - Side position in metres.
 * The raised sling has a separate frame so it cannot float at Far. */
function recliner(w: Assembly, p: Settings, id: string, x: number) {
  const slope = p.recline;
  w.box(id, "seat", "sling", "trim", [x, 0.33, 0.35], [0.62, 0.065, 1.2]);
  w.rod(
    id,
    "back",
    "sling",
    "trim",
    [x, 0.33, -0.24],
    [x, 0.33 + slope, -0.83],
    [0.032, 0.31],
    {},
    false,
  );
  for (const [i, z] of [-0.17, 0.77].entries()) {
    const foot = id + "." + String(i);
    w.foot(foot, [x, 0, z]);
    w.box(
      id,
      "base",
      "runner." + String(i),
      "wood",
      [x, 0.15, z],
      [0.53, 0.3, 0.066],
    );
  }
  for (const [i, d] of [-0.24, 0.24].entries()) {
    w.rod(
      id,
      "rail",
      "side." + String(i),
      "wood",
      [x + d, 0.3, -0.25],
      [x + d, 0.3, 0.96],
      0.033,
      mid,
    );
    w.rod(
      id,
      "band",
      "line." + String(i),
      "paint",
      [x + d, 0.37, -0.24],
      [x + d, 0.37 + slope, -0.83],
      [0.002, 0.026],
      mid,
      false,
    );
  }
  w.box(
    id,
    "back",
    "pillow",
    "paint",
    [x, 0.355 + slope, -0.78],
    [0.49, 0.117, 0.18],
    mid,
  );
}

/** @param w - Member sink. @param p - Individual canopy and seat controls.
 * @param id - Stable bay. @param x - Pole axis, metres.
 * Each tapered gore spans its chord and slopes towards the finial. The tiny
 * central overlap is completely under the cap, leaving no open pinholes. */
function shade(w: Assembly, p: Settings, id: string, x: number) {
  const n = p.pairs * 2,
    half = Math.PI / n,
    r = p.radius * Math.cos(half),
    h = p.clearance,
    H = h + p.pitch;
  w.foot(id, [x, 0, 0]);
  w.datum(id, [x, h, 0]);
  w.rod(id, "post", "pole", "metal", [x, 0, 0], [x, H, 0], 0.038);
  w.rod(
    id,
    "cap",
    "crown",
    "paint",
    [x, H - 0.045, 0],
    [x, H + 0.085, 0],
    0.097,
    { taper: 0.6 },
  );
  for (let k = 0; k < n; k++) {
    const a = 2 * k * half,
      key = String(k),
      finish = k % 2 && p.striped ? "trim" : "paint";
    const edge: V = [x + r * Math.cos(a), h, r * Math.sin(a)],
      width = p.radius * Math.sin(half);
    w.rod(
      id,
      "hood",
      key,
      finish,
      edge,
      [
        x + 0.027 * r * Math.cos(a),
        H - p.pitch * 0.027,
        0.027 * r * Math.sin(a),
      ],
      [0.018, width],
      { taper: 0.027, solid: false },
      false,
    );
    // A roll over the outer chord reads as cloth thickness, not a second disc.
    w.box(
      id,
      "rim",
      key,
      finish,
      [edge[0], h - 0.05, edge[2]],
      [2 * width, 0.105, 0.015],
      {
        angle: a + Math.PI / 2,
        ...mid,
      },
    );
    w.rod(
      id,
      "rib",
      key,
      "metal",
      [x, h - 0.21, 0],
      [
        x + 0.73 * r * Math.cos(a),
        h + 0.26 * p.pitch - 0.015,
        0.73 * r * Math.sin(a),
      ],
      0.012,
      close,
    );
  }
  for (let i = 0; i < p.chairs; i++)
    recliner(w, p, id + ".chair." + String(i), x + (i ? -0.65 : 0.65));
  if (p.table)
    w.rod(id, "seat", "table", "wood", [x, 0.41, 0], [x, 0.47, 0], 0.26, mid);
}

/** @param w - Fittings. @param p - Observation, visor and flag settings.
 * @param x - Cabin axis. Place the access ladder at the rear, clear of the
 * front railing. The wraparound windows retain the original four posts. */
function tower(w: Assembly, p: Settings, x: number) {
  const id = "station",
    h = p.deck,
    H = h + 2.17;
  w.datum(id, [x, h, 1.48]);
  w.box(id, "floor", "deck", "wood", [x, h - 0.1, 0], [3.65, 0.2, 3.95]);
  for (const [i, u] of [-1.36, 1.36].entries()) {
    const key = String(i);
    for (const [j, z] of [-1.3, 1.3].entries()) {
      const post = key + "." + String(j);
      w.foot(post, [x + u, 0, z]);
      w.box(id, "post", post, "wood", [x + u, h * 0.5, z], [0.19, h, 0.19]);
      w.box(
        id,
        "mullion",
        post,
        "trim",
        [x + u, h + 1.47, z * 0.78 - 0.37],
        [0.11, 1.4, 0.11],
      );
      w.rod(
        id,
        "brace",
        post,
        "wood",
        [x + u, 0.12, z],
        [x + u, h - 0.12, -z],
        [0.072, 0.07],
        mid,
        false,
      );
      w.box(
        id,
        "post",
        "rail." + post,
        "trim",
        [x + u, h + 0.47, 1.28 + z * 0.36],
        [0.08, 0.95, 0.08],
        mid,
      );
    }
    w.box(
      id,
      "band",
      "porch." + key,
      "trim",
      [x, h + 0.55 + u * 0.25, 1.76],
      [2.84, 0.07, 0.07],
      mid,
    );
    w.box(
      id,
      "rail",
      key,
      "trim",
      [x + u, h + 0.9, 1.28],
      [0.08, 0.09, 1.06],
      mid,
    );
    w.rod(
      id,
      "rail",
      "access." + key,
      "wood",
      [x + 0.35 * u, 0, -2.65],
      [x + 0.35 * u, h, -1.81],
      0.054,
    );
    w.rod(
      id,
      "brace",
      "cross." + key,
      "wood",
      [x + u, 0.1, 1.29],
      [x - u, h - 0.15, 1.29],
      [0.072, 0.065],
      mid,
      false,
    );
  }
  const steps = Math.ceil(h / 0.27);
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    w.box(
      id,
      "stave",
      "step." + String(i),
      "wood",
      [x, h * t, -2.65 + 0.84 * t],
      [1.03, 0.066, 0.23],
    );
  }
  w.box(
    id,
    "block",
    "cabin",
    "paint",
    [x, h + 0.465, -0.37],
    [2.84, 0.93, 2.13],
  );
  w.box(id, "band", "sill", "trim", [x, h + 0.95, -0.37], [3.03, 0.13, 2.28]);
  w.box(id, "pane", "wrap", "glass", [x, h + 1.55, -0.37], [2.73, 1.07, 2.02]);
  w.box(id, "mullion", "front", "trim", [x, h + 1.55, 0.65], [0.07, 1.08, 0.1]);
  w.box(
    id,
    "roof",
    "visor",
    "trim",
    [x, H - 0.035, -0.23],
    [2.84 + 2 * p.overhang, 0.18, 2.42 + 2 * p.overhang],
  );
  w.box(
    id,
    "roof",
    "top",
    "paint",
    [x, H + 0.075, -0.23],
    [2.74 + 2 * p.overhang, 0.09, 2.32 + 2 * p.overhang],
  );
  for (let i = 1; i < 6; i++)
    w.box(
      id,
      "stave",
      "plank." + String(i),
      "wood",
      [x, h + i * 0.15, 0.701],
      [2.8, 0.013, 0.021],
      close,
    );
  if (p.flag) {
    w.rod(
      id,
      "post",
      "mast",
      "metal",
      [x + 1.14, H, -0.94],
      [x + 1.14, H + 1.67, -0.94],
      0.035,
    );
    w.rod(
      id,
      "shield",
      "flag",
      "priority",
      [x + 1.14, H + 1.31, -0.94],
      [x + 2.23, H + 1.24, -0.87],
      [0.31, 0.015],
      { taper: 0.12, solid: false },
      false,
    );
  }
}

/** @param w - Shared frame. @param p - Player span and height controls.
 * @param x - Midpoint. Keep the playing area unobstructed: mesh cords
 * are dressing, only the two uprights are physical blockers. */
function court(w: Assembly, p: Settings, x: number) {
  const id = "court",
    r = p.span * 0.5,
    H = p.top;
  w.datum(id, [x, H, 0]);
  for (const [i, d] of [-r, r].entries()) {
    w.foot("post." + String(i), [x + d, 0, 0]);
    w.rod(
      id,
      "post",
      "end." + String(i),
      "paint",
      [x + d, 0, 0],
      [x + d, H + 0.21, 0],
      0.072,
    );
    w.rod(
      id,
      "cap",
      "end." + String(i),
      "trim",
      [x + d, H + 0.18, 0],
      [x + d, H + 0.29, 0],
      0.077,
    );
    w.box(
      id,
      "collar",
      "pad." + String(i),
      "priority",
      [x + d, 0.55, 0],
      [0.179, 1.1, 0.18],
      mid,
    );
  }
  for (let i = 0; i <= 6; i++) {
    const tape = i === 0 || i === 6;
    w.box(
      id,
      tape ? "band" : "cable",
      "course." + String(i),
      tape ? "trim" : "metal",
      [x, H - i * 0.15, 0],
      [2 * r, tape ? 0.064 : 0.014, 0.018],
      { last: tape ? 2 : 1, solid: false },
    );
  }
  const n = Math.ceil(p.span / 0.2);
  for (let i = 1; i < n; i++)
    w.box(
      id,
      "cable",
      "cord." + String(i),
      "metal",
      [x - r + (p.span * i) / n, H - 0.45, 0],
      [0.014, 0.9, 0.014],
      i % 3 ? close : mid,
    );
}

/** @param w - Structural rack. @param p - Board count and pigments.
 * @param x - Centre line. Fins and contrasting rails remain optional detail. */
function rack(w: Assembly, p: Settings, x: number) {
  const id = "surf",
    r = (p.boards * 0.65 + 0.14) / 2;
  w.datum(id, [x, 1, 0.12]);
  for (const [j, d] of [-r, r].entries()) {
    const key = String(j);
    w.foot("frame." + key, [x + d, 0, 0]);
    w.box(id, "base", key, "wood", [x + d, 0.052, 0], [0.14, 0.104, 0.91]);
    w.box(id, "post", key, "wood", [x + d, 0.61, -0.13], [0.106, 1.2, 0.106]);
  }
  for (const [j, h] of [0.12, 1.05].entries())
    w.box(id, "rail", String(j), "wood", [x, h, -0.12], [r * 2, 0.13, 0.11]);
  for (let i = 0; i < p.boards; i++) {
    const u = x + (i - (p.boards - 1) * 0.5) * 0.65,
      H = 1.78 + 0.135 * ((i * 17 + 5) % 4);
    const key = String(i),
      finish = i % 2 ? "paint" : "priority";
    w.plate(
      id,
      "blade",
      key,
      finish,
      [u, 1.2, 0.003],
      [0.56, H, 0.14],
      [
        [0, 1],
        [0.61, 0.89],
        [0.92, 0.56],
        [1, 0.09],
        [0.79, -0.82],
        [0.58, -1],
        [-0.58, -1],
        [-0.79, -0.82],
        [-1, 0.09],
        [-0.92, 0.56],
        [-0.61, 0.89],
      ],
    );
    w.box(
      id,
      "band",
      key,
      "trim",
      [u, 1.18, 0.078],
      [0.068, 0.8 * H, 0.012],
      mid,
    );
    w.rod(
      id,
      "finial",
      key,
      "metal",
      [u, 1.2 - 0.38 * H, 0.07],
      [u, 1.2 - 0.33 * H, 0.29],
      [0.09, 0.016],
      { ...close, taper: 0.18 },
      false,
    );
    w.box(
      id,
      "base",
      "shoe." + key,
      "wood",
      [u, (1.2 - 0.5 * H) / 2, 0],
      [0.34, 1.2 - 0.5 * H, 0.4],
    );
  }
}

/** @param w - Shared seating and rental stock. @param x - Counter axis.
 * A shaded counter faces the beach; the rear is a closed timber screen. */
function booth(w: Assembly, x: number) {
  const id = "hire";
  w.datum(id, [x, 1, 0.85]);
  w.box(id, "base", "deck", "wood", [x, 0.06, 0], [3.85, 0.12, 2.52]);
  w.box(id, "block", "case", "paint", [x, 0.6, 0.1], [3.36, 1, 1.84]);
  w.box(id, "band", "counter", "wood", [x, 1.1, 0.2], [3.61, 0.1, 2.24]);
  w.box(id, "block", "rear", "paint", [x, 1.66, -0.91], [3.45, 1.5, 0.15]);
  for (const [i, u] of [-1.7, 1.7].entries()) {
    const key = String(i);
    w.foot("rental." + key, [x + u, 0, 0]);
    w.box(
      id,
      "post",
      "upright." + key,
      "trim",
      [x + u, 1.24, 0.94],
      [0.1, 2.48, 0.12],
    );
    w.box(
      id,
      "post",
      "rear." + key,
      "trim",
      [x + u, 1.24, -0.94],
      [0.12, 2.48, 0.12],
    );
    w.box(
      id,
      "band",
      "side." + key,
      "wood",
      [x + u, 1.39, 0.04],
      [0.12, 0.54, 1.82],
      mid,
    );
  }
  w.box(id, "roof", "canopy", "trim", [x, 2.5, 0.14], [3.94, 0.14, 2.79]);
  w.box(id, "roof", "crown", "paint", [x, 2.61, 0.11], [3.8, 0.11, 2.68]);
  w.box(id, "band", "awning", "paint", [x, 2.36, 1.48], [3.92, 0.23, 0.13]);
  for (let i = 0; i < 7; i++)
    w.box(
      id,
      "band",
      "valance." + String(i),
      "trim",
      [x - 1.68 + i * 0.56, 2.36, 1.56],
      [0.28, 0.23, 0.04],
      mid,
    );
  for (let i = 0; i < 4; i++)
    w.box(
      id,
      "band",
      "counter." + String(i),
      "trim",
      [x, 0.29 + i * 0.21, 1.036],
      [3.36, 0.029, 0.034],
      close,
    );
  w.box(
    id,
    "shield",
    "rates",
    "metal",
    [x + 0.68, 1.75, -0.8],
    [1.36, 0.85, 0.09],
    mid,
  );
  for (let i = 0; i < 4; i++)
    w.box(
      id,
      "band",
      "panel." + String(i),
      "trim",
      [x + 0.62, 1.5 + i * 0.16, -0.738],
      [i % 2 ? 0.94 : 0.76, 0.035, 0.035],
      close,
    );
}

class BeachStock {
  readonly controls = controls;
  /** @param w - Caller-owned lease. @param p - Checked physical increments.
   * A bare card with all attractions disabled remains a single recliner. */
  compose(w: Assembly, p: Settings) {
    const bays: { width: number; create: (x: number) => void }[] = [];
    if (p.hire)
      bays.push({
        width: 3.96,
        create: (x) => {
          booth(w, x);
        },
      });
    if (p.watch)
      bays.push({
        width: 4.7,
        create: (x) => {
          tower(w, p, x);
        },
      });
    if (p.boards)
      bays.push({
        width: p.boards * 0.65 + 0.28,
        create: (x) => {
          rack(w, p, x);
        },
      });
    if (p.net)
      bays.push({
        width: p.span + 0.22,
        create: (x) => {
          court(w, p, x);
        },
      });
    for (let i = 0; i < p.shades; i++)
      bays.push({
        width: 2 * Math.max(1, p.radius),
        create: (x) => {
          shade(w, p, "shade." + String(i), x);
        },
      });
    if (!bays.length) {
      w.datum("sling", [0, 0.34, 0]);
      recliner(w, p, "sling", 0);
      return;
    }
    let cursor =
      -0.5 *
      (bays.reduce((sum, b) => sum + b.width, 0) + p.gap * (bays.length - 1));
    for (const b of bays) {
      b.create(cursor + 0.5 * b.width);
      cursor += b.width + p.gap;
    }
  }
}
export default register(new BeachStock(), {
  id: "beach",
  name: "Beach amenities",
  category: "Waterfront",
  kg: 85,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description:
    "Build a stretch of shade, raised lookout, surf rack or volleyball installation. Face +Z towards the water.",
  presets: [
    ["Sun deck", "Striped canopy, two reclining chairs and pole table.", {}],
    [
      "Lifeguard station",
      "Glazed lookout on piles with a pennant and rear ladder.",
      { watch: true, shades: 0, paint: 0x219faf },
    ],
    [
      "Surf rental",
      "A line of waxed surfboards in a braced wooden rack.",
      { boards: 5, shades: 0, paint: 0x1696ab },
    ],
    [
      "Volleyball",
      "Regulation-length playing net and padded uprights.",
      { net: true, shades: 0, span: 8.4, paint: 0x197cae },
    ],
  ],
});
