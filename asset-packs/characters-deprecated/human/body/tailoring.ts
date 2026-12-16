import type { Draft, Skin, V } from "../mesh";
import { mix, panel, prefix, smooth, type Frame, type Side } from "./frame";

/** A local pattern point. Inputs are side, half-turn out from the centre,
 * height above the fork in trunk stations, and radial lift in reference
 * mm. Both the surface and its skin weights come from the live trunk. */
type Front = (s: Side, u: number, t: number, lift: number) => readonly [V, Skin];

/** [station, medial meridian, lateral meridian] on the front panel.
 * The half-turn chart scales every pattern with the wearer's actual girth.
 * A negative meridian wraps across the button line onto the opposite side. */
type Row = readonly [number, number, number];

/** @param t - Reference trunk station. @returns Half-width of the exposed
 * shirt in half-turns. A 310 mm closure station opens at 0.038 half-turn
 * per 100 mm rise. Above 600 the neck narrows quickly. Add a further 0.071
 * to counter that taper, then close under the inside of the neckband.
 * The widest opening stays well inside the armhole at one third. */
export function opening(t: number) {
  return Math.max(0, (t - 310) * 0.00038 + 0.071 * smooth(600, 661, t)) * (1 - smooth(675, 680, t));
}

/** @param d - Inventory of the complete figure.
 * @param r - Body and garment dimensions.
 * @param begin - Upper seam of the hem in reference trunk stations.
 * @param at - Position and weights from the shared front pattern.
 * Declare only trimmings belonging to the selected garment. No controls
 * depend on the wearer's frame, legwear, hand covering or footwear. */
export function tailoring(d: Draft, r: Frame, begin: number, at: Front) {
  const { p } = r;
  const suit = p.top === "suit";
  const collared = suit || p.top === "dressShirt";
  const tied = collared && p.neckwear === "tie";
  const shirt = suit ? "top.shirt" : "top";
  const cloth = suit ? "dressShirt" : "shirt";

  /** @param s - Mirrored side. @param u - Signed half-turn.
   * @param t - Trunk station. @param lift - Radial mm.
   * @returns The same surface on either side, including across the
   * centreline. Using absolute meridians preserves bilateral muscle shape. */
  const sample = (s: Side, u: number, t: number, lift: number) =>
    at(u < 0 ? (s === 1 ? -1 : 1) : s, Math.abs(u), t, lift);

  /** @param id - Stable semantic occurrence. @param kind - Part type.
   * @param parent - Garment or larger detail. @param paint - Finish role.
   * @param s - Side, +1 for strips crossing the centreline.
   * @param rows - Ascending outline of a cut textile piece.
   * @param lift - Edge offset above the base cloth in reference mm.
   * @param roll - Additional height at the middle of a turned fold.
   * @param last - Coarsest visible level. The two sides of a bevel share
   * one range, including a darker selvage at the edges. */
  function piece(
    id: string,
    kind: string,
    parent: string,
    paint: string,
    s: Side,
    rows: readonly Row[],
    lift: number,
    roll: number,
    last: 1 | 2 = 2,
  ) {
    const centre = rows[Math.floor(rows.length / 2)];
    if (!centre) throw Error("Missing tailoring pattern");
    const [t, inner, outer] = centre;
    const [anchor] = sample(s, (inner + outer) / 2, t, lift);
    d.part(id, kind, parent, anchor, paint, last, (m, l) => {
      // A quadratic arch reaches roll at u=1/2 and zero at either
      // endpoint. Keep the middle sample at every level for its ridge.
      const n = l === 0 ? 6 : l === 1 ? 4 : 2;
      /** @param u - Width fraction. @param v - Station index fraction.
       * @param layer - One at the face, zero inside the fold.
       * @returns A fresh index. Duplicate edge vertices keep bevel
       * normals independent of the broad panel and darken the return. */
      const vertex = (u: number, v: number, layer = 1) => {
        const row = rows[Math.round(v * (rows.length - 1))];
        if (!row) throw Error("Missing tailoring row");
        const arch = 4 * u * (1 - u);
        const shade = layer === 1 ? 0.77 + 0.23 * arch : 0.54;
        const [pos, skin] = sample(
          s,
          mix(row[1], row[2], u),
          row[0],
          layer === 1 ? lift + roll * arch : -2,
        );
        return m.vertex(pos, skin, {}, [shade, shade, shade]);
      };
      m.grid(n, rows.length - 1, vertex, false, s === -1);
      // Turn the standing edge 2 mm into the cloth. Without these
      // narrow side faces the profile of a raised tie or collar would
      // float in front of the chest. For the inner and bottom edges,
      // dLift × dHeight faces -X and dWidth × dLift faces -Y.
      // Reverse the opposite edges, and all four on the mirrored side.
      for (const end of [0, 1]) {
        const flip = (s === -1) !== (end === 1);
        m.grid(1, rows.length - 1, (layer, v) => vertex(end, v, layer), false, flip);
        m.grid(n, 1, (u, layer) => vertex(u, end, layer), false, flip);
      }
    });
  }

  /** @param parent - Owner of the closure. @param stations - Ordered
   * fastening locations above the fork. @param radius - Reference mm.
   * A flattened button protrudes just beyond the raised placket. Its
   * short depth is 36% of its radius, preserving the visible rim. */
  function buttons(parent: string, stations: readonly number[], radius: number) {
    for (const [i, t] of stations.entries()) {
      const [centre, skin] = at(1, 0, t, 8);
      d.part(parent + ".button" + String(i + 1), "Button", parent, centre, "button", 1, (m, l) => {
        m.ellipsoid(
          centre,
          r.point([radius, radius, radius * 0.36]),
          panel(l) + 2,
          l === 0 ? 5 : 3,
          skin,
        );
      });
    }
  }

  for (const s of [1, -1] as const) {
    const side = prefix(s);
    if (suit) {
      // The lapel roll starts under the fastening, widens up the chest,
      // turns inward at the notch (station 569) and folds over the collar.
      // The inside edge covers the shirt/jacket seam by ~2 to 6 mm.
      const profile: readonly (readonly [number, number])[] = [
        [293, 0.008],
        [310, 0.024],
        [342, 0.049],
        [388, 0.083],
        [421, 0.112],
        [460, 0.14],
        [480, 0.154],
        [500, 0.17],
        [520, 0.19],
        [540, 0.205],
        [558, 0.22],
        [569, 0.158],
        [586, 0.206],
        [600, 0.205],
        [620, 0.211],
        [640, 0.233],
        [651, 0.246],
        [661, 0.26],
      ];
      piece(
        "top." + side + "Lapel",
        "Lapel",
        "top",
        "lapel",
        s,
        profile.map(([t, u]) => [t, Math.max(0, opening(t) - 0.007), u]),
        5,
        6,
      );
    }
    if (collared) {
      // A pointed spread collar curls outward around the knot. The
      // loose version leaves an extra opening at the first shirt button.
      piece(
        shirt + "." + side + "Point",
        "Collar",
        shirt,
        cloth,
        s,
        [
          [564, 0.084, 0.087],
          [579, 0.069, 0.094],
          [600, 0.05, 0.111],
          [620, tied ? 0.025 : 0.039, 0.139],
          [640, 0.044, 0.17],
          [651, 0.066, 0.18],
          [661, 0.089, 0.188],
        ],
        12,
        4,
      );
    }
    if (p.top === "dressShirt") continue;
    // Waist pockets come in two cuts. The straight welt has a hanging
    // flap. The sports jacket opens along an oblique hand-entry slit.
    const id = "top." + side + "Pocket";
    if (suit) {
      piece(
        id,
        "Pocket",
        "top",
        "shirtTrim",
        s,
        [
          [146, 0.131, 0.345],
          [159, 0.131, 0.345],
        ],
        5,
        2,
        1,
      );
      piece(
        id + ".flap",
        "PocketFlap",
        id,
        "shirt",
        s,
        [
          [117, 0.145, 0.329],
          [123, 0.131, 0.345],
          [145, 0.131, 0.345],
          [155, 0.131, 0.345],
        ],
        8,
        3,
        1,
      );
    } else {
      piece(
        id,
        "Pocket",
        "top",
        "shirtTrim",
        s,
        [
          [165, 0.255, 0.29],
          [186, 0.232, 0.27],
          [211, 0.207, 0.244],
          [238, 0.18, 0.218],
          [265, 0.153, 0.191],
          [287, 0.134, 0.17],
        ],
        6,
        3,
        1,
      );
    }
  }

  if (!collared) return;
  if (suit) {
    // One breast welt, on the wearer's left. Two buttons follow the
    // overlapping front down to a narrow facing returning into the hem.
    piece(
      "top.breastPocket",
      "Pocket",
      "top",
      "shirtTrim",
      1,
      [
        [448, 0.159, 0.317],
        [465, 0.159, 0.317],
      ],
      6,
      2,
      1,
    );
    piece(
      "top.facing",
      "Placket",
      "top",
      "shirtTrim",
      1,
      [
        [begin, 0.05, 0.061],
        [57, 0.019, 0.03],
        [94, 0.011, 0.022],
        [135, 0.01, 0.021],
        [191, 0.01, 0.021],
        [250, 0.01, 0.021],
        [294, 0.01, 0.021],
      ],
      3,
      1,
      1,
    );
    buttons("top", [291, 207], 10);
  }
  if (!tied) {
    // Regular shirt placket, with a raised stitched edge. A knotted
    // necktie obscures this strip and its buttons entirely.
    const path = [
      ...(suit ? [] : [begin, 165, 191, 224, 250, 285, 310]),
      342,
      388,
      421,
      460,
      480,
      500,
      520,
      540,
      560,
      580,
      600,
      620,
      640,
      651,
    ];
    piece(
      shirt + ".placket",
      "Placket",
      shirt,
      suit ? "dressShirt" : "shirtTrim",
      1,
      path.map((t) => [t, -0.018, 0.018]),
      4,
      1,
    );
    buttons(shirt, suit ? [353, 438, 523, 608] : [183, 268, 353, 438, 523, 608], 5);
  }
  if (!tied) return;
  // The blade disappears into a closed jacket V. A standalone shirt
  // shows the full pointed end down to the belt. Keep the middle section
  // narrow at the knot. Mirror each half-width about the placket.
  const blade: readonly (readonly [number, number])[] = [
    ...(suit
      ? ([
          [310, 0.002],
          [342, 0.011],
          [367, 0.02],
          [388, 0.027],
        ] as const)
      : ([
          [145, 0.002],
          [176, 0.071],
          [207, 0.068],
          [250, 0.064],
          [285, 0.06],
          [310, 0.057],
          [342, 0.052],
          [367, 0.049],
          [388, 0.047],
        ] as const)),
    [405, suit ? 0.035 : 0.043],
    [421, 0.039],
    [439, 0.038],
    [460, 0.036],
    [480, 0.034],
    [500, 0.032],
    [520, 0.031],
    [540, 0.03],
    [560, 0.028],
    [580, 0.027],
    [600, 0.021],
    [612, 0.02],
  ];
  piece(
    "top.tie",
    "Necktie",
    shirt,
    "necktie",
    1,
    blade.map(([t, w]) => [t, -w, w]),
    7,
    3,
  );
  piece(
    "top.tie.knot",
    "Knot",
    "top.tie",
    "necktie",
    1,
    [
      [604, -0.019, 0.019],
      [614, -0.029, 0.029],
      [638, -0.052, 0.052],
      [646, -0.052, 0.052],
      [651, -0.054, 0.054],
      [661, -0.041, 0.041],
    ],
    14,
    9,
  );
}
