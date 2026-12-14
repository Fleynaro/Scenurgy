import { model } from "../model";
import { block, mapProfile, slab, turned, type Point } from "../../shared/profiles";
import { post, side } from "../geometry";

/** The observation seat is a piece of furniture, independent of the circular
 * platform below it. Most of the silhouette comes from the faceted back's
 * compound taper, the folded outer cheeks and the floating arm fascias. */
export const seat = model(
  "observation-seat",
  "Observation seat",
  "Tall, raked alloy chair on a short round pedestal, with inset upholstery and side inlays.",
  [1.4, 1.9, 1.5],
  {
    shell: 0x40434c,
    trim: 0x6b7081,
    shadow: 0x1a2029,
    cushion: 0x252531,
    blue: 0x4466dd,
    mark: 0xd88a42,
  },
  {
    rise: [0.29, 0.234, 0.365, 0.001, "Seat elevation"],
    pivot: [0.244, 0.169, 0.292, 0.001, "Pedestal radius"],
    rake: [0.12, 0.017, 0.189, 0.001, "Back rake per height"],
    crown: [0.276, 0.235, 0.376, 0.001, "Crown half-width"],
    bevel: [0.072, 0.047, 0.115, 0.001, "Crown cut"],
    padWidth: [0.65, 0.45, 0.73, 0.01, "Insert width"],
    head: [true, "Head cushion"],
    bands: [4, 1, 7, 1, "Upholstery courses"],
    arm: [0.159, 0.097, 0.218, 0.001, "Arm height"],
    reach: [0.42, 0.26, 0.5, 0.01, "Arm reach"],
    inlays: [true, "Arm inlays"],
    markers: [3, 0, 6, 1, "Arm indicator count"],
    fins: [4, 0, 8, 1, "Rear gills"],
  },
  [
    ["General’s quarters", "Dark split shell and recessed high back.", {}],
    [
      "Visitor",
      "Low chair with broad rust-coloured pad and no headrest.",
      {
        height: 1.31,
        width: 1.21,
        rise: 0.356,
        padWidth: 0.73,
        crown: 0.361,
        head: false,
        cushion: 0x7f4c39,
        bands: 2,
        markers: 0,
        arm: 0.116,
        reach: 0.29,
        inlays: false,
      },
    ],
    [
      "Ceremonial",
      "Tall silver arms, blue pads and amber indicators.",
      {
        shell: 0x87867e,
        trim: 0xc3ac68,
        cushion: 0x213951,
        blue: 0xffaa44,
        mark: 0xffedcb,
        bevel: 0.102,
        bands: 6,
        rake: 0.165,
        arm: 0.183,
        fins: 7,
        polish: 0.8,
      },
    ],
  ],
  (d, p) => {
    const y = p.rise,
      a = p.pivot;
    // Three stepped rings support the low seat pan. Only the lower disc
    // has a deck contact; the dais and its illuminated floor ring belong to
    // the host, not to a chair installed in another room.
    d.add(
      "foot",
      "foot",
      "shadow",
      turned(
        [
          [0, a, a],
          [0.024, a, a],
          [0.04, a * 0.932, a * 0.932],
        ],
        24,
      ),
      { solid: true, foot: [0, 0, 98] },
    );
    d.add(
      "hub",
      "hub",
      "shell",
      turned(
        [
          [0.027, a * 0.83, a * 0.83],
          [0.088, a * 0.87, a * 0.87],
          [y - 0.103, a * 0.79, a * 0.79],
        ],
        24,
      ),
      { solid: true },
    );
    d.add("ring", "ring", "trim", post(0, 0, a * 0.886, a * 0.886, 0.061, 0.074), { last: 1 });
    d.add("basket", "plate", "shadow", block(0, y - 0.102, 0.015, 0.835, 0.071, 0.702, 0.25), {
      solid: true,
    });
    d.add("pan", "plate", "shell", block(0, y - 0.063, 0.013, 0.927, 0.076, 0.75, 0.159), {
      solid: true,
    });
    d.add(
      "squab",
      "pad",
      "cushion",
      block(0, y - 0.026, 0.063, p.padWidth + 0.052, 0.052, 0.642, 0.119),
      { solid: true },
    );
    d.add("lip", "edge", "trim", block(0, y - 0.078, 0.389, 0.708, 0.015, 0.011), { last: 1 });

    // Profile coordinates below are in a common *raked* frame. The shell,
    // cushion, head pad and rear service gills share their depth offset; changing
    // back tilt must not detach the fabric or expose floating hardware.
    const back = (raw: ReturnType<typeof block>) =>
      mapProfile(raw, ([x, h, z]) => [x, h, z - (h - y) * p.rake]);
    const outline = (margin: number): Point[] => {
      const lo = y - 0.042 + margin,
        w = 0.444 - margin,
        c = p.crown - margin;
      return [
        [-w, lo],
        [w, lo],
        [w, y + 0.136],
        [c, 1 - p.bevel],
        [c - 0.038, 1 - margin],
        [-c + 0.038, 1 - margin],
        [-c, 1 - p.bevel],
        [-w, y + 0.136],
      ];
    };
    d.add("shell", "back", "shell", back(slab(outline(0), -0.371, -0.204)), { solid: true });
    d.add("backing", "back", "shadow", back(slab(outline(0.035), -0.379, -0.37)), { last: 1 });
    d.add("rim", "edge", "trim", back(slab(outline(0.024), -0.205, -0.187)), { last: 1 });
    const upper = p.head ? 0.774 : 0.916;
    // Channel count is independent from the shell and section widths. The
    // uninterrupted pad kept at distance is also the physical seatback.
    const width = (v: number) => p.padWidth * (1 - v * 0.411);
    const insert = (lo: number, hi: number, s: number, t: number) => {
      const row = (h: number) => width((h - y) / (upper - y)) * 0.5;
      const b = row(lo),
        c = row(hi);
      return back(
        slab(
          [
            [-b, lo],
            [b, lo],
            [c, hi],
            [-c, hi],
          ],
          s,
          t,
        ),
      );
    };
    d.add("insert", "pad", "cushion", insert(y, upper, -0.205, -0.154), { solid: true });
    for (let i = 0; i < p.bands; i++) {
      const pitch = (upper - y) / p.bands,
        lo = y + i * pitch + 0.002;
      d.add(
        "course" + String(i),
        "pad",
        "cushion",
        insert(lo, lo + pitch - 0.006, -0.156, -0.143),
        { last: 1 },
      );
    }
    if (p.head) {
      d.add(
        "head",
        "pad",
        "cushion",
        back(
          block(0, 0.851, -0.178, Math.min(p.crown * 1.37, p.padWidth * 0.58), 0.134, 0.094, 0.35),
        ),
        { solid: true },
      );
      d.add(
        "piping",
        "edge",
        "shadow",
        back(block(0, 0.85, -0.131, p.crown * 0.957, 0.009, 0.006)),
        { last: 0 },
      );
    }
    for (let j = 0; j < p.fins; j++) {
      const h = 0.524 + 0.032 * j;
      d.add(
        "rear" + String(j),
        "slat",
        "trim",
        back(block(0, h, -0.384, p.crown * 1.285, 0.011, 0.017)),
        { last: 0 },
      );
    }
    for (const sign of [-1, 1]) {
      const id = sign < 0 ? "left" : "right",
        x = sign * 0.424,
        top = y + p.arm;
      const u = sign * 0.352,
        v = sign * 0.499;
      // The side elevation has a long slanted return, not an extruded rectangle.
      // Its front and top landings remain usable for every allowed arm length.
      d.add(
        id + ".cheek",
        "shield",
        "shell",
        side(
          [
            [-0.48, y + 0.08],
            [-0.24, y - 0.041],
            [-0.16, y + 0.029],
            [-0.216, 0.875],
            [-0.405, 0.778],
          ],
          u * 0.79,
          v * 0.72,
        ),
        { solid: true },
      );
      d.add(
        id + ".arm",
        "arm",
        "shell",
        side(
          [
            [-0.422, y + 0.04],
            [-0.179, y - 0.095],
            [p.reach - 0.093, y - 0.061],
            [p.reach, top - 0.026],
            [p.reach - 0.027, top],
            [-0.252, top],
          ],
          u,
          v,
        ),
        { solid: true },
      );
      d.add(
        id + ".grip",
        "pad",
        "shadow",
        block(x, top + 0.005, (p.reach - 0.248) / 2, 0.142, 0.015, p.reach + 0.195, 0.14),
      );
      if (p.inlays) {
        d.add(
          id + ".fascia",
          "panel",
          "trim",
          side(
            [
              [-0.192, y + 0.012],
              [p.reach - 0.064, y + 0.041],
              [p.reach - 0.025, top - 0.025],
              [-0.219, top - 0.021],
            ],
            v,
            v * 1.009,
          ),
          { last: 1 },
        );
        d.add(
          id + ".seam",
          "strip",
          "shadow",
          block(sign * 0.503, top - 0.048, (p.reach - 0.291) / 2, 0.006, 0.006, p.reach + 0.113),
          { last: 0 },
        );
      }
      for (let i = 0; i < p.markers; i++) {
        const z = p.reach - 0.068 - i * 0.026;
        d.add(
          id + ".marker" + String(i),
          "key",
          i === 0 ? "mark" : "blue",
          block(x, top + 0.016, z, 0.057, 0.012, 0.016),
          { last: i === 0 ? 2 : 1 },
        );
      }
    }
  },
);
