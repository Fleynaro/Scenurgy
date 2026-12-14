import { fan, pad } from "../relief";
import { model } from "../model";
import { arc, block, curve, medallion, slab } from "../profiles";

/** The back is a concentric shell, recessed centre and a run of upholstered
 * voussoirs. The number of seams changes independently of its radius. */
export const throne = model(
  "throne",
  "Palace throne",
  "A segmented crimson fan, stone arms with dark medallions and a low stepped plinth.",
  [2.08, 1.82, 1.46],
  { stone: 0xc3a875, trim: 0x91733c, dark: 0x453a2a, cloth: 0x9f3c22, seam: 0x5b2119 },
  {
    seat: [0.312, 0.25, 0.36, 0.001, "Seat height fraction"],
    spring: [0.537, 0.46, 0.59, 0.001, "Arch spring line"],
    petals: [7, 5, 16, 1, "Segment count"],
    ring: [0.61, 0.46, 0.76, 0.01, "Inner bow radius"],
    seamWidth: [0.043, 0.015, 0.11, 0.001, "Joint fraction"],
    reveal: [0.042, 0.02, 0.085, 0.001, "Outer stone reveal"],
    armWidth: [0.168, 0.13, 0.21, 0.001, "Arm width"],
    disk: [true, "Medallions"],
    steps: [3, 1, 5, 1, "Plinth courses"],
    gilding: [false, "Gilt springing"],
  },
  [
    ["Council throne", "Warm stone with a seven-part scarlet arch.", {}],
    [
      "Evening audience",
      "Tall indigo velvet, gilt arm inserts and narrow ribs.",
      { cloth: 0x324878, seam: 0x1e243f, petals: 13, gilding: true, ring: 0.52, height: 2.08 },
    ],
    [
      "Sandstone seat",
      "Low broad back, olive upholstery and a single plinth.",
      {
        width: 2.42,
        height: 1.56,
        stone: 0xc8996c,
        cloth: 0x748066,
        seam: 0x34392c,
        steps: 1,
        disk: false,
        petals: 5,
      },
    ],
  ],
  (d, p) => {
    const h = p.spring,
      rx = 0.452,
      ry = 1 - h;
    const arch = (a: number, z0: number, z1: number) => ({
      crown: true,
      ...slab(
        [
          [-rx * a, 0.135],
          [rx * a, 0.135],
          ...curve(
            d.samples(32),
            (t) => [rx * a * Math.cos(t * Math.PI), h + ry * a * Math.sin(t * Math.PI)] as const,
          ),
        ],
        z0,
        z1,
      ),
    });
    d.add("floor", "base", "stone", block(0, 0.039, 0, 1, 0.078, 1, 0.085), {
      solid: true,
      foot: [0, 0, 210],
    });
    for (let i = 0; i < p.steps; i++) {
      const k = i / p.steps;
      d.add(
        "tier" + String(i),
        "plinth",
        i % 2 ? "dark" : "stone",
        block(
          0,
          0.078 + ((i + 0.5) * 0.087) / p.steps,
          0,
          0.979 - k * 0.056,
          0.087 / p.steps,
          0.955 - k * 0.061,
          0.061,
        ),
      );
    }
    d.add("rear", "support", "stone", block(0, 0.217, -0.33, 0.88, 0.107, 0.273, 0.13), {
      solid: true,
    });
    d.add("shell", "frame", "stone", arch(1, -0.317, -0.218), { solid: true });
    d.add("undercut", "inset", "seam", arch(1 - p.reveal, -0.22, -0.18));
    d.add("roundel", "cushion", "cloth", arch(p.ring - 0.023, -0.181, -0.116));
    const a = 1 - p.reveal - 0.015,
      step = Math.PI / p.petals,
      gap = (step * p.seamWidth) / 2;
    for (let i = 0; i < p.petals; i++) {
      const span = [i * step + gap, (i + 1) * step - gap] as const;
      d.add(
        "bow" + String(i),
        "segment",
        "cloth",
        d.relief
          ? fan(h, rx * a, ry * a, span, p.ring / a, d.relief)
          : arc("front", [0, h], [rx * a, ry * a], span, p.ring / a, -0.18, -0.063, d.samples(8)),
      );
      if (p.gilding)
        d.add(
          "edge" + String(i),
          "piping",
          "trim",
          arc(
            "front",
            [0, h],
            [rx * a, ry * a],
            span,
            0.98,
            d.relief ? -0.085 : -0.063,
            -0.057,
            d.samples(8),
          ),
          { last: 1 },
        );
    }
    const x = 0.431 - p.armWidth / 2;
    const width = 2 * (x - p.armWidth / 2);
    // The installed seam box ends on the very same plane as the front
    // fabric. Rebate just the optical stock so the quilt wraps over it
    // without depth fighting at grazing angles. Keep the floor datum.
    const riser = d.quality ? p.seat - 0.023 : p.seat;
    d.add(
      "seat",
      "cushion",
      "seam",
      block(0, (riser + 0.16) / 2, 0.145, width, riser - 0.16, d.quality ? 0.539 : 0.56, 0.12),
      { solid: true },
    );
    d.add(
      "quilt",
      "cushion",
      "cloth",
      d.relief
        ? pad(
            "top",
            0,
            0.151,
            width * 0.994,
            0.548,
            p.seat - 0.0305,
            p.seat + 0.0045,
            0.034,
            d.relief,
          )
        : block(0, p.seat - 0.013, 0.151, width * 0.994, 0.035, 0.548, 0.1),
      { last: 1 },
    );
    if (d.relief) {
      // The concentric welt traces the same inner arch as the upholstery.
      // Keep the terminal beads clear of the arm columns even at max width.
      const seam = p.ring - 0.052;
      d.emboss(
        "roundel",
        arc(
          "front",
          [0, h],
          [rx * seam, ry * seam],
          [0, Math.PI],
          0.965,
          -0.121,
          -0.105,
          d.samples(32),
        ),
      );
      if (d.relief === 4) {
        for (let i = 0; i < p.petals; i++) {
          const theta = step * (i + 0.5);
          d.emboss(
            "roundel",
            medallion(
              rx * seam * 0.84 * Math.cos(theta),
              h + ry * seam * 0.84 * Math.sin(theta),
              0.009,
              0.01,
              -0.118,
              -0.107,
              16,
            ),
          );
        }
      }
    }
    for (const side of [-1, 1]) {
      const name = side < 0 ? "left" : "right",
        u = x * side;
      d.add(
        name + ".arm",
        "arm",
        "stone",
        block(u, (h + 0.163) / 2, 0.137, p.armWidth, h - 0.163, 0.639, 0.12),
        { solid: true },
      );
      d.add(
        name + ".cap",
        "rail",
        p.gilding ? "trim" : "stone",
        block(u, h - 0.025, 0.129, p.armWidth * 0.94, 0.055, 0.643, 0.16),
      );
      if (d.relief) {
        // Recessed-looking reeds are rounded lobes let into the front post;
        // stop below the roundel and above the last plinth course.
        const low = 0.184,
          high = h - 0.173;
        const count = d.relief === 4 ? 5 : 3;
        for (let j = 0; j < count; j++) {
          const pitch = (p.armWidth * 0.74) / count;
          d.emboss(
            name + ".arm",
            pad(
              "front",
              u + (j - (count - 1) / 2) * pitch,
              (low + high) / 2,
              pitch * 0.69,
              high - low,
              0.452,
              0.465,
              pitch * 0.26,
              d.relief,
            ),
          );
        }
      }
      const y = h - 0.09,
        r = p.armWidth * 0.294;
      if (p.disk) {
        d.add(
          name + ".roundel",
          "inset",
          "dark",
          medallion(u, y, r, r * 1.1, 0.456, 0.466, d.samples(24)),
        );
        d.add(
          name + ".insert",
          "knob",
          p.gilding ? "trim" : "stone",
          block(u, y + 0.017, 0.475, r * 0.61, 0.151, 0.042, 0.22),
          { last: 1 },
        );
        d.add(
          name + ".pin",
          "knob",
          "trim",
          medallion(u, y - 0.044, 0.009, 0.011, 0.495, 0.5, d.samples(24)),
          {
            last: 0,
          },
        );
      }
    }
  },
);
