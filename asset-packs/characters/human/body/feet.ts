import type { Draft, Skin, V } from "../mesh";
import { extremity } from "../base/extremities";
import { claw, offset } from "../../species/body-growth";
import { traitsOf } from "../../species/traits";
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

/** The dress last carries its longest point 19 mm beyond the athletic
 * shoe. Lowering the vamp towards a thinner sole leaves room for the cap
 * seam. The first row sits below even the lowest Oxford ankle opening. */
const oxfordUpper: readonly Row[] = [
  [73, 40, 65, 53],
  [65, 42, 82, 57],
  [57, 43, 105, 60],
  [50, 44, 130, 61],
  [44, 45, 159, 61],
  [40, 47, 190, 61],
  [32, 49, 208, 61],
  [17, 50, 214, 61],
];
/** The leather welt turns out 3 mm before meeting the rubber outsole.
 * Both share the exact last ring, including the raised shank below. */
const welt: readonly Row[] = [
  [17, 50, 214, 61],
  [16, 53, 217, 64],
  [12, 53, 217, 64],
];
const dressSole: readonly Row[] = [
  [12, 53, 217, 64],
  [3, 53, 217, 64],
  [0, 51, 215, 62],
];

/** @param d - Inventory. @param r - Rest frame. @param s - Side.
 * @param opening - Optional registered ankle seam for another bind pose.
 * Both footwear and bare foot share the ankle pivot, toe hinge and floor.
 * The leg stops at the appropriate shaft height for the selected cut. */
export function feet(d: Draft, r: Frame, s: Side, opening?: (u: number) => readonly [V, Skin]) {
  const id = prefix(s) + "Foot",
    toes = prefix(s) + "Toes";
  const { point, ankle, foot: scale, p } = r;
  const start = shoeLine(r),
    naked = p.shoes === "none",
    boot = p.shoes === "boots",
    high = boot || p.shoes === "highTops",
    oxford = p.shoes === "oxfords";
  const vamp = oxford ? oxfordUpper : upper;
  const outsole = oxford ? dressSole : sole;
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
    if (!row) return opening?.(u) ?? legSection(r, s, u, start, 0);
    const [y, width, front, rear] = row;
    const a = u * 2 * Math.PI,
      cs = Math.cos(a),
      sn = Math.sin(a);
    const z = mix(-rear, front, (cs + 1) / 2);
    // A 12% indentation in the shank of the dress last separates a
    // compact heel from the ball. Lift the sole 9 mm there, fading to
    // zero before either contact patch. The ankle port sits over z = 0.
    const shank = oxford ? smooth(10, 42, z) * smooth(107, 51, z) : 0;
    const x = width * sn * (1 + 0.27 * cs + 0.16 * cs * cs) * (1 - 0.12 * shank);
    const arch = naked
      ? 11 * bell((z - 30) / 44) * Math.max(0, -sn) * (1 - smooth(0, 39, y))
      : 9 * shank * (1 - smooth(0, 30, y));
    return [
      at([x + lift * sn, y + arch + lift, z + lift * cs]),
      pair(id, toes, smooth(99, 155, z)),
    ];
  };
  const sculpt =
    r.studio && naked
      ? extremity(r, s, "foot", at, (u) => legSection(r, s, u, start, 0))
      : undefined;
  const key = id + (naked ? ".instep" : ".shoe");
  // A padded 14 mm rim wraps the shin. Derive shaft length from the
  // actual opening, so short legs and large feet cannot invert its rows.
  const height = mix(r.knee[1], ankle[1], start - 1) / scale;
  const lip: Row = [height - 5, 49, 59, 55];
  const rim: Row = [height - 14, 46, 56, 51];
  d.part(
    key,
    naked ? "Instep" : boot ? "Boot" : oxford ? "Oxford" : "Trainer",
    id,
    point(ankle, s),
    naked ? "skin" : "footwear",
    2,
    (m, l) => {
      const n = 4 * panel(l);
      if (sculpt && l === 0) {
        sculpt(m, "");
        return;
      }
      const cuts = naked ? bare : vamp;
      const rows: (Row | null)[] = [high ? rim : null];
      if (high) rows.push([mix(81, rim[0], 0.49), 43, 56, 51]);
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
    const strength = traitsOf(p)?.claws ?? 0;
    for (const [name, x, radius, z, length] of digits) {
      const pivot = at([x, radius + 1, z]);
      d.part(id + "." + name, "Toe", id, pivot, "skin", 2, (m, l) => {
        if (sculpt && l === 0) {
          sculpt(m, name);
          return;
        }
        m.ellipsoid(
          pivot,
          point([radius * scale, radius * scale, length * scale]),
          panel(l) + 2,
          panel(l),
          toes,
        );
      });
      if (strength >= 0.005) {
        // Toe ellipsoids stay parallel to +Z after toe-out places the
        // pivot. An embedded root and tip above the sole keep the port
        // unchanged. Curl just over half a toe radius towards the ground.
        const unit = point([scale, 0, 0])[0];
        claw(
          d,
          id + "." + name,
          toes,
          offset(pivot, [0, 0.36 * radius, 0.72 * length], unit),
          offset(pivot, [0, -0.54 * radius * strength, length + 21 * strength], unit),
          radius * unit * (0.28 + 0.38 * strength),
          s,
          true,
        );
      }
    }
    return;
  }
  if (high) {
    d.part(
      key + ".collar",
      "ShoeCollar",
      key,
      sample(0, lip)[0],
      boot ? "welt" : "lace",
      2,
      (m, l) => {
        loft<Row | null>(
          m,
          4 * panel(l),
          [null, lip, rim],
          (u, row) => m.weld(...sample(u, row)),
          s === 1,
        );
      },
    );
  }
  if (oxford) {
    d.part(key + ".welt", "Welt", key, sample(0, welt[1] ?? null)[0], "welt", 2, (m, l) => {
      loft(m, 4 * panel(l), welt, (u, row) => m.weld(...sample(u, row)), s === 1);
    });
  }
  d.part(id + ".sole", "Outsole", key, at([0, 10, 61]), "sole", 2, (m, l) => {
    const n = 4 * panel(l);
    loft(m, n, outsole, (u, row) => m.weld(...sample(u, row)), s === 1);
    // A separate fan keeps the bevel sharp and preserves a contact
    // directly beneath the ankle at every level, including dress shoes.
    const base = outsole.at(-1);
    if (!base) throw Error("Missing sole contact");
    cap(m, n, m.vertex(at([0, 0, 0]), id), (u) => m.vertex(...sample(u, base)), s === 1);
  });
  if (boot || oxford) {
    // The cap and counter are leather overlays on the last. A raised
    // bound edge catches a highlight, then settles onto the vamp. The
    // larger counter sweeps over the rear quarter, opposite the cap.
    for (const front of [true, false]) {
      const centre = front ? 0 : 0.5;
      const rows = front ? vamp.slice(4) : vamp.slice(1);
      const first = rows[0];
      if (!first) throw Error("Missing overlay section");
      d.part(
        key + (front ? ".cap" : ".counter"),
        front ? "ToeCap" : "HeelCounter",
        key,
        sample(centre, first)[0],
        "welt",
        1,
        (m, l) => {
          m.grid(
            2 * panel(l),
            rows.length - 1,
            (u, v) => {
              const row = rows[Math.round(v * (rows.length - 1))];
              if (!row) throw Error("Missing overlay section");
              const span = front ? mix(0.16, 0.29, v) : mix(0.42, 0.29, v);
              return m.vertex(...sample(centre + (u - 0.5) * span, row, v === 0 ? 2.7 : 1.7));
            },
            false,
            s === 1,
          );
        },
      );
    }
  }
  // Cross-lacing over the upper. Each crossing rests on the live
  // interpolated shoe surface, never on a separate fixed-size flat plane.
  // Add a fourth crossing between the raised rim and the vamp. Keep
  // IDs anchored at the toe end so a different shaft adds only one pair.
  for (let i = 0; i < (high ? 4 : 3); i++) {
    const from = i === 3 ? rim : vamp[i],
      to = i === 3 ? vamp[0] : vamp[i + 1];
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
