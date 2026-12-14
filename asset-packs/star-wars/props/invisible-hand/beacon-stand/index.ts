import { model } from "../model";
import { block, medallion, slab, turned } from "../../shared/profiles";
import { post, side, yawed } from "../geometry";

/** The two stands in the reference are placements, not a paired mesh: each one
 * has its own ground shoes, shade count, height, lamp offset and tint. */
export const beacon = model(
  "beacon-stand",
  "Observation beacon",
  "Staggered signal lenses on a slender mast with three splayed feet.",
  [1.35, 4.45, 1.1],
  {
    shell: 0x414754,
    trim: 0x888796,
    shadow: 0x171b27,
    lamp: 0xec1733,
    mark: 0xff6840,
    warm: 0xffe9bf,
  },
  {
    lamps: [3, 1, 5, 1, "Lens count"],
    span: [0.64, 0.54, 0.83, 0.01, "Bank span"],
    stagger: [0.081, 0, 0.165, 0.001, "Outer lens drop"],
    length: [0.243, 0.132, 0.355, 0.001, "Lens length"],
    gauge: [0.75, 0.43, 1, 0.01, "Tube gauge"],
    shaft: [0.067, 0.035, 0.095, 0.001, "Mast radius"],
    fluke: [0.129, 0.074, 0.184, 0.001, "Foot rise"],
    spread: [0.41, 0.27, 0.44, 0.01, "Tripod reach"],
    cages: [true, "Diamond shade guards"],
    divisions: [4, 2, 8, 1, "Guard divisions"],
    guides: [true, "Guide light"],
    tips: [true, "Hot centres"],
  },
  [
    ["Window triplet", "Three ruby stems with a raised middle light.", {}],
    [
      "Wide crown",
      "Five amber lamps on a low steel stand.",
      {
        lamps: 5,
        stagger: 0.154,
        length: 0.191,
        span: 0.81,
        fluke: 0.166,
        gauge: 0.95,
        height: 3.35,
        width: 1.96,
        lamp: 0xff8928,
        mark: 0xffdb61,
        divisions: 3,
      },
    ],
    [
      "Blue marker",
      "Single long uncaged lamp and a short mast.",
      {
        lamps: 1,
        length: 0.335,
        shaft: 0.043,
        fluke: 0.086,
        spread: 0.31,
        height: 2.87,
        width: 1.13,
        depth: 0.9,
        lamp: 0x4bb4ff,
        mark: 0xbdf5ff,
        cages: false,
        guides: false,
        trim: 0x3c5d72,
      },
    ],
  ],
  (d, p) => {
    const r = p.shaft;
    // Shoes meet the floor at three addressable bearing pads. Keep the pivot
    // line just inboard of the outer lip so each probe remains on solid metal.
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3;
      const name = "leg" + String(i),
        reach = p.spread;
      const orient = (q: ReturnType<typeof block>) => yawed(q, angle);
      d.add(
        name + ".shoe",
        "foot",
        "shell",
        orient(block(0, 0.009, reach - 0.034, 0.197, 0.018, 0.103, 0.225)),
        {
          solid: true,
          foot: [Math.sin(angle) * (reach - 0.034), Math.cos(angle) * (reach - 0.034), 24],
        },
      );
      d.add(
        name + ".blade",
        "brace",
        "shell",
        orient(
          side(
            [
              [0, 0.035],
              [reach - 0.06, 0.012],
              [reach + 0.016, 0.018],
              [0.052, p.fluke],
              [0, p.fluke],
            ],
            -0.088,
            0.088,
          ),
        ),
        { solid: true },
      );
      d.add(
        name + ".ridge",
        "edge",
        "trim",
        orient(
          side(
            [
              [0.037, p.fluke - 0.017],
              [reach - 0.032, 0.018],
              [reach - 0.017, 0.019],
              [0.037, p.fluke - 0.008],
            ],
            -0.03,
            0.03,
          ),
        ),
        { last: 1 },
      );
      d.add(
        name + ".web",
        "support",
        "shadow",
        orient(
          side(
            [
              [0.021, 0.006],
              [reach - 0.093, 0.013],
              [0.021, p.fluke * 0.8],
            ],
            -0.052,
            0.052,
          ),
        ),
        { last: 1 },
      );
    }
    const top = 0.978,
      low = top - p.length - p.stagger;
    d.add(
      "mast",
      "pylon",
      "shell",
      turned(
        [
          [0.022, r * 1.81, r * 2.22],
          [p.fluke + 0.039, r * 1.72, r * 2.11],
          [p.fluke + 0.061, r, r],
          [low + 0.53 * p.length, r * 0.73, r * 0.896],
        ],
        16,
      ),
      { solid: true },
    );
    d.add(
      "cuff",
      "collar",
      "shadow",
      post(0, 0, r * 1.895, r * 2.32, p.fluke - 0.037, p.fluke + 0.046),
      { last: 1 },
    );
    if (p.guides) {
      d.add("guide", "strip", "warm", block(0, p.fluke + 0.007, r * 2.325, r * 0.41, 0.067, 0.011));
      d.add(
        "rib",
        "rib",
        "trim",
        block(0, (p.fluke + low + 0.075) / 2, r * 0.88, r * 0.31, low - p.fluke - 0.075, r * 0.44),
        { last: 1 },
      );
    }
    // A short spine behind the lamps leaves their bright front faces continuous.
    const pitch = p.span / Math.max(1, p.lamps - 1),
      radius = Math.min(0.094, pitch * 0.359) * p.gauge;
    const join = low + p.length * 0.49;
    if (p.lamps > 1)
      d.add("yoke", "rail", "shadow", block(0, join, 0, p.span + 0.059, 0.022, 0.075), {
        solid: true,
      });
    for (let i = 0; i < p.lamps; i++) {
      const index = i - (p.lamps - 1) * 0.5,
        x = index * pitch;
      const step = p.lamps === 1 ? 0 : (2 * Math.abs(index)) / (p.lamps - 1);
      const b = top - p.length - p.stagger * step,
        t = b + p.length;
      const id = "lamp" + String(i),
        z = 0.118,
        rZ = radius * 1.21;
      const socket = Math.max(join, b + 0.019);
      // For a large custom stagger the upper lamp may no longer touch the cross
      // bar. Give each housing its own rear riser spanning both attachment points.
      d.add(
        id + ".socket",
        "socket",
        "shell",
        block(x, (join + socket) / 2, 0.037, radius * 1.12, 0.033 + socket - join, 0.155),
        { solid: true },
      );
      d.add(id + ".lens", "lens", "lamp", post(x, z, radius * 0.75, rZ * 0.75, b, t, 16), {
        solid: true,
      });
      for (const hand of [-1, 1]) {
        const y = hand > 0 ? t : b,
          end = id + (hand > 0 ? ".head" : ".toe");
        d.add(end, "cap", "shadow", post(x, z, radius * 1.17, rZ * 1.17, y - 0.021, y + 0.021, 16));
        d.add(
          end + ".face",
          "light",
          "lamp",
          medallion(x, y, radius * 0.96, 0.019, z + rZ * 0.63, z + rZ * 1.25),
        );
        if (p.tips)
          d.add(
            end + ".centre",
            "light",
            "mark",
            medallion(x, y, radius * 0.467, 0.01, z + rZ * 1.24, z + rZ * 1.34),
            { last: 1 },
          );
        if (p.cages)
          d.add(
            end + ".side",
            "rail",
            "shadow",
            block(x + hand * 0.827 * radius, (b + t) / 2, z, radius * 0.256, p.length, 0.055),
            { last: 1 },
          );
      }
      if (p.cages)
        for (let j = 0; j < p.divisions; j++) {
          // The foreground zigzags follow the tube; they are not broad black
          // bands baked onto the lens or light emitted into the surrounding room.
          const inc = (p.length - 0.043) / p.divisions,
            lo = b + 0.0215 + j * inc,
            hi = lo + inc;
          for (const hand of [-1, 1]) {
            const left = x + hand * radius * 0.7,
              fillet = radius * 0.164;
            d.add(
              id + ".guard" + String(j) + (hand < 0 ? "L" : "R"),
              "grille",
              "shadow",
              slab(
                [
                  [left - fillet, lo],
                  [left + fillet, lo],
                  [2 * x - left + fillet, hi],
                  [2 * x - left - fillet, hi],
                ],
                z + rZ * 0.49,
                z + rZ * 0.79,
              ),
              { last: 0 },
            );
          }
        }
    }
  },
);
