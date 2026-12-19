import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { cord, loft, mix, part, type Chart, type Ring } from "./geometry";
import { digits, ease, finger, join, limb, side, sides, type Side } from "./rig";

/** @param c - Figure. @param s - Side. A low arch, boot shaft and knee
 * form a continuous contour, with the leggings ending under the cuff. */
function leg(c: Chart, s: Side) {
  const id = side(s),
    key = id + ".leg";
  const skin = ([, y]: V) => limb(s, y, false);
  c.d.group(key, "TrouserLeg", "body", [s * 90, 936, -3]);
  part(c, key + ".legging", "TrouserLeg", key, [s * 94, 680, 0], "leggings", (m) => {
    loft(
      m,
      c,
      [
        [380, s * 98, 0, 42, 45],
        [449, s * 96, 8, 48, 53],
        [494, s * 95, 11, 45, 48],
        [518, s * 95, 13, 46, 51],
        [548, s * 95, 10, 49, 54],
        [624, s * 94, 1, 57, 67],
        [718, s * 91, -2, 67, 81],
        [796, s * 88, -5, 71, 79],
        [844, s * 86, -7, 68, 70],
        [873, s * 82, -7, 55, 49],
        [906, s * 80, -7, 0, 0],
      ],
      skin,
      28,
    );
  });
  part(c, key + ".boot", "Boot", key, [s * 98, 278, -6], "boots", (m) => {
    loft(
      m,
      c,
      [
        [53, s * 100, -9, 39, 47],
        [88, s * 100, -8, 37, 48],
        [123, s * 99, -7, 36, 43],
        [228, s * 99, -9, 46, 58],
        [313, s * 98, -11, 53, 68],
        [379, s * 97, -6, 57, 67],
        [423, s * 96, 2, 56, 62],
        [435, s * 96, 3, 56, 62],
        [438, s * 96, 3, 41, 47],
      ],
      skin,
      26,
      ([x, y, z], a) => [
        x,
        y + ease(380, 430, y) * (44 * Math.max(0, Math.cos(a)) ** 4 - 12 * Math.sin(a) ** 2),
        z,
      ],
    );
  });
  const foot = ([, , z]: V) => join(id + "Foot", id + "Toes", ease(73, 132, z));
  part(c, key + ".shoe", "Foot", key, [s * 100, 54, 51], "boots", (m) => {
    loft(
      m,
      c,
      [
        [8, s * 100, 54, 41, 112],
        [26, s * 100, 54, 44, 114],
        [42, s * 100, 53, 43, 112],
        [57, s * 100, 39, 41, 96],
        [84, s * 100, 5, 39, 66],
        [102, s * 100, -8, 35, 47],
        [123, s * 100, -7, 25, 32],
      ],
      (p) => (p[2] < 68 ? skin(p) : foot(p)),
      24,
    );
  });
  part(c, key + ".sole", "Outsole", key, [s * 100, 0, 54], "sole", (m) => {
    loft(
      m,
      c,
      [
        [0, s * 100, 54, 0, 0],
        [0, s * 100, 54, 42, 112],
        [6, s * 100, 54, 45, 116],
        [16, s * 100, 54, 45, 116],
        [20, s * 100, 54, 40, 110],
      ],
      foot,
      24,
      undefined,
      1,
    );
  });
  part(
    c,
    key + ".welt",
    "Welt",
    key,
    [s * 98, 300, 57],
    "leather",
    (m) => {
      cord(
        m,
        c,
        (t) => [s * (100 - 4 * t), 108 + 355 * t, 39 + 19 * Math.sin(Math.PI * t * 0.75) + 8 * t],
        2.2,
        skin,
        22,
      );
    },
    1,
  );
  for (let i = 0; i < 5; i++) {
    const t = i / 4,
      y = 139 + t * 245;
    const x = s * (139 + 15 * Math.sin(t * 2.08)),
      z = -5;
    part(
      c,
      key + ".stud." + String(i),
      "Button",
      key,
      [x, y, z],
      "gold",
      (m) => {
        m.ellipsoid([x, y, z], [4, 7, 7], 8, 5, skin([x, y, z]));
      },
      1,
    );
  }
}

/** @param c - Figure. @param s - Side. Proximal and distal loops share
 * the bone gradients of the palm and adjacent finger links. */
function hand(c: Chart, s: Side) {
  const id = side(s),
    key = id + ".hand",
    joint = id + "Hand";
  part(c, key, "Hand", id + ".arm", [s * 268, 809, 22], "skin", (m) => {
    loft(
      m,
      c,
      [
        [757, s * 271, 27, 0, 0],
        [766, s * 272, 27, 15, 34],
        [790, s * 272, 25, 19, 40],
        [815, s * 270, 22, 20, 37],
        [846, s * 267, 19, 19, 28],
        [870, s * 264, 16, 19, 25],
      ],
      ([, y]) => limb(s, y, true),
      22,
    );
  });
  for (const digit of digits) {
    const bone = id + digit[0],
      root = finger(s, digit, 0);
    part(
      c,
      key + "." + digit[0],
      digit[0] === "Thumb" ? "Thumb" : "Finger",
      key,
      root,
      "skin",
      (m) => {
        const samples = [1, 0.94, 0.76, 0.62, 0.45, 0.24, 0, -0.17];
        const rings: Ring[] = samples.map((t) => {
          const [x, y, z] = finger(s, digit, t);
          const r = t === 1 || t < 0 ? 0 : (digit[0] === "Thumb" ? 11 : 8.6) * (1 - 0.24 * t);
          return [y, x, z, r, r];
        });
        loft(
          m,
          c,
          rings,
          ([, y]) => {
            const t = (root[1] - y) / digit[1];
            if (t < 0.2) return join(joint, bone + "1", ease(-0.12, 0.14, t));
            if (t < 0.61) return join(bone + "1", bone + "2", ease(0.31, 0.59, t));
            return join(bone + "2", bone + "3", ease(0.62, 0.85, t));
          },
          10,
          undefined,
          1,
        );
      },
    );
  }
}

/** @param c - Figure. @param s - Side. Each arm is one continuous skin
 * under the wraps and bracer. Its end closes inside the sleeveless yoke. */
function arm(c: Chart, s: Side) {
  const id = side(s),
    key = id + ".arm";
  const skin = ([, y]: V) => limb(s, y, true);
  c.d.group(key, "UpperArm", "body", [s * 155, 1364, 0]);
  part(c, key + ".skin", "UpperArm", key, [s * 227, 1088, -10], "skin", (m) => {
    loft(
      m,
      c,
      [
        [827, s * 269, 20, 17, 26],
        [853, s * 267, 18, 21, 28],
        [912, s * 257, 11, 27, 30],
        [983, s * 245, 3, 34, 38],
        [1033, s * 236, -4, 36, 40],
        [1063, s * 231, -8, 34, 36],
        [1088, s * 227, -10, 34, 36],
        [1116, s * 220, -8, 37, 39],
        [1167, s * 207, -5, 43, 43],
        [1240, s * 188, -3, 46, 48],
        [1301, s * 169, -2, 50, 53],
        [1348, s * 152, 0, 54, 57],
        [1370, s * 147, 0, 47, 51],
        [1388, s * 138, 0, 37, 44],
        [1398, s * 126, 0, 0, 0],
      ],
      skin,
      30,
    );
  });
  for (let i = 0; i < c.p.bands; i++) {
    // Match arm meridians at every quality. Even a small disagreement
    // in the far polygon counts lets a skin vertex cross a band's chord.
    const base = 1121 + i * 36;
    const ring = (y: number, r: number): Ring => [
      y,
      s * (227 - (y - 1088) * 0.26),
      -10 + (y - 1088) * 0.045,
      r + 44 + 0.045 * (y - 1115),
      r + 45 + 0.05 * (y - 1115),
    ];
    part(c, key + ".band." + String(i), "Cuff", key, [s * 204, base, -4], "wrap", (m) => {
      loft(
        m,
        c,
        [ring(base, 0), ring(base + 2, 1.3), ring(base + 23, 1.3), ring(base + 25, 0)],
        skin,
        30,
        undefined,
        1,
      );
    });
  }
  part(c, key + ".guard", "Glove", key, [s * 250, 947, 3], "boots", (m) => {
    loft(
      m,
      c,
      [
        [806, s * 270, 21, 19, 31],
        [847, s * 268, 18, 27, 35],
        [902, s * 259, 10, 31, 37],
        [980, s * 246, 3, 41, 46],
        [1024, s * 238, -3, 44, 48],
        [1030, s * 237, -4, 36, 40],
      ],
      skin,
      20,
      ([x, y, z], a) => [
        x,
        y +
          ease(880, 806, y) * 42 * (1 - s * Math.sin(a)) * 0.5 +
          ease(980, 1024, y) * 14 * s * Math.sin(a),
        z,
      ],
    );
  });
  part(
    c,
    key + ".ridge",
    "Welt",
    key,
    [s * 254, 943, 49],
    "leather",
    (m) => {
      cord(m, c, (t) => [s * mix(269, 238, t), 848 + 176 * t, 54 - 8 * t], 2.2, skin, 12);
    },
    1,
  );
  for (let i = 0; i < 3; i++) {
    const at: V = [s * (293 - 6 * i), 886 + 52 * i, 14 - 6 * i];
    part(
      c,
      key + ".stud." + String(i),
      "Button",
      key,
      at,
      "gold",
      (m) => {
        m.ellipsoid(at, [4.7, 7, 7], 8, 5, skin(at));
      },
      1,
    );
  }
  hand(c, s);
}

/** @param c - Current job. Emit mirrored parts with distinct pick owners. */
export function limbs(c: Chart) {
  for (const s of sides) {
    leg(c, s);
    arm(c, s);
  }
}
