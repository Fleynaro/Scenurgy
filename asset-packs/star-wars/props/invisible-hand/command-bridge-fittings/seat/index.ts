import { block, turned } from "../../../shared/profiles";
import { fitting } from "../model";
import { upright } from "../forms";
/** An individual occupant sits looking down +Z, opposite the corresponding
 * monitor's normal. Chair sides are intentionally left open to show daylight. */
export const bridgeSeat = fitting(
  "bridge-seat",
  "Bridge operator seat",
  "Low crew perch with slatted back, tubular support and twin elbow rests.",
  {
    width: [0.7, 0.54, 0.98, 0.01, "Elbow span (m)"],
    height: [1.14, 0.91, 1.46, 0.01, "Back height (m)"],
    depth: [0.78, 0.61, 1, 0.01, "Foot spread (m)"],
    rise: [0.44, 0.35, 0.53, 0.01, "Cushion rise / height"],
    rake: [0.13, 0.03, 0.19, 0.01, "Back setback / depth"],
    slats: [4, 2, 7, 1, "Backrest laths"],
    pitch: [0.68, 0.45, 0.86, 0.01, "Solid back fraction"],
    arms: [true, "Elbow rests"],
    reach: [0.54, 0.28, 0.68, 0.01, "Arm length / depth"],
    post: [0.169, 0.11, 0.23, 0.001, "Pedestal radius / width"],
    lights: [5, 0, 8, 1, "Plinth status lights"],
    headPad: [false, "Upper cushion"],
  },
  ["frame", "edge", "skin", "pad", "signal", "gap"],
  [
    ["Watch seat", "Slatted perch with a hollow back and raised elbow pads.", {}],
    [
      "Padded cabin",
      "Upright back, soft inserts, no armrests and slate-blue alloy.",
      {
        height: 1.29,
        width: 0.6,
        rake: 0.08,
        arms: false,
        headPad: true,
        slats: 2,
        signal: 0x39cfff,
        skin: 0x395983,
      },
    ],
    [
      "Spare perch",
      "Low open perch on a broad copper pedestal.",
      {
        height: 0.93,
        width: 0.8,
        slats: 5,
        lights: 0,
        reach: 0.41,
        post: 0.219,
        skin: 0x996346,
        pad: 0x331918,
      },
    ],
  ],
  (d, p) => {
    const h = p.rise;
    d.add("base", "foot", "frame", block(0, 0.056, -0.018, 0.69, 0.112, 0.915, 0.39), {
      solid: true,
      foot: [0, 0, 21],
    });
    d.add(
      "socket",
      "hub",
      "skin",
      turned([
        [0.09, 0.316, 0.308],
        [0.164, 0.236, 0.24],
        [0.181, 0.216, 0.218],
      ]),
      { solid: true },
    );
    d.add(
      "stem",
      "support",
      "edge",
      turned(
        [
          [0.173, p.post, p.post],
          [h - 0.086, p.post, p.post],
        ],
        16,
      ),
      { solid: true },
    );
    d.add(
      "band",
      "collar",
      "gap",
      turned(
        [
          [h - 0.134, p.post + 0.029, p.post + 0.029],
          [h - 0.087, p.post + 0.029, p.post + 0.029],
        ],
        16,
      ),
      { last: 1 },
    );
    d.add("shell", "plate", "skin", block(0, h - 0.074, 0.03, 0.792, 0.082, 0.71, 0.185), {
      solid: true,
    });
    d.add("cushion", "pad", "pad", block(0, h - 0.016, 0.064, 0.744, 0.071, 0.653, 0.31), {
      solid: true,
    });
    // Both posts share the same slope, so interpolating lath positions keeps
    // every corner seated, including under independent rise and rake edits.
    const bottom = h - 0.072,
      z = -0.226;
    for (const sign of [-1, 1]) {
      const side = sign < 0 ? "left" : "right",
        x = sign * 0.348;
      d.group(side, "armPod", [x, h, 0]);
      d.add(
        side + ".rail",
        "support",
        "frame",
        upright(x, bottom, z, 0.081, 1 - bottom, 0.122, -p.rake),
        { solid: true },
      );
      if (p.arms) {
        const x0 = 0.44 * sign;
        d.add(side + ".brace", "brace", "skin", block(x0, h + 0.036, -0.041, 0.116, 0.211, 0.139), {
          solid: true,
        });
        d.add(
          side + ".elbow",
          "arm",
          "edge",
          block(x0, h + 0.155, -0.21 + p.reach / 2, 0.108, 0.042, p.reach, 0.25),
          { solid: true },
        );
        d.add(
          side + ".pad",
          "pad",
          "pad",
          block(x0, h + 0.184, -0.21 + p.reach / 2, 0.106, 0.026, p.reach * 0.92, 0.31),
          { last: 1 },
        );
      }
      d.add(
        side + ".lightbox",
        "housing",
        "gap",
        block(0.23 * sign, 0.129, 0.245, 0.106, 0.076, 0.168),
        { last: 1 },
      );
      for (let j = 0; j < p.lights; j++) {
        d.add(
          side + ".indicator" + String(j),
          "lens",
          "signal",
          block(
            0.23 * sign,
            0.096 + (0.067 * (j + 0.5)) / p.lights,
            0.332,
            0.076,
            0.043 / p.lights,
            0.008,
          ),
          { last: 0 },
        );
      }
    }
    const step = (0.988 - h - 0.058) / p.slats;
    for (let j = 0; j < p.slats; j++) {
      const y = h + 0.058 + (j + 0.5) * step;
      d.add(
        "slat" + String(j),
        "slat",
        "skin",
        block(0, y, z - (p.rake * (y - bottom)) / (1 - bottom), 0.705, p.pitch * step, 0.088, 0.16),
        { solid: true },
      );
    }
    if (p.headPad)
      d.add(
        "head",
        "headrest",
        "pad",
        block(0, 0.927, z - 0.88 * p.rake + 0.063, 0.56, 0.137, 0.116, 0.31),
        { solid: true },
      );
  },
);
