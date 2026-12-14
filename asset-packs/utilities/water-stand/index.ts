import type { AssetConstruction } from "@scenurgy/asset-sdk";
import { pivots } from "../construction/motion";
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
import { type Fixture, phase, pitch, roll, up } from "../construction/fixture";
import { register } from "../construction/provider";
const fields = {
  height: metres("Pedestal height", 1.29, 0.81, 1.94),
  radius: metres("Column radius", 0.112, 0.075, 0.21, 0.001),
  column: choice("Column stock", "body", "stone"),
  sides: choice("Column section", "round", "hex", "box"),
  shoe: dial("Plinth / column radius", 1.55, 1.25, 2.32),
  mouldings: count("Foot mouldings", 3, 0, 5),
  flutes: count("Vertical ribs", 12, 0, 20),
  cap: dial("Top taper", 0.45, 0.18, 1),
  dual: option("Opposite outlet", false),
  tapHeight: dial("Tap station / height", 0.76, 0.68, 0.85),
  reach: metres("Stand-off past post", 0.235, 0.15, 0.43, 0.005),
  drop: metres("Spout drop", 0.075, 0.045, 0.13, 0.005),
  tapSize: metres("Spout radius", 0.022, 0.012, 0.036, 0.001),
  bowls: option("Recessed catch basins"),
  basinHeight: dial("Basin / height", 0.34, 0.22, 0.47),
  basin: dial("Basin radius / reach", 0.88, 0.65, 1),
  braces: option("Basin bracket"),
  stone: colour("Cast stone tint", 0xb7afa2),
  ...finishes(0x317068, 0xd9b66c),
};
/** A standalone exterior tap pedestal. The basin has actual depth;
 * no water, action, flow or interior plumbing is asserted. */
class WaterStandBuilder {
  readonly fields = fields;
  /** @param p - Stand reach and handle clearance. @param stock - Surveyed crossheads.
   * Limit the inward sweep on a short tap beside an oversized crown. The
   * forearm, spout, bowl and opposite tap must not move with the lever. */
  preview(p: Inputs<typeof fields>, stock: AssetConstruction) {
    const at = pivots(stock);
    const free = 0.51 * p.reach - 0.2 * p.radius - 0.58 * p.tapSize;
    const travel = Math.asin(Math.min(1, free / (2.86 * p.tapSize)));
    return {
      joints: (p.dual ? ["front", "rear"] : ["front"]).map((face) => {
        const handle = face + ".handle.cross";
        return {
          id: "tap",
          path: [face],
          label: face === "front" ? "Front tap" : "Rear tap",
          initial: 0,
          durationTicks: 37,
          motions: [handle, face + ".pin.neck"].map((root) => ({
            root,
            kind: "hinge" as const,
            pivot: at(handle),
            axis: [0, 1, 0] as const,
            radians: face === "front" ? travel : -travel,
          })),
        };
      }),
    };
  }

  /** @param f - Asset assembly. @param p - Independent post, tap and bowl settings. */
  compose(f: Fixture, p: Inputs<typeof fields>) {
    const r = p.radius,
      h = p.height,
      shape = p.sides,
      shoe = p.shoe * r;
    const y = p.tapHeight * h,
      b = p.basinHeight * h,
      R = p.basin * p.reach,
      t = p.tapSize;
    if (p.bowls && b + t * 1.45 >= y - p.drop) throw RangeError("Basin intersects the spout");
    f.foot("post");
    f.datum("top", up(h));
    f.turned("base", "foot", "plinth", p.column, up(0.065 * h), shoe, 0.13 * h, {
      shape,
      taper: 1.16 / p.shoe,
    });
    f.turned("post", "column", "shaft", p.column, up(0.52 * h), r, 0.78 * h, { shape });
    f.turned("post", "collar", "head", "trim", up(0.916 * h), r * 1.2, 0.044 * h, { shape });
    f.turned("post", "crown", "finial", p.column, up(0.969 * h), r * 1.18, 0.062 * h, {
      shape,
      taper: p.cap,
    });
    for (let i = 0; i < p.mouldings; i++) {
      const a = (i + 0.37) / p.mouldings,
        rad = shoe * (1 - a) + r * 1.16 * a;
      f.turned("base", "band", i, "trim", up(h * 0.13 * a), rad * 1.05, (0.032 * h) / p.mouldings, {
        through: 1,
        shape,
      });
    }
    for (let j = 0; j < p.flutes; j++) {
      const a = phase(j, p.flutes),
        c = Math.cos(a),
        s = Math.sin(a);
      // Intersect a radial ray with the convex shaft before seating a rib:
      // circle r, square r/max(|cos|,|sin|), hexagon apothem/cos(offset).
      const distance =
        shape === "box"
          ? r / Math.max(Math.abs(c), Math.abs(s))
          : shape === "hex"
            ? (r * Math.cos(Math.PI / 6)) / Math.cos((a % (Math.PI / 3)) - Math.PI / 6)
            : r;
      f.turned(
        "post",
        "rib",
        j,
        p.column,
        [distance * c, h * 0.42, distance * s],
        r * 0.071,
        h * 0.55,
        { shape: "fine", through: 1 },
      );
    }
    for (const sign of p.dual ? [-1, 1] : [1]) {
      const group = sign > 0 ? "front" : "rear",
        out = r + p.reach,
        Z = sign * out;
      const turn = pitch((sign * Math.PI) / 2);
      f.turned(group, "collar", "seat", "trim", [0, y, sign * r], t * 1.85, t * 2.2, { turn });
      f.turned(group, "tap", "arm", "trim", [0, y, sign * (r + p.reach / 2)], t, p.reach, { turn });
      f.turned(
        group,
        "spout",
        "drop",
        "trim",
        [0, y - p.drop / 2 + t * 0.55, Z],
        t,
        p.drop + 1.1 * t,
        { bore: 0.66 },
      );
      f.turned(group, "outlet", "lip", "inset", [0, y - p.drop, Z], 1.17 * t, t * 0.71, {
        bore: 0.62,
        solid: false,
      });
      f.datum(group, [0, y - p.drop - 0.355 * t, Z], pitch(Math.PI));
      const stem = sign * (r + p.reach * 0.51);
      f.turned(group, "pin", "neck", "inset", [0, y + 1.37 * t, stem], t * 0.74, t * 2.74, {
        shape: "fine",
        through: 1,
      });
      f.turned(group, "handle", "cross", "trim", [0, y + 2.72 * t, stem], t * 0.58, t * 5.72, {
        shape: "fine",
        turn: roll(Math.PI / 2),
        through: 1,
      });
      if (!p.bowls) continue;
      // The base disk sits below a separate annular rim so the top remains
      // open. An external arm bears the cup even with a short stand-off.
      const depth = Math.min(R * 0.55, h * 0.092);
      f.turned(group, "bowl", "floor", "stone", [0, b - 0.88 * depth, Z], R, depth * 0.24);
      f.turned(group, "rim", "wall", p.column, [0, b - 0.38 * depth, Z], R, depth * 0.76, {
        bore: 0.88,
      });
      f.turned(group, "rim", "trim", "trim", [0, b, Z], R * 1.025, depth * 0.127, {
        bore: 0.85,
        through: 1,
      });
      f.turned(group, "disk", "drain", "inset", [0, b - 0.74 * depth, Z], R * 0.19, depth * 0.051, {
        through: 1,
      });
      f.piece(
        group,
        "arm",
        "support",
        p.column,
        [0, b - depth, sign * (r + p.reach * 0.5)],
        [r * 0.95, depth * 0.46, p.reach + 0.12 * r],
      );
      if (p.braces) {
        const rise = Math.min(0.13 * h, b - depth),
          span = p.reach * 0.8;
        f.piece(
          group,
          "brace",
          "gusset",
          "trim",
          [0, b - depth - rise / 2, sign * (r + span * 0.5)],
          [t * 1.44, Math.hypot(span, rise), t * 1.44],
          { turn: pitch(sign * Math.atan2(span, rise)), through: 1 },
        );
      }
    }
  }
}
export default register(new WaterStandBuilder(), {
  id: "water-stand",
  name: "Water stand",
  category: "Service stock",
  kg: 59,
  description: "Exterior tap pedestal, optional opposing spout, relief ribs and open catch bowls.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Garden brass", "Fluted green post with a single gold spout.", {}],
    [
      "Stone courtyard",
      "Hexagonal column and twin catch bowls.",
      {
        height: 1.47,
        radius: 0.166,
        column: "stone",
        sides: "hex",
        dual: true,
        reach: 0.29,
        tapSize: 0.028,
        flutes: 6,
        trim: 0x88754b,
        stone: 0xb7a388,
      },
    ],
    [
      "Rural standpipe",
      "Single spout, weathered column and no basin.",
      {
        height: 1.03,
        radius: 0.085,
        sides: "box",
        flutes: 0,
        mouldings: 1,
        bowls: false,
        wear: 0.87,
        body: 0x8c5242,
        trim: 0x536267,
      },
    ],
    [
      "Concourse post",
      "Square alloy pedestal and polished outlets.",
      {
        sides: "box",
        height: 1.1,
        radius: 0.137,
        flutes: 0,
        mouldings: 0,
        cap: 1,
        body: 0x9ab4c3,
        trim: 0xe2ebea,
        gloss: 0.96,
        dual: true,
        braces: false,
        reach: 0.19,
      },
    ],
  ],
});
