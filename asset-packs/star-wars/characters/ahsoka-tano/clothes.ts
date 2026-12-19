import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { cord, count, loft, mix, part, point, section, type Chart, type Ring } from "./geometry";
import { ease, side, sides, torso } from "./rig";

/** Fitted sleeveless tunic. Profile narrows over the waist, then rolls
 * into the collar over the clavicles. The skirt starts under the belt. */
const dress: Ring[] = [
  [997, 0, 0, 122, 92],
  [1046, 0, 0, 111, 85],
  [1114, 0, 1, 100, 77],
  [1175, 0, 3, 118, 86],
  [1213, 0, 10, 130, 100],
  [1253, 0, 19, 141, 115],
  [1290, 0, 12, 143, 109],
  [1340, 0, 3, 149, 91],
  [1374, 0, -1, 150, 79],
  [1392, 0, -2, 134, 70],
  [1407, 0, -4, 88, 58],
  [1414, 0, -5, 50, 45],
  [1418, 0, -4, 0, 0],
];
const cloth = ([, y]: V) => torso(y);
const waist = "hips";

/** @param p - Crown-relative position on an accessory.
 * @returns A shared field for all skirt layers. The outside follows the
 * ipsilateral thigh. The centre panel blends the two legs across a hand's
 * breadth to avoid a shear line on the midplane. */
export function drape([x, y]: V) {
  // A 308 mm transition spreads the fold across the whole garment.
  // Restricting the transition to the hip crease inverts the front panel
  // under flexion because its 160 mm offset sweeps a much longer arc.
  const t = Math.max(0, Math.min(0.94, (1010 - y) / 308)),
    l = ease(-104, 104, x);
  if (!t) return "hips";
  return [
    ["hips", 1 - t],
    ["leftThigh", l * t],
    ["rightThigh", (1 - l) * t],
  ] as const;
}

/** @param c - Current figure. Lay bands on the same ellipse as the
 * skirt. The front has a dropped angular tabard with two rows of piping. */
function skirt(c: Chart) {
  /** @param a - Azimuth. @param t - Hem-to-waist coordinate.
   * @param gap - Layer clearance in mm. @returns Section point. */
  const wrap = (a: number, t: number, gap = 0): V => {
    const w = Math.sin(a),
      z = Math.cos(a);
    const x = 203 - 79 * t + 10 * Math.sin(Math.PI * t),
      r = 161 - 67 * t + 13 * Math.sin(Math.PI * t);
    const fold = (1 - t) * 3.2 * Math.sin(14 * a + 0.47) * Math.abs(w);
    return [w * (x + gap + fold), mix(782 + 33 * w * w, 1036, t), z * (r + gap + fold) - 3];
  };
  part(c, "skirt", "Shirt", "torso", [0, 938, 0], "tunic", (m) => {
    m.grid(
      count(c, 60, 24),
      count(c, 18, 8),
      (u, v) => {
        const p = wrap(u * Math.PI * 2, v);
        return m.vertex(p, drape(p));
      },
      true,
    );
  });
  for (const s of sides) {
    const name = side(s);
    part(c, name + ".skirt.binding", "Welt", "skirt", [s * 190, 822, 0], "trim", (m) => {
      // Diagonal straps trace a shallow V in profile. The hem and belt
      // use the same leg mix so the edge stays seated throughout a stride.
      m.grid(
        count(c, 34, 14),
        3,
        (u, v) => {
          const a = s * mix(0.48, Math.PI - 0.48, u),
            t = 0.62 * (2 * u - 1) ** 2 + 0.05 + 0.085 * v;
          const p = wrap(a, t, 5);
          return m.vertex(p, drape(p));
        },
        false,
        s < 0,
      );
    });
    part(c, name + ".belt.sling", "Waistband", "skirt", [s * 158, 946, 0], "trim", (m) => {
      m.grid(
        count(c, 32, 14),
        3,
        (u, v) => {
          const a = s * mix(0.12, Math.PI - 0.12, u),
            t = 0.73 + 0.1 * v - 0.18 * Math.sin(Math.PI * u);
          const p = wrap(a, t, 8);
          return m.vertex(p, drape(p));
        },
        false,
        s < 0,
      );
    });
  }
  part(c, "skirt.hem", "Hem", "skirt", [0, 783, 150], "trim", (m) => {
    m.grid(
      count(c, 60, 24),
      2,
      (u, v) => {
        const p = wrap(2 * Math.PI * u, 0.042 * v, 3);
        return m.vertex(p, drape(p));
      },
      true,
    );
  });
  // A single continuous panel extends below the skirt. Endpoints land
  // on a diagonal instead of scaling an unbounded wedge to zero width.
  const tab = (u: number, v: number): V => {
    const x = u * mix(66, 34, v),
      y = mix(711 + 64 * Math.abs(u), 1018, v);
    const t = (y - 782) / 254;
    const z = wrap(0, Math.max(0, t), 13)[2] - (x * x) / 550 + Math.max(0, -t) * 38;
    return [x, y, z];
  };
  part(c, "tabard", "Placket", "skirt", [0, 855, 150], "trim", (m) => {
    m.grid(count(c, 16, 8), count(c, 21, 10), (u, v) => {
      const p = tab(2 * u - 1, v);
      return m.vertex(p, drape(p));
    });
  });
  for (const s of sides) {
    part(
      c,
      side(s) + ".tabard.welt",
      "Welt",
      "tabard",
      tab(s, 0.4),
      "edge",
      (m) => {
        cord(m, c, (t) => tab(0.96 * s, t), 3.7, drape, 22);
      },
      1,
    );
    // Three paired tapered stitches follow the surface of the tabard.
    // Compute both thread edges on the drape to avoid crossing the folds.
    for (const [i, [start, end, reach]] of (
      [
        [0.1, 0.29, 0.69],
        [0.24, 0.62, 0.48],
        [0.64, 0.8, 0.39],
      ] as const
    ).entries()) {
      part(
        c,
        side(s) + ".tabard.stitch." + String(i),
        "Welt",
        "tabard",
        tab(0.3 * s, start),
        "ink",
        (m) => {
          m.grid(
            3,
            count(c, 17, 9),
            (u, t) => {
              const width = 0.016 + 0.061 * Math.sin(Math.PI * t);
              const wave = i === 0 ? 1 - (2 * t - 1) ** 2 : i === 1 ? Math.sin(2.36 * t) : t * t;
              const [x, y, z] = tab(
                s * (0.055 + reach * wave + width * (2 * u - 1)),
                mix(start, end, t),
              );
              const p: V = [x, y, z + 1.9];
              return m.vertex(p, drape(p));
            },
            false,
            s < 0,
          );
        },
        1,
      );
    }
  }
}

/** @param c - Current figure. Independent raised fasteners are positioned
 * relative to the front of the waistband. Back pouch is tucked behind it. */
function belt(c: Chart) {
  part(c, "waist", "Waistband", "torso", [0, 1023, 0], "trim", (m) => {
    loft(
      m,
      c,
      [
        [1002, 0, 0, 128, 100],
        [1006, 0, 0, 136, 106],
        [1029, 0, 0, 130, 102],
        [1034, 0, 0, 123, 93],
      ],
      waist,
      46,
      ([x, y, z], a) => [x, y + 11 * Math.sin(a) ** 2, z],
      1,
    );
  });
  part(c, "buckle", "Button", "waist", [0, 1008, 116], "silver", (m) => {
    loft(
      m,
      c,
      [
        [970, 0, 120, 0, 0],
        [978, 0, 120, 30, 7],
        [993, 0, 119, 40, 9],
        [1030, 0, 111, 37, 9],
        [1036, 0, 110, 30, 7],
        [1037, 0, 110, 0, 0],
      ],
      waist,
      12,
      undefined,
      1,
    );
  });
  part(
    c,
    "buckle.inset",
    "Button",
    "buckle",
    [0, 1008, 126],
    "steel",
    (m) => {
      loft(
        m,
        c,
        [
          [981, 0, 129, 0, 0],
          [987, 0, 129, 26, 4],
          [1001, 0, 126, 33, 5],
          [1024, 0, 121, 26, 5],
          [1025, 0, 121, 0, 0],
        ],
        waist,
        10,
        undefined,
        1,
      );
    },
    1,
  );
  part(c, "pouch", "Pocket", "waist", [0, 1038, -106], "boots", (m) => {
    loft(
      m,
      c,
      [
        [997, 0, -94, 0, 0],
        [1004, 0, -109, 46, 18],
        [1054, 0, -108, 44, 18],
        [1060, 0, -99, 0, 0],
      ],
      waist,
      14,
      undefined,
      1,
    );
  });
  part(
    c,
    "pouch.flap",
    "PocketFlap",
    "pouch",
    [0, 1044, -126],
    "trim",
    (m) => {
      m.ellipsoid([0, 1044, -124], [42, 17, 5], 14, 6, waist);
    },
    1,
  );
}

/** @param c - Selected figure.
 * The shoulder and neck pass beneath the bound edges. Fitted insets use
 * the garment chart to keep the back aperture flush with the fabric. */
export function clothes(c: Chart) {
  c.d.group("torso", "Torso", "body", [0, 1220, 0]);
  part(c, "neck", "Neck", "torso", [0, 1450, 0], "skin", (m) => {
    loft(
      m,
      c,
      [
        [1370, 0, -6, 67, 61],
        [1428, 0, -4, 45, 47],
        [1460, 0, 0, 46, 50],
        [1500, 0, 0, 53, 60],
        [1540, 0, 0, 59, 61],
      ],
      cloth,
      32,
    );
  });
  part(c, "collar", "Collar", "neck", [0, 1427, 0], "boots", (m) => {
    loft(
      m,
      c,
      [
        [1401, 0, -4, 58, 56],
        [1435, 0, -4, 50, 53],
        [1446, 0, -4, 50, 53],
        [1447, 0, -4, 46, 48],
      ],
      cloth,
      30,
      ([x, y, z], a) => [x, y - 8 * Math.max(0, Math.cos(a)) ** 4, z],
    );
  });
  if (c.p.beadwork) {
    part(
      c,
      "collar.chain",
      "Collar",
      "collar",
      [0, 1416, 51],
      "gold",
      (m) => {
        cord(
          m,
          c,
          (t) => [
            53 * Math.sin(2 * Math.PI * t),
            1430 - 12 * Math.max(0, Math.cos(2 * Math.PI * t)) ** 4,
            54 * Math.cos(2 * Math.PI * t) - 3,
          ],
          1.7,
          cloth,
          36,
          true,
        );
      },
      1,
    );
    part(
      c,
      "collar.gem",
      "Button",
      "collar",
      [0, 1418, 53],
      "gold",
      (m) => {
        loft(
          m,
          c,
          [
            [1410, 0, 53, 0, 0],
            [1418, 0, 54, 7, 5],
            [1426, 0, 53, 0, 0],
          ],
          cloth,
          6,
          undefined,
          1,
        );
      },
      1,
    );
  }
  part(c, "tunic", "Shirt", "torso", [0, 1253, 134], "tunic", (m) => {
    loft(m, c, dress, cloth, 56);
  });
  part(c, "back", "Torso", "torso", [0, 1230, -90], "skin", (m) => {
    m.grid(count(c, 28, 12), count(c, 22, 10), (u, v) => {
      const h = mix(0.15, 0.55, v);
      const a = Math.PI + (u * 2 - 1) * (0.04 + 0.65 * Math.sin(1.89 * v) ** 0.59);
      const [x, y, z] = point(section(dress, h), a);
      const p: V = [x, y, z - 3.1];
      return m.vertex(p, cloth(p));
    });
  });
  for (const s of sides) {
    part(
      c,
      side(s) + ".tunic.seam",
      "Welt",
      "tunic",
      [s * 51, 1175, 86],
      "edge",
      (m) => {
        cord(
          m,
          c,
          (t) => {
            const a = s * (0.49 + 0.59 * ease(0.62, 1, t));
            const [x, y, z] = point(section(dress, mix(0.07, 0.49, t)), a);
            return [x, y, z + 0.9];
          },
          1.65,
          cloth,
          32,
        );
      },
      1,
    );
  }
  for (const i of [-1, 0, 1]) {
    const at: V = [i * 24, i ? 1346 : 1340, i ? 88 : 94];
    part(
      c,
      "tunic.keyhole." + String(i + 1),
      "Chest",
      "tunic",
      at,
      "skin",
      (m) => {
        m.grid(10, 5, (u, v) => {
          const x = i * 24 + (u - 0.5) * (i ? 24 : 12),
            y = at[1] - i * (u - 0.5) * 16 + (2 * v - 1) * (i ? 5 : 9) * Math.sin(Math.PI * u);
          const z = 97 - (y - 1340) * 0.33 - (x * x) / 440;
          return m.weld([x, y, z], torso(y));
        });
      },
      1,
    );
  }
  skirt(c);
  belt(c);
}
