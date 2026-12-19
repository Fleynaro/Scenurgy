import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { cord, loft, part, point, section, type Chart, type Ring } from "./geometry";
import { ease, join, side, sides } from "./rig";

/** @param c - Prepared figure.
 * The lateral lobes turn around the cheek and clear the moving clavicles.
 * The tips progressively inherit the rib cage while the upper crown is
 * rigid to the skull. Length changes are applied below the jaw only. */
export function headdress(c: Chart) {
  const { lekku, montrals, beadwork } = c.p;
  const end = (y: number) => 1480 + (y - 1480) * lekku;
  const rise = (y: number) => 1680 + (y - 1680) * montrals;
  const hair = ([, y]: V) => join("chest", "head", ease(1342, 1510, y));
  c.d.group("crest", "head", "head", [0, 1645, -16]);
  // The front rim dips to the temples. The convex cap closes behind it,
  // hiding the roots without flattening the outline between the two tips.
  const cap: Ring[] = [
    [1510, 0, -49, 0, 0],
    [1524, 0, -34, 94, 74],
    [1578, 0, -27, 115, 113],
    [1640, 0, -7, 112, 115],
    [1670, 0, -4, 104, 110],
    [1698, 0, -5, 83, 94],
    [1711, 0, -10, 47, 63],
    [1714, 0, -20, 0, 0],
  ];
  part(c, "crest.mantle", "cranialCrest", "crest", [0, 1665, 1], "mantle", (m) => {
    loft(m, c, cap, "head", 52, ([x, y, z], a) => [
      x,
      y + Math.max(0, 1647 - y) * ease(-0.12, 0.93, Math.cos(a)) * 0.93,
      z,
    ]);
  });
  for (const s of sides) {
    const id = side(s);
    // A continuous column from front tip to the flared lateral root avoids
    // a joint or an exposed end at eye height. Last rings close inside cap.
    const forward: Ring[] = [
      [end(1246), s * 120, 179, 0, 0],
      [end(1265), s * 110, 169, 10, 13],
      [end(1312), s * 97, 146, 23, 26],
      [end(1368), s * 94, 119, 29, 33],
      [end(1420), s * 96, 85, 32, 41],
      [1480, s * 100, 41, 38, 53],
      [1534, s * 105, 8, 38, 67],
      [1587, s * 102, -6, 34, 77],
      [1631, s * 93, -11, 31, 76],
      [1662, s * 83, -16, 21, 59],
      [1680, s * 67, -18, 0, 0],
    ];
    part(c, id + ".lekku", "scalpTendril", "crest", [s * 100, 1480, 41], "lekku", (m) => {
      loft(m, c, forward, hair, 32);
    });
    part(c, id + ".montral", "sweptHorn", "crest", [s * 78, 1680, -14], "horn", (m) => {
      loft(
        m,
        c,
        [
          [1599, 77 * s, -14, 0, 0],
          [1642, 75 * s, -14, 47, 79],
          [1685, 68 * s, -15, 42, 76],
          [rise(1710), 64 * s, -14, 36, 59],
          [rise(1745), 67 * s, -11, 20, 33],
          [rise(1772), 71 * s, -6, 5, 9],
          [rise(1781), 72 * s, -4, 0, 0],
        ],
        "head",
        32,
      );
    });
    if (!beadwork) continue;
    // Gilt points along the temples are small diamond-section settings.
    for (const [i, [x, y, z, w]] of (
      [
        [36, 1646, 92, 10],
        [65, 1630, 72, 12],
        [82, 1602, 58, 12],
      ] as const
    ).entries()) {
      const at: V = [s * x, y, z];
      part(
        c,
        id + ".circlet." + String(i),
        "headwear",
        "crest",
        at,
        "gold",
        (m) => {
          loft(
            m,
            c,
            [
              [y - w, s * x, z, 0, 0],
              [y + 4, s * x, z, w, 8],
              [y + w, s * x, z - 4, 0, 0],
            ],
            "head",
            6,
            undefined,
            1,
          );
        },
        1,
      );
    }
    part(
      c,
      id + ".chain",
      "headwear",
      "crest",
      [s * 20, 1698, 91],
      "gold",
      (m) => {
        cord(
          m,
          c,
          (t) => {
            const [x, y, z] = point(section(cap, (4.44 + t * 1.35) / 7), s * t * 0.88);
            return [x, y + 0.6, z + 0.85];
          },
          1.65,
          "head",
          20,
        );
      },
      1,
    );
  }
  part(c, "rear.lekku", "scalpTendril", "crest", [0, 1490, -105], "tail", (m) => {
    loft(
      m,
      c,
      [
        [end(1213), 0, -166, 0, 0],
        [end(1256), 0, -166, 13, 16],
        [end(1346), 0, -154, 32, 30],
        [end(1410), 0, -136, 47, 42],
        [1482, 0, -117, 60, 55],
        [1556, 0, -88, 75, 64],
        [1621, 0, -68, 77, 70],
        [1670, 0, -54, 52, 55],
        [1691, 0, -48, 0, 0],
      ],
      hair,
      32,
    );
  });
  if (beadwork) {
    part(c, "circlet.stone", "headwear", "crest", [0, 1657, 111], "gold", (m) => {
      loft(
        m,
        c,
        [
          [1642, 0, 105, 0, 0],
          [1650, 0, 108, 19, 7],
          [1662, 0, 108, 16, 8],
          [1678, 0, 105, 0, 0],
        ],
        "head",
        8,
        undefined,
        1,
      );
    });
    for (let i = 0; i < 3; i++)
      part(
        c,
        "circlet.bead." + String(i),
        "headwear",
        "crest",
        [0, 1677 + 6 * i, 105 - 3 * i],
        "gold",
        (m) => {
          m.ellipsoid([0, 1677 + 6 * i, 105 - 3 * i], [4.4, 4.4, 3.8], 8, 5);
        },
        1,
      );
  }
}
