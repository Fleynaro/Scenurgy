import type { Draft, Skin, V } from "../../human/mesh";
import { bell, cap, loft, mix, pair, panel, prefix, smooth, type Frame, type Side } from "./frame";
import { legSection, shoeLine } from "./legs";

/** Height from ground, half width, front reach, rear reach. All dimensions
 * are artistic millimetres relative to the ankle of the reference figure. */
type Row = readonly [number, number, number, number];
/** The instep slopes down to the ball of the foot. The plantar arch is
 * applied separately so the heel and outer forefoot retain ground contact. */
const bare: readonly Row[] = [
  [66, 34, 58, 46],
  [55, 36, 78, 53],
  [45, 40, 98, 56],
  [36, 44, 118, 58],
  [28, 47, 138, 58],
  [19, 48, 153, 56],
  [10, 47, 158, 54],
  [4, 44, 153, 49],
  [0, 39, 142, 43],
];
/** Rounded upper with a wider toe box and a leather/rubber seam at 22 mm. */
const upper: readonly Row[] = [
  [81, 42, 69, 56],
  [71, 45, 83, 63],
  [63, 48, 103, 65],
  [54, 50, 131, 65],
  [49, 52, 162, 65],
  [43, 54, 182, 65],
  [34, 55, 192, 65],
  [22, 55, 195, 65],
];
/** The outsole uses a small overhang and separate bottom bevel. */
const sole: readonly Row[] = [
  [22, 55, 195, 65],
  [20, 58, 198, 68],
  [5, 58, 198, 68],
  [0, 53, 195, 65],
];

/** @param d - Inventory. @param r - Rest frame. @param s - Side.
 * Both footwear and bare foot share the ankle pivot, toe hinge and floor.
 * The leg stops at the appropriate shaft height for the selected cut. */
export function feet(d: Draft, r: Frame, s: Side) {
  const id = prefix(s) + "Foot",
    toes = prefix(s) + "Toes";
  const { point, ankle, foot: scale, p } = r;
  const start = shoeLine(r),
    naked = p.shoes === "none",
    boot = p.shoes === "boots";
  d.group(id, "Foot", "body", point(ankle, s));
  /** @param pos - Local foot mm. @returns Slight toe-out, anchored at ankle.
   * The 13 mm outward drift per 120 mm of forward travel matches the
   * toe pivot. The ground remains fixed as foot length changes. */
  const at = ([x, y, z]: V) =>
    point([ankle[0] + scale * (x + (13 * z) / 120), y * scale, ankle[2] + scale * z], s);
  /** @param u - Fraction of one turn, front to lateral.
   * @param row - Section or the exact last shin row. @param lift - Trim lift.
   * @returns A position and foot/ball blend. Broader anterior sections give
   * the toe box space while keeping the back of the heel narrow. */
  const sample = (u: number, row: Row | null, lift = 0): readonly [V, Skin] => {
    if (!row) return legSection(r, s, u, start, 0);
    const [y, width, front, rear] = row;
    const a = u * 2 * Math.PI,
      cs = Math.cos(a),
      sn = Math.sin(a);
    const z = mix(-rear, front, (cs + 1) / 2);
    const x = width * sn * (1 + 0.27 * cs + 0.16 * cs * cs);
    const arch = naked ? 11 * bell((z - 30) / 44) * Math.max(0, -sn) * (1 - smooth(0, 39, y)) : 0;
    return [
      at([x + lift * sn, y + arch + lift, z + lift * cs]),
      pair(id, toes, smooth(99, 155, z)),
    ];
  };
  const key = id + (naked ? ".instep" : ".shoe");
  d.part(
    key,
    naked ? "Instep" : boot ? "Boot" : "Trainer",
    id,
    point(ankle, s),
    naked ? "skin" : "footwear",
    2,
    (m, l) => {
      const n = 4 * panel(l);
      const cuts = naked ? bare : upper;
      const rows: (Row | null)[] = [null];
      if (boot) {
        // Interpolate the boot shaft from the true leg rather than sizing
        // its top against the foot. This remains ordered for short legs.
        const height = mix(r.knee[1], ankle[1], start - 1) / scale;
        rows.push([height - 5, 48, 57, 54], [height - 15, 48, 57, 54], [104, 43, 56, 51]);
      }
      for (const [index, row] of cuts.entries()) {
        if (l !== 2 || index % 2 === 0 || index === cuts.length - 1) rows.push(row);
      }
      loft(m, n, rows, (u, row) => m.weld(...sample(u, row)), s === 1);
      // The support port lies vertically beneath the ankle axis. Pin the
      // fan to that actual point on the floor. Only the medial boundary
      // lifts into the arch. Raising the centre would miss the required
      // contact even with the heel itself resting on the floor.
      if (naked)
        cap(
          m,
          n,
          m.vertex(at([0, 0, 0]), id),
          (u) => m.weld(...sample(u, [0, 39, 142, 43])),
          s === 1,
        );
    },
  );
  if (naked) {
    // A separate, tapered row of toes starts within the forefoot. The
    // longest inner toe and shorter outer toes share one articulated hinge.
    const digits = [
      ["hallux", -33, 12, 157, 35],
      ["second", -12, 10, 162, 28],
      ["third", 7, 9, 160, 23],
      ["fourth", 24, 8, 153, 22],
      ["fifth", 39, 7, 139, 24],
    ] as const;
    for (const [name, x, radius, z, length] of digits) {
      const pivot = at([x, radius + 1, z]);
      d.part(id + "." + name, "Toe", id, pivot, "skin", 2, (m, l) => {
        m.ellipsoid(
          pivot,
          point([radius * scale, radius * scale, length * scale]),
          panel(l) + 2,
          panel(l),
          toes,
        );
      });
    }
    return;
  }
  d.part(id + ".sole", "Outsole", key, at([0, 10, 61]), "sole", 2, (m, l) => {
    const n = 4 * panel(l);
    loft(m, n, sole, (u, row) => m.weld(...sample(u, row)), s === 1);
    // Separate vertices hold a planar bottom normal at the bevel. The
    // centre lies at the same height as the entire ground contact loop.
    cap(
      m,
      n,
      m.vertex(at([0, 0, 0]), id),
      (u) => m.vertex(...sample(u, [0, 53, 195, 65])),
      s === 1,
    );
  });
  // Cross-lacing over the upper. Each crossing rests on the live
  // interpolated shoe surface, never on a separate fixed-size flat plane.
  for (let i = 0; i < 3; i++) {
    const from = upper[i],
      to = upper[i + 1];
    if (!from || !to) throw Error("Missing lace section");
    const row = (v: number): Row => [
      mix(from[0], to[0], v),
      mix(from[1], to[1], v),
      mix(from[2], to[2], v),
      mix(from[3], to[3], v),
    ];
    for (const direction of [1, -1] as const) {
      d.part(
        key + ".lace" + String(2 * i + (direction === 1 ? 1 : 2)),
        "Lace",
        key,
        sample(0, row(0.5))[0],
        "lace",
        1,
        (m, l) => {
          m.grid(
            panel(l),
            1,
            (u, v) => {
              const t = 0.5 + direction * (u - 0.5) * 0.64 + (v - 0.5) * 0.27;
              return m.vertex(...sample((u - 0.5) * 0.17, row(t), direction === 1 ? 2 : 4));
            },
            false,
            s === 1,
          );
        },
      );
    }
  }
}
