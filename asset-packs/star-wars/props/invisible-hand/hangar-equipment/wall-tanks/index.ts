import { block, turned } from "../../../shared/profiles";
import { model } from "../model";

/** The wall datum is the centre of the back plate, not a drum centre. A
 * positive-Z standoff clears the panel behind both retaining straps. */
export const tanks = model(
  "wall-tanks",
  "Wall-mounted reservoir rack",
  "Independent tapered grey tanks, backing plate, braces and front unions.",
  {
    count: [2, 1, 4, 1, "Reservoirs"],
    diameter: [1.02, 0.53, 1.35, 0.01, "Main diameter (m)"],
    length: [3.58, 1.35, 5.2, 0.01, "Tip-to-tip length (m)"],
    gap: [0.25, 0.13, 0.87, 0.01, "Gap between bodies (m)"],
    standoff: [0.19, 0.13, 0.54, 0.01, "Offset from wall (m)"],
    throat: [0.58, 0.35, 0.9, 0.01, "Neck / drum diameter"],
    bevel: [0.079, 0.04, 0.17, 0.001, "Shoulder fraction"],
    straps: [2, 1, 4, 1, "Horizontal straps"],
    strapDepth: [0.21, 0.07, 0.32, 0.01, "Strap / diameter"],
    fins: [6, 0, 14, 1, "Longitudinal seams"],
    labels: [false, "Inspection tabs"],
  },
  {
    body: 0x4d5052,
    edge: 0x8b8d88,
    dark: 0x272f35,
    liner: 0x171d24,
    brass: 0x786658,
    accent: 0xc09149,
  },
  [
    ["Wall pair", "Four stepped ends beneath two long retaining straps.", {}],
    [
      "Service bottle",
      "Pale barrel on a single black saddle.",
      {
        count: 1,
        length: 2.25,
        diameter: 0.74,
        straps: 1,
        labels: true,
        throat: 0.43,
        body: 0xa3adb3,
        edge: 0x464341,
      },
    ],
    [
      "Supply bank",
      "Fine vertical seams across four tall bronze tanks.",
      {
        count: 4,
        straps: 3,
        diameter: 0.74,
        length: 4.07,
        bevel: 0.14,
        body: 0x9c644a,
        fins: 11,
        labels: true,
      },
    ],
  ],
  (d, p) => {
    const r = p.diameter / 2,
      L = p.length,
      m = L / 2,
      b = L * p.bevel,
      span = p.diameter * p.count + p.gap * (p.count - 1);
    const z = p.standoff + r,
      band = p.strapDepth * p.diameter;
    if (((L - 2 * b) * 0.9) / p.straps < band + 0.035)
      throw RangeError("Straps would overlap on this reservoir");
    d.add("plate", "plate", "dark", block(0, 0, 0.052, span + 0.15, L * 0.82, 0.104), {
      solid: true,
    });
    d.hanger("plate", [0, 0, 0], 72 * p.count);
    for (let i = 0; i < p.count; i++) {
      const x = (i - (p.count - 1) / 2) * (p.diameter + p.gap),
        id = "cell" + String(i);
      d.group(id, "reservoir", [x, 0, z]);
      const lathe = (lo: number, hi: number, base: number, top = base) =>
        turned(
          [
            [lo, base, base, x, z],
            [hi, top, top, x, z],
          ],
          32,
        );
      d.add(id + ".shell", "housing", "body", lathe(-m + b, m - b, r), { solid: true });
      d.add(
        id + ".bracket",
        "saddle",
        "dark",
        block(x, 0, p.standoff / 2 + 0.0375, r * 0.91, L * 0.65, p.standoff - 0.005),
        { solid: true },
      );
      for (const sign of [-1, 1]) {
        const suffix = String(sign);
        d.add(
          id + ".end" + suffix,
          "nozzle",
          "edge",
          lathe(sign * (m - b), sign * m, r, r * p.throat),
          { solid: true },
        );
        d.add(
          id + ".gasket" + suffix,
          "seal",
          "liner",
          lathe(sign * (m - 1.26 * b), sign * (m - 1.09 * b), r * 1.025),
          { last: 1 },
        );
        d.add(
          id + ".ring" + suffix,
          "band",
          "brass",
          lathe(sign * (m - 1.45 * b), sign * (m - 1.31 * b), r * 1.015),
          { last: 0 },
        );
        d.add(
          id + ".bolt" + suffix,
          "fastener",
          "dark",
          lathe(sign * m, sign * (m + 0.018), r * 0.27),
          { last: 0 },
        );
      }
      for (let j = 0; j < p.fins; j++) {
        const t = (2 * Math.PI * j) / p.fins;
        d.add(
          id + ".seam" + String(j),
          "stripe",
          "dark",
          block(
            x + r * 0.993 * Math.cos(t),
            0,
            z + r * 0.993 * Math.sin(t),
            r * 0.047,
            L - 2.35 * b,
            r * 0.047,
          ),
          { last: 1 },
        );
      }
      if (p.labels)
        d.add(
          id + ".tab",
          "badge",
          "accent",
          block(x, m - b * 1.72, z + r, 0.66 * r, b * 0.31, 0.045),
          { last: 1 },
        );
    }
    for (let j = 0; j < p.straps; j++) {
      const y = ((j + 0.5) / p.straps - 0.5) * 0.9 * (L - 2 * b),
        id = "retainer" + String(j);
      // Each strap has a front bar and a return at both ends; it actually
      // grips both outer tanks instead of floating in front of the rack.
      d.group(id, "strap", [0, y, z]);
      d.add(
        id + ".bar",
        "strap",
        "edge",
        block(0, y, z + r + 0.035, span + 0.16, band, 0.118, 0.36),
        { solid: true },
      );
      for (const sx of [-1, 1]) {
        const x = sx * (span / 2 + 0.029);
        d.add(
          id + ".return" + String(sx),
          "saddle",
          "body",
          block(x, y, (z + r) / 2 + 0.04, 0.104, band, z + r),
          { solid: true },
        );
        d.add(
          id + ".clasp" + String(sx),
          "fastener",
          "brass",
          block(x, y, z + r + 0.089, 0.138, band * 0.84, 0.043),
          { last: 1 },
        );
      }
    }
  },
);
