import { mix, pair, prefix, smooth, type Side } from "../body/frame";
import type { Draft, Skin, V } from "../mesh";
import { atlas, type Binding } from "./atlas";
import type { Sculpt } from "./sculpt";
import { sleeves } from "./sleeves";

type Station = readonly [y: number, width: number, front: number, back: number];
type Sample = readonly [V, Skin];

/** @param f - Morphed adult frame. @param lining - Registered skin under the coat.
 * @returns Half girth, front and back depths at seat, waist and chest.
 * Measure the actual edited lining, not the gender or a size name. The lower
 * band includes the trouser seat. A chest dart spans the entire bust instead
 * of tracing two anatomical peaks; waist suppression is limited below. */
function measures(f: Sculpt, lining: (f: Sculpt, v: Binding) => V) {
  const size = () => ({ width: 0, front: 0, back: 0 });
  const hip = size(),
    waist = size(),
    chest = size();
  const lowest = 798 + f.length(820),
    belt = 1005 + f.length(1005),
    rib = 1145 + f.length(1145),
    yoke = 1360 + f.length(1360);
  for (const v of atlas().bindings) {
    if (
      v.region !== "chest" &&
      v.region !== "waist" &&
      v.region !== "pelvis" &&
      !v.region.endsWith("Thigh")
    )
      continue;
    const [x, y, z] = lining(f, v);
    const h = y / f.scale;
    if (h < lowest || h > yoke) continue;
    const b = h < belt ? hip : h < rib ? waist : chest;
    b.width = Math.max(b.width, Math.abs(x) / f.scale);
    b.front = Math.max(b.front, z / f.scale);
    b.back = Math.max(b.back, -z / f.scale);
  }
  return { hip, waist, chest };
}

/** @param f - Current shape and cut. @param lining - Source-space material surface.
 * @returns A second, articulated pattern for structured tops. All sewing
 * addresses use one chart, including pocket flaps and the button line. */
export function outerwear(f: Sculpt, lining: (f: Sculpt, v: Binding) => V) {
  const { top, fit } = f.p,
    suit = top === "suit",
    bomber = top === "bomber";
  const { hip, waist, chest } = measures(f, lining);
  const ease = 9 + fit * 13 + (bomber ? 10 : 0);
  const bottom = suit ? 815 : bomber ? 931 : 892;
  // A pressed jacket hangs over the hip. The softer bomber has a much
  // shorter gathered welt with extra room immediately above its ribbing.
  const seat = hip.width + ease,
    bust = chest.width + ease;
  const middle = Math.max(waist.width + ease, 0.5 * (seat + bust) - (suit ? 23 : 13));
  const shoulder = f.shoulder[0] + f.span();
  const start = bomber ? 46 : suit ? 5 : 18;
  const base: Station = [bottom, seat, hip.front + ease, hip.back + ease];
  const collar: Station = [1472, 95 - 7 * f.w, 107, 96];
  const blouson = bomber ? 12 : 0;
  // At a deep chest the jacket can change gradient faster than a
  // 20 mm tie segment. Register that break with the blade's station
  // 560 before it can cut through the shirt. The lapel changes direction
  // at 558. Only the break moves; hem, chest depth and ease are unchanged.
  const shoulderFront = Math.max(139, 0.86 * chest.front);
  const corner =
    (shoulderFront - 115) / (1414 - 1364) - (chest.front - shoulderFront) / (1364 - 1298);
  const crest = suit
    ? mix(1364, mix(bottom, collar[0], 560 / 661), smooth(0.48, 0.82, corner))
    : 1364;
  const rows: Station[] = [
    base,
    [bottom + start, seat, base[2], base[3]],
    [bottom + start + 32, seat + blouson, base[2] + blouson, base[3] + blouson],
    [
      1082,
      middle + blouson,
      Math.max(waist.front, hip.front) + ease + blouson,
      Math.max(waist.back, 0.8 * hip.back) + ease + blouson,
    ],
    [
      1196,
      mix(middle, bust, 0.62),
      Math.max(waist.front, chest.front) + ease,
      0.93 * chest.back + ease,
    ],
    [1298, bust, chest.front + ease, chest.back + ease],
    [crest, Math.max(bust, shoulder + 13), shoulderFront + ease, chest.back + ease],
    [1414, shoulder + 19, 115 + ease, 108 + ease],
    [1441, shoulder + 12, 100 + ease * 0.6, 96 + ease * 0.6],
    [1456, shoulder - 5, 99 + ease * 0.35, 92 + ease * 0.35],
    collar,
  ];
  // A half-turn is the legacy trim coordinate. Flatten the centre of
  // the arc so a pocket and a lapel lie on cloth, not on individual ribs.
  const point = (angle: number, h: number, lift = 0): Sample => {
    let lo = base,
      hi = collar;
    for (const row of rows) {
      if (row[0] <= h) lo = row;
      else {
        hi = row;
        break;
      }
    }
    const k = lo === hi ? 0 : (h - lo[0]) / (hi[0] - lo[0]);
    const a = Math.sin(angle),
      b = Math.cos(angle);
    const x = a * (1 + 0.21 * b * b) * (mix(lo[1], hi[1], k) + lift);
    const front = mix(lo[2], hi[2], k),
      back = mix(lo[3], hi[3], k);
    const z = (front - back) / 2 + b * (1 + 0.26 * a * a) * ((front + back) / 2 + lift);
    const side = prefix(x < 0 ? -1 : 1);
    const skin =
      h < 919
        ? pair("hips", side + "Thigh", 0.29 * smooth(919, 786, h) * smooth(15, 105, Math.abs(x)))
        : h < 1018
          ? pair("hips", "spine", smooth(919, 1018, h))
          : h < 1100
            ? pair("spine", "lumbar", smooth(1018, 1100, h))
            : h < 1200
              ? pair("lumbar", "chest", smooth(1100, 1200, h))
              : pair(
                  "chest",
                  side + "Shoulder",
                  smooth(1290, 1390, h) * smooth(74, 185, Math.abs(x)),
                );
    // Cut back the two quarters just below the last fastening.
    const round = suit
      ? 37 * smooth(bottom + 89, bottom, h) * smooth(0.39, 0, Math.abs(a)) * Math.max(b, 0)
      : 0;
    return [f.metres(x, h + f.length(h) + round, z), skin];
  };
  const front = (side: Side, u: number, t: number, lift: number): Sample => {
    // Account for the neck taper in the shirt chart: do not shrink
    // the collar points down to the button-line width.
    const angle = side * Math.PI * u * mix(0.84, 0.69, smooth(520, 628, t));
    return point(angle, mix(bottom, collar[0], t / 661), lift);
  };
  const emit = (d: Draft) => {
    d.part("top.coat", "Jacket", "top", front(1, 0, 310, 0)[0], "shirt", 2, (m, l) => {
      const bands = rows.slice(1);
      m.grid(
        ([36, 24, 14] as const)[l],
        bands.length - 1,
        (u, v) => {
          const row = bands[Math.round(v * (bands.length - 1))];
          if (!row) throw Error("Incomplete coat chart");
          return m.vertex(...point(2 * Math.PI * u, row[0]));
        },
        true,
      );
    });
    d.part("top.hem", "Hem", "top", front(1, 0, 0, 0)[0], "shirtTrim", 2, (m, l) => {
      m.grid(
        ([36, 24, 14] as const)[l],
        2,
        (u, v) => {
          // Turn the underside back into the trousers rather than leaving
          // an open tube visible from below.
          const [pos, skin] = point(2 * Math.PI * u, bottom + start * Math.max(0, 2 * v - 1));
          return m.vertex(
            v === 0 ? [0.59 * pos[0], pos[1] + 3 * f.scale, 0.59 * pos[2]] : pos,
            skin,
          );
        },
        true,
      );
    });
    d.part(
      "top.stand",
      "Collar",
      "top",
      front(1, 0, 661, 0)[0],
      suit ? "lapel" : "shirtTrim",
      2,
      (m, l) => {
        m.grid(
          ([36, 24, 14] as const)[l],
          2,
          (u, v) => {
            const theta = u * 2 * Math.PI;
            const [[x, y, z], skin] = point(theta, collar[0]);
            const turn = v === 0 ? 1 : v === 0.5 ? 0.95 : 0.6;
            const rise = (suit ? 21 : bomber ? 17 : 31) - 10 * Math.cos(theta);
            return m.vertex(
              [x * turn, y + (v === 0 ? 0 : rise + (v === 1 ? -4 : 0)) * f.scale, z * turn],
              skin,
            );
          },
          true,
        );
      },
    );
    if (suit) {
      // Fold the shirt collar through the lapel opening rather than
      // leaving a white crew-neck ring around the entire suit.
      d.part(
        "top.insertCollar",
        "Collar",
        "top",
        front(1, 0, 652, 3)[0],
        "dressShirt",
        2,
        (m, l) => {
          m.grid(([18, 12, 8] as const)[l], 2, (u, v) => {
            const side = u < 0.5 ? -1 : 1;
            const fraction = Math.abs(2 * u - 1);
            const [[x, y, z], skin] = point(
              side * fraction * (v === 0 ? 0.5 : 1.28),
              collar[0],
              5 - 9 * smooth(0.74, 1, fraction),
            );
            const rise = (11 + 11 * fraction) * f.scale;
            const fold = v === 0 ? 1 : v === 0.5 ? 0.975 : 0.67;
            return m.vertex([x * fold, y + (v === 0 ? -2 * f.scale : rise), z * fold], skin);
          });
        },
      );
    }
    sleeves(d, f, lining);
  };
  return { front, emit };
}
