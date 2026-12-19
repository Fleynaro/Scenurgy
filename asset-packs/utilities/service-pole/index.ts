import { poleArm, studSocket } from "./sockets";
import {
  choice,
  colour,
  count,
  dial,
  finishes,
  metres,
  option,
  type Inputs,
} from "../construction/controls";
import { type Fixture, roll, up, yaw } from "../construction/fixture";
import { register } from "../construction/provider";

const fields = {
  height: metres("Mast height", 6.45, 3.25, 12, 0.05),
  radius: metres("Lower mast radius", 0.135, 0.08, 0.26, 0.005),
  taper: dial("Top / bottom radius", 0.62, 0.38, 1),
  stock: choice("Shaft stock", "wood", "body", "stone"),
  squared: option("Squared shaft", false),
  boot: dial("Base boot height fraction", 0.115, 0, 0.32, 0.005),
  collars: count("Mast ferrules", 3, 0, 8),
  levels: count("Crossarm rows", 2, 1, 4),
  span: metres("Maximum crossarm span", 2.65, 1.45, 5.5, 0.05),
  stagger: dial("Narrowing toward top", 0.17, 0, 0.48),
  spacing: dial("Row separation / height", 0.095, 0.065, 0.14, 0.005),
  paired: count("Studs on each half arm", 2, 1, 4),
  reach: dial("Stud row reaches end", 0.88, 0.66, 0.95),
  fins: count("Ceramic skirts per stud", 3, 1, 5),
  brace: option("Diagonal gussets"),
  straps: option("Beam retaining straps"),
  wood: colour("Wood stain", 0x895330),
  stone: colour("Masonry tint", 0x9d9d95),
  ceramic: colour("Stud glaze", 0x82b8b3),
  ...finishes(0x4a5962, 0xb29461),
};
/** A detached prop: no spans, electrical connections or simulated wiring. */
class ServicePoleBuilder {
  readonly fields = fields;
  /** @param f - One transformed pole. @param p - Sparse inputs resolved by the common codec. */
  compose(f: Fixture, p: Inputs<typeof fields>) {
    const h = p.height,
      r = p.radius,
      shape = p.squared ? "box" : "round";
    f.foot("post");
    f.datum("tip", up(h));
    f.turned("shaft", "mast", "main", p.stock, up(h / 2), r, h, {
      taper: p.taper,
      shape,
    });
    if (p.boot > 0) {
      const b = h * p.boot;
      f.turned("shaft", "sleeve", "boot", "body", up(b / 2), r * 1.19, b, {
        shape,
        taper: 0.93,
      });
      f.turned("shaft", "band", "rim", "trim", up(b), r * 1.17, 0.19 * r, {
        shape,
        through: 1,
      });
    }
    f.turned(
      "shaft",
      "crown",
      "cap",
      "body",
      up(h + r * 0.18),
      r * p.taper * 1.13,
      r * 0.36,
      {
        shape,
        taper: 0.72,
      },
    );
    for (let i = 0; i < p.collars; i++) {
      const fraction = 0.36 + (0.25 * (i + 0.5)) / p.collars;
      f.turned(
        "shaft",
        "band",
        i,
        "inset",
        up(fraction * h),
        r * (1 + fraction * (p.taper - 1)) * 1.12,
        r * 0.17,
        { shape, through: 1 },
      );
    }
    for (let i = 0; i < p.levels; i++) {
      const group = "tier." + String(i);
      const { y, half, gauge, shoulder, pitch, radius } = poleArm(p, i);
      f.piece(
        group,
        "beam",
        "main",
        p.stock,
        [0, y, 0],
        [2 * half, gauge, gauge * 1.25],
      );
      if (p.straps)
        f.turned(
          group,
          "sleeve",
          "saddle",
          "body",
          up(y),
          1.18 * shoulder,
          gauge * 1.55,
          {
            shape,
          },
        );
      for (const side of [-1, 1]) {
        const arm = group + "." + String(side),
          dx = side * half * 0.68,
          dy = h * p.spacing * 0.76;
        if (p.brace)
          f.piece(
            arm,
            "brace",
            "lower",
            "body",
            [dx / 2, y - dy / 2, 0],
            [gauge * 0.39, Math.hypot(dx, dy), gauge * 0.52],
            { turn: roll(-Math.atan2(dx, dy)), through: 1 },
          );
        for (let j = 0; j < p.paired; j++) {
          const label = arm + "." + String(j);
          const { x } = studSocket(
            { y, half, gauge, shoulder, pitch, radius },
            side,
            j,
          );
          const at = y + gauge * 0.5,
            height = radius * 2.85;
          f.turned(
            label,
            "pin",
            "neck",
            "inset",
            [x, at + height / 2, 0],
            radius * 0.36,
            height,
            {
              shape: "fine",
              solid: false,
            },
          );
          for (let n = 0; n < p.fins; n++) {
            const length = height / (p.fins + 1);
            f.turned(
              label,
              "insulator",
              n,
              "ceramic",
              [x, at + length * (n + 0.74), 0],
              radius,
              length * 0.8,
              {
                shape: "fine",
                taper: 0.48,
                solid: false,
                through: n === 0 ? 2 : 1,
              },
            );
          }
          f.turned(
            label,
            "cap",
            "pin",
            "trim",
            [x, at + height, 0],
            radius * 0.57,
            radius * 0.55,
            {
              shape: "fine",
              turn: yaw(Math.PI / 4),
              through: 1,
            },
          );
        }
      }
    }
  }
}
export default register(new ServicePoleBuilder(), {
  id: "service-pole",
  name: "Utility pole",
  category: "Service stock",
  kg: 145,
  description:
    "Tapered mast, graduated crossarms, gussets and individual glazed stud stacks.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Timber line", "Two rows and sea-green ceramic skirts.", {}],
    [
      "Bare spur",
      "Low unshod stock with one crossarm and plain pins.",
      {
        height: 3.75,
        radius: 0.11,
        boot: 0,
        collars: 0,
        levels: 1,
        paired: 1,
        span: 1.75,
        brace: false,
        straps: false,
        wear: 0.92,
        wood: 0x7e6856,
      },
    ],
    [
      "Cast arcade",
      "Square concrete mast, stacked red-brown glazes.",
      {
        height: 7.15,
        stock: "stone",
        squared: true,
        levels: 3,
        stagger: 0.33,
        paired: 3,
        span: 3.9,
        ceramic: 0xb26041,
        trim: 0x444751,
      },
    ],
    [
      "Relay tower",
      "Slim alloy profile with four levels of glazed pins.",
      {
        height: 10,
        span: 4.85,
        paired: 3,
        stock: "body",
        levels: 4,
        fins: 4,
        boot: 0.22,
        taper: 0.45,
        collars: 5,
        body: 0x617688,
        ceramic: 0xabcde5,
        trim: 0xf1a141,
        gloss: 0.82,
      },
    ],
  ],
});
