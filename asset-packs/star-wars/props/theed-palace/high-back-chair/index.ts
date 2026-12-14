import { pad } from "../relief";
import { model } from "../model";
import { arc, block, slab, medallion } from "../profiles";

/** Tall, thin back and low casters are independent from the stacked squab.
 * Frame silhouette and warm upholstery stay recognisable when piping drops. */
export const chair = model(
  "high-back-chair",
  "High-back chair",
  "An ochre council seat with a peaked timber back, curved arms and tiny turned feet.",
  [0.74, 1.78, 0.76],
  { dark: 0x39261a, cloth: 0xc99a47, seam: 0xab7832, trim: 0xac854f },
  {
    seat: [0.31, 0.25, 0.4, 0.01, "Seat height fraction"],
    crest: [0.026, 0.01, 0.08, 0.001, "Back crown rise"],
    border: [0.039, 0.025, 0.1, 0.001, "Frame reveal"],
    foot: [0.201, 0.14, 0.26, 0.001, "Foot diameter"],
    piping: [4, 1, 7, 1, "Cushion courses"],
    arms: [true, "Curled armrests"],
    armHeight: [0.113, 0.08, 0.16, 0.001, "Arm rise"],
    brass: [false, "Foot ferrules"],
    pad: [true, "Rear padded insert"],
  },
  [
    ["Throne room", "Ochre seat and dark curved arms.", {}],
    [
      "Queen's gallery",
      "Slim high crest, wine velvet and brass feet.",
      { cloth: 0x8a333b, seam: 0x5a232d, brass: true, border: 0.078, crest: 0.064, piping: 6 },
    ],
    [
      "Waiting room",
      "Low, broad and armless with an exposed rear frame.",
      {
        height: 1.25,
        width: 0.84,
        seat: 0.38,
        arms: false,
        pad: false,
        cloth: 0x6f8773,
        seam: 0x425748,
        piping: 2,
      },
    ],
  ],
  (d, p) => {
    const y = p.seat,
      foot = 0.092,
      rim = p.border;
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const x = i * 0.36,
          z = j * 0.35,
          r = p.foot / 2;
        const id = (i < 0 ? "left" : "right") + (j < 0 ? "Rear" : "Front");
        d.add(
          id,
          "foot",
          "dark",
          d.lathe(
            [
              [0, r * 0.64, r * 0.64, x, z],
              [0.042, r, r, x, z],
              [foot, r * 0.67, r * 0.67, x, z],
            ],
            16,
          ),
          { solid: true, foot: [x, z, 6] },
        );
        if (p.brass)
          d.add(
            id + ".ring",
            "band",
            "trim",
            d.lathe(
              [
                [0.065, r * 0.97, r * 0.97, x, z],
                [0.083, r * 0.97, r * 0.97, x, z],
              ],
              16,
            ),
            { last: 1 },
          );
      }
    const course = (y - foot) / p.piping;
    // Recess the body behind the welts. Their leading planes otherwise
    // coincide with the seat front and produce broken stitching in Models.
    const bodyDepth = d.quality ? 0.906 : 0.918;
    d.add(
      "squab",
      "cushion",
      "cloth",
      d.relief
        ? pad("top", 0, 0.041, 0.957, bodyDepth, foot, y, 0.063, d.relief)
        : block(0, (y + foot) / 2, 0.041, 0.957, y - foot, bodyDepth, 0.115),
      { solid: true },
    );
    for (let k = 1; k < p.piping; k++)
      d.add(
        "welt" + String(k),
        "piping",
        "seam",
        block(0, foot + k * course, 0.042, 0.963, 0.004, 0.916, 0.115),
        { last: 1 },
      );
    // Upper seat pad rolls over the front apron. The crest has a shallow
    // central pitch rather than a generic rectangular board.
    d.add(
      "seatLip",
      "piping",
      "cloth",
      d.relief
        ? pad("top", 0, 0.039, 0.965, 0.921, y - 0.0345, y + 0.0005, 0.067, d.relief)
        : block(0, y - 0.017, 0.039, 0.965, 0.035, 0.921, 0.132),
      {
        last: 1,
      },
    );
    d.add(
      "back",
      "frame",
      "dark",
      slab(
        [
          [-0.5, foot],
          [0.5, foot],
          [0.5, 0.991 - p.crest],
          [0.47, 1 - p.crest],
          [0, 1],
          [-0.47, 1 - p.crest],
          [-0.5, 0.991 - p.crest],
        ],
        -0.485,
        -0.373,
      ),
      { solid: true },
    );
    const a = 0.5 - rim,
      b = 0.99 - p.crest,
      low = y - 0.004;
    for (const hand of [1, -1]) {
      if (hand < 0 && !p.pad) continue;
      const padPlanes = hand > 0 ? ([-0.375, -0.342] as const) : ([-0.5, -0.483] as const);
      d.add(
        hand > 0 ? "backPad" : "rearPad",
        "cushion",
        "cloth",
        slab(
          [
            [-a, low],
            [a, low],
            [a, b - 0.008],
            [a - 0.02, b],
            [-a + 0.02, b],
            [-a, b - 0.008],
          ],
          padPlanes[0],
          padPlanes[1],
        ),
      );
    }
    if (d.relief) {
      // Tightly packed quilted channels and pressed fastening dots. Their
      // divisions follow the number of seat courses, not the material tier.
      const count = 3 + p.piping;
      const pitch = (2 * a - 0.092) / count;
      const height = b - low - 0.051;
      for (let j = 0; j < count; j++) {
        const x = (j - (count - 1) / 2) * pitch;
        d.emboss(
          "backPad",
          pad(
            "front",
            x,
            (low + b) / 2,
            pitch * 0.97,
            height,
            -0.349,
            -0.312,
            pitch * 0.32,
            d.relief,
          ),
        );
        if (d.relief === 4)
          for (const v of [0.21, 0.79]) {
            d.emboss(
              "backPad",
              medallion(x, low + v * (b - low), 0.019, 0.008, -0.314, -0.301, 16),
            );
          }
      }
    }
    if (!p.arms) return;
    for (const i of [-1, 1]) {
      const x = i * 0.453,
        t = p.armHeight,
        top = y + t,
        id = i < 0 ? "left" : "right";
      // Half-ellipse in the YZ plane blends the straight grip down to
      // the short vertical leg sunk into the outer face of the cushion.
      d.add(id + ".rail", "rail", "dark", block(x, top - 0.007, -0.12, 0.066, 0.014, 0.52), {
        solid: true,
      });
      d.add(
        id + ".scroll",
        "arm",
        "dark",
        arc(
          "end",
          [0.14, top - 0.42 * t],
          [0.132, 0.42 * t],
          [-Math.PI / 2, Math.PI / 2],
          1 - 0.014 / (0.42 * t),
          x - 0.033,
          x + 0.033,
          d.samples(16),
        ),
      );
      d.add(
        id + ".heel",
        "support",
        "dark",
        block(x, y - 0.012, 0.139, 0.063, 0.041 + 0.32 * t, 0.038),
      );
      d.add(id + ".stud", "knob", "trim", block(x, y + 0.024, -0.359, 0.05, 0.016, 0.049), {
        last: 0,
      });
    }
  },
);
