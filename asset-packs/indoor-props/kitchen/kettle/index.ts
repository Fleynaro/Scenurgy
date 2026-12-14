import type { GalleryValues } from "@scenurgy/asset-sdk";
import { design, type Article } from "../../home/design";
import { pair, samples, tau, type Level, type P } from "../../home/forge";

const controls = {
  radius: [95, 67, 138, "Broadest radius of the kettle belly.", "mm"],
  height: [127, 93, 234, "Height to the lid seat.", "mm"],
  waist: [64, 48, 97, "Neck radius relative to the belly.", "%"],
  spout: [72, 18, 115, "Horizontal extension of the pourer.", "mm"],
  lift: [24, 8, 54, "Height of the mouth above the shoulder.", "mm"],
  bore: [14, 9, 21, "Outlet radius.", "mm"],
  arch: [82, 55, 128, "Clearance over the lid to the handle centre.", "mm"],
  grip: [10, 6, 15, "Radius of the wooden carry sleeve.", "mm"],
  finial: [14, 8, 22, "Width scale of the lid knob.", "mm"],
  copperSkirt: [0, 0, 9, "Copper cladding thickness; zero exposes the enamel.", "mm"],
  footHeight: [0, 0, 42, "Three raised hearth feet; zero leaves a flat bottom.", "mm"],
  bailGauge: [4, 0, 8, "Radius of the suspension loop. Set to zero to omit the bail.", "mm"],
  sideLoop: [0, 0, 84, "Rear grip projection. Zero removes the side loop.", "mm"],
  dock: [
    0,
    0,
    42,
    "Electrical dock height. Zero removes the dock and every powered component.",
    "mm",
  ],
  hotPlate: [7, 4, 11, "Thickness of the visible heater collar when docked.", "mm"],
  switches: [2, 0, 6, "Raised keys in the docked control bank."],
  graduations: [4, 0, 9, "Level marks on the water gauge; zero omits the window."],
  lightRings: [0, 0, 3, "Independent illuminated bands on the powered base."],
  beads: [2, 0, 4, "Decorative wires around the shoulder."],
} as const;

const recipe = {
  id: "kettle",
  category: "kitchen",
  name: "Kettle",
  description:
    "A formed kettle with a fitted lid, tapered spout and independent bail, side grip, fire feet and electrical dock.",
  tags: ["tea", "pot", "water", "bail"],
  palette: [0x276166, 0x58301d, 0xe8bd78],
  controls,
  defaultName: "Lagoon enamel",
  examples: [
    [
      "Campfire copper",
      "A low, wide body, long spout and a spare metal bail.",
      {
        body: 0xa55029,
        accent: 0x33251e,
        radius: 117,
        height: 109,
        spout: 90,
        grip: 7,
        beads: 0,
        arch: 69,
        wear: 32,
        footHeight: 25,
        copperSkirt: 4,
        bailGauge: 5,
        graduations: 0,
      },
    ],
    [
      "Electric jug",
      "Tall cordless jug with a low dock, two keys and rear grip.",
      {
        body: 0xe1e0d6,
        accent: 0x303533,
        trim: 0x86c9ca,
        dock: 21,
        radius: 84,
        height: 198,
        waist: 87,
        sideLoop: 60,
        bailGauge: 0,
        spout: 26,
        lift: 8,
        beads: 0,
        graduations: 7,
      },
    ],
    [
      "Countertop infuser",
      "Squat countertop kettle with a tall deck, bail handle and four buttons.",
      {
        body: 0x653237,
        accent: 0x323538,
        trim: 0xffcb77,
        dock: 35,
        radius: 105,
        height: 140,
        switches: 4,
        arch: 70,
        spout: 37,
        lightRings: 1,
        graduations: 3,
      },
    ],
    [
      "Orbital galley",
      "Stacked luminous rails, isolated grip and short outlet on a near-cylindrical shell.",
      {
        dock: 40,
        radius: 76,
        height: 164,
        body: 0x23364c,
        accent: 0x112431,
        trim: 0x39e5fc,
        bailGauge: 0,
        sideLoop: 51,
        grip: 14,
        lightRings: 3,
        switches: 5,
        graduations: 8,
        beads: 1,
        spout: 21,
        waist: 95,
        finial: 9,
      },
    ],
    [
      "Ivory kitchen",
      "Tall cream enamel, close neck and narrow pourer.",
      {
        body: 0xeee1c3,
        accent: 0x202831,
        trim: 0x99aaa8,
        radius: 82,
        height: 161,
        waist: 53,
        bore: 10,
        beads: 3,
        graduations: 0,
      },
    ],
  ],
  draw(f, p, soleRadius = 0) {
    const { radius: r, height: h } = p;
    const neck = (r * p.waist) / 100;
    // Feet are independent of the power train. A stand lifts the whole assembly;
    // the contact interface itself remains flush to the kettle bottom.
    if (p.footHeight > 0) {
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const foot = (s: number, y: number): P => [r * s * Math.cos(a), y, r * s * Math.sin(a)];
        const id = "support." + String(i),
          base = foot(0.74, 0),
          end = foot(0.63, p.footHeight + 2);
        if (soleRadius > 0) f.seatedRod(id, "iron", base, end, soleRadius, 8);
        else f.rod(id, "iron", base, end, 5, 8);
      }
    }
    f.lift = p.footHeight;
    if (p.dock > 0) {
      const h0 = p.dock;
      f.cyl("electric.base", "grip", r * 0.99, 0, h0, undefined, r * 0.92);
      f.cyl("electric.heater", "edge", r * 0.82, h0, h0 + p.hotPlate);
      f.ring("electric.contact", "brass", r * 0.82, h0 + p.hotPlate * 0.46, 1.6);
      for (let i = 0; i < p.lightRings; i++) {
        const t = (i + 1) / (p.lightRings + 1);
        f.ring(
          "electric.light." + String(i),
          "lumen",
          r * (0.99 - 0.07 * t),
          h0 * t,
          Math.min(1.6, h0 * 0.08),
        );
      }
      if (p.switches) {
        const z = r + 0.04 * r;
        f.panel("electric.panel", "grip", [0, h0 / 2, z - 8], [p.switches * 11 + 9, h0, 35], 5);
        for (let i = 0; i < p.switches; i++)
          f.panel(
            "electric.switch." + String(i),
            i === 0 ? "lumen" : "edge",
            [(i - (p.switches - 1) / 2) * 11, h0 + 1, z],
            [8, 3, 12],
            2,
          );
      }
      // The pilot and the rings are one electrical indication, not one
      // switch per polygon. A plain unlit dock has no such capability.
      if (f.live && p.trim && (p.lightRings || p.switches)) {
        const rings = Array.from({ length: p.lightRings }, (_, i) => "electric.light." + String(i));
        const firstRing = 1 / (p.lightRings + 1);
        const z = r * (0.99 - 0.07 * firstRing);
        const at: P = p.switches
          ? [-(p.switches - 1) * 5.5, f.lift + h0 + 2.5, r * 1.04]
          : [0, f.lift + h0 * firstRing, z];
        f.live.practical({
          id: "indicator",
          label: "Dock indicator",
          lens: p.switches ? "electric.switch.0" : "electric.light.0",
          linkedLenses: p.switches ? rings : rings.slice(1),
          at,
          color: p.trim,
          emission: 0.72,
          range: 0.12,
          intensity: 0.003,
          on: true,
        });
      }
      f.lift += h0 + p.hotPlate;
    }
    // Keep the historical sealed body for native builds. The live lid
    // reveals a low-cost inside return of the very same revolved wall.
    f.turn("shell", "enamel", [
      [0, 0],
      [0.78 * r, 0],
      [0.91 * r, 4],
      [r, 0.24 * h],
      [r, 0.53 * h],
      [0.93 * r, 0.73 * h],
      [0.8 * r, 0.88 * h],
      [neck, h],
      ...(f.live
        ? ([
            [neck - 4, h],
            [r * 0.8 - 4, h * 0.88],
            [r * 0.93 - 4, h * 0.73],
            [r - 4, h * 0.53],
            [r - 4, h * 0.24],
            [r * 0.91 - 4, 7],
            [0, 7],
          ] as const)
        : ([[0, h]] as const)),
    ]);
    if (p.copperSkirt > 0) {
      const t = p.copperSkirt;
      f.turn("cladding", "copper", [
        [r * 0.78, 0],
        [r * 0.91 + t, 4],
        [r + t, 0.24 * h],
        [r + t, 0.53 * h],
        [r * 0.93 + t, h * 0.73],
        [r * 0.93, h * 0.73],
      ]);
    }
    if (p.graduations) {
      const z = r + p.copperSkirt;
      f.panel("gauge", "glass", [0, h * 0.407, z], [15, h * 0.32, 5], 2);
      for (let i = 0; i < p.graduations && f.level < 2; i++)
        f.panel(
          "mark." + String(i),
          "edge",
          [1, h * (0.28 + (i * 0.245) / Math.max(1, p.graduations - 1)), z + 3],
          [i % 2 ? 6 : 10, 1.4, 1.5],
        );
    }
    f.ring("heel", "edge", r * 0.91, 5, 2.4);
    f.turn("lid", "enamel", [
      [0, h],
      [neck + 3, h],
      [neck + 3, h + 4],
      [neck * 0.68, h + 11],
      [0, h + 15],
    ]);
    f.ring("rim", "edge", neck + 3, h + 3, 2.3);
    f.turn("knob", "handle", [
      [0, h + 13],
      [p.finial * 0.48, h + 13],
      [p.finial * 0.55, h + 18],
      [p.finial, h + 23],
      [p.finial * 0.82, h + 30],
      [0, h + 30],
    ]);
    // Position the open end above the water line. A short inset dark bore and
    // a rolled edge read from above; the curve is not a straight tapered stick.
    const pour = (t: number): P => [
      r * (0.83 + 0.17 * t) + p.spout * t,
      h * 0.41 + (h * 0.59 + p.lift) * t ** 1.44,
      0,
    ];
    f.tube(
      "spout",
      "enamel",
      samples(f.steps, pour),
      (t) => p.bore * (1 + 0.82 * (1 - t) ** 2),
      f.steps + 4,
      false,
    );
    f.tube("cuff", "edge", [pour(0.94), pour(1.01)], p.bore + 1.3, f.steps + 4, false);
    const outlet = pour(1.01),
      shoulder = pour(0.94);
    const pitch = Math.atan2(outlet[1] - shoulder[1], outlet[0] - shoulder[0]);
    // Join both circumferences in the actual plane of the outlet. Capping
    // the spout with a disc would hide its inner wall from above.
    f.sheet("mouth-rim", "edge", 1, f.steps + 4, (u, v) => {
      const radius = p.bore + 1.3 - u * 2.2;
      const side = radius * Math.sin(v * tau);
      return [
        outlet[0] - side * Math.sin(pitch),
        outlet[1] + side * Math.cos(pitch),
        radius * Math.cos(v * tau),
      ];
    });
    f.tube("bore", "iron", [outlet, shoulder, pour(0.87)], p.bore - 0.9, f.steps + 4, false);
    f.rod("recess", "iron", pour(0.865), pour(0.88), p.bore, p.bore, f.steps + 4);
    // Bail lies in the plane of the spout but starts below the shoulder.
    const bow = (t: number): P => [
      0.84 * r * Math.cos(Math.PI * t),
      0.8 * h + (0.2 * h + p.arch) * Math.sin(Math.PI * t),
      0,
    ];
    if (p.bailGauge) {
      f.tube("bail", "edge", samples(f.steps, bow), p.bailGauge);
      f.tube(
        "carry-grip",
        "handle",
        samples(f.steps / 2, (t) => bow(0.28 + 0.44 * t)),
        p.grip,
      );
      for (const side of pair)
        f.orb("hinge." + String(side), "edge", [side * 0.84 * r, 0.8 * h, 0], [10, 12, 9], true);
    }
    if (p.sideLoop) {
      const rear = (t: number): P => [
        -r * 0.87 - (r * 0.13 + p.sideLoop) * Math.sin(t * Math.PI),
        h * (0.52 + 0.306 * Math.cos(t * Math.PI)),
        0,
      ];
      f.tube("rear-handle", "grip", samples(f.steps, rear), p.grip);
    }
    for (let i = 0; i < p.beads && f.level < 2; i++) {
      const t = 0.07 + i * 0.19;
      f.ring(
        "shoulder." + String(i),
        "edge",
        r * (1 - 0.07 * t) + p.copperSkirt,
        h * (0.53 + 0.2 * t),
        1.2,
      );
    }

    // Travel is perpendicular to both spout and handle. Include the
    // actual accumulated support height (feet + optional electric dock).
    f.live?.parkLid(["lid", "rim", "knob"], h + f.lift, r + neck + p.copperSkirt + 24);
  },
} satisfies Parameters<typeof design<typeof controls>>[0];

export default design(recipe);

// Registry-style native use only. Legacy editor files and the standard
// gallery still use their complete, original public parameter schema.
const seated = new Map<number, Article>();

/** Use an explicit flat sole radius in millimetres with the same native kettle.
 * The additional geometric setting does not declare a load or a power supply. */
export function buildSeatedKettle(values: GalleryValues, detail: Level, soleRadius: number) {
  if (
    !Number.isInteger(soleRadius) ||
    soleRadius < 1 ||
    soleRadius > 12 ||
    typeof values.footHeight !== "number" ||
    values.footHeight <= 0
  )
    throw RangeError("Flat soles require raised feet and a 1–12 mm radius");
  let article = seated.get(soleRadius);
  if (!article) {
    article = design({
      ...recipe,
      draw(f, p) {
        recipe.draw(f, p, soleRadius);
      },
    });
    seated.set(soleRadius, article);
  }
  return article.render(values, detail);
}
