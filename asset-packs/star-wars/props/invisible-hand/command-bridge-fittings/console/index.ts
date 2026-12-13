import { block, mapProfile, type Profile } from "../../../shared/profiles";
import { offset, panel, radians, span } from "../forms";
import { fitting } from "../model";

/** One independent chord. Matching half-angle mitres permit an open chain
 * of arbitrary headings; there is no built-in horseshoe, room or station. */
export const bridgeConsole = fitting(
  "bridge-console",
  "Bridge console rail",
  "Mitred work rail with raked foot bays, a luminous cornice and a control strip.",
  {
    width: [2.4, 1.2, 5.4, 0.01, "Length at centreline (m)"],
    height: [1.08, 0.75, 1.45, 0.01, "Rail height (m)"],
    depth: [0.82, 0.5, 1.15, 0.01, "Foot depth (m)"],
    leftMiter: [0, -42, 42, 0.1, "Left cut (degrees)"],
    rightMiter: [0, -42, 42, 0.1, "Right cut (degrees)"],
    bays: [2, 1, 6, 1, "Repeated cassettes"],
    apron: [0.54, 0.36, 0.61, 0.01, "Apron height fraction"],
    rake: [0.23, 0.12, 0.33, 0.01, "Apron setback / depth"],
    recess: [0.16, 0.07, 0.24, 0.01, "Bay cheek fraction"],
    grilleBars: [3, 0, 6, 1, "Vent bars per bay"],
    stripHeight: [0.23, 0.08, 0.4, 0.01, "Lower lamp / apron"],
    lenses: [5, 1, 10, 1, "Top lights per bay"],
    rows: [2, 1, 3, 1, "Crown light rows"],
    hatches: [true, "Operator-side access plates"],
    keys: [6, 0, 12, 1, "Operator keys per bay"],
    rearLights: [true, "Lower bay diffusers"],
    crown: [true, "Luminous rail inserts"],
  },
  ["frame", "edge", "skin", "gap", "signal", "amber"],
  [
    ["Bridge perimeter", "Two sloped steel bays with a continuous lime crown.", {}],
    [
      "Outer turn",
      "A chamfered sweep, dark inset, deep vent bank and fewer guides.",
      {
        width: 3.6,
        bays: 3,
        leftMiter: -24,
        rightMiter: 24,
        apron: 0.42,
        grilleBars: 5,
        rake: 0.31,
        signal: 0x7cdcff,
        rows: 1,
        skin: 0x334356,
      },
    ],
    [
      "Low apron",
      "Single short ochre maintenance section with an unlit crown.",
      {
        width: 1.5,
        height: 0.86,
        depth: 0.62,
        bays: 1,
        crown: false,
        hatches: false,
        grilleBars: 2,
        keys: 0,
        skin: 0x8e582b,
        frame: 0x302c30,
        signal: 0xffab39,
        wear: 0.72,
      },
    ],
  ],
  (d, p) => {
    const left = radians(p.leftMiter),
      right = radians(p.rightMiter);
    // The profile lives in unit width. The local end planes have equations
    // x = ±w/2 + z tan(angle); interpolate between them at the same z. Even
    // the narrowest 1.2 m rail keeps >0.16 m at ±42° and 1.15 m depth.
    const a = (p.depth * Math.tan(left)) / p.width,
      b = (p.depth * Math.tan(right)) / p.width;
    const cut = (profile: Profile) =>
      mapProfile(profile, ([x, y, z]) => [x + z * ((0.5 - x) * a + (0.5 + x) * b), y, z]);
    d.end(-1, left);
    d.end(1, right);
    // A central unbroken web keeps the two joint datums in solid metal.
    // Its narrow upper edge leaves the slanted skirt legible from either end.
    d.add("shoe", "foot", "frame", cut(block(0, 0.039, 0, 1, 0.078, 1)), {
      solid: true,
      foot: [0, 0, p.width * 58],
    });
    d.add("beam", "rail", "frame", cut(block(0, 0.501, 0.088, 1, 0.87, 0.456)), { solid: true });
    d.add(
      "shelf",
      "edge",
      "skin",
      cut(
        span(-0.5, 0.5, [
          [0.675, 0.301],
          [0.81, 0.482],
          [0.845, 0.482],
          [0.848, 0.29],
        ]),
      ),
      { solid: true },
    );
    d.add("seal", "strip", "gap", cut(block(0, 0.897, 0.063, 1, 0.028, 0.538)), { last: 1 });
    d.add(
      "crown",
      "cap",
      "edge",
      cut(
        span(-0.5, 0.5, [
          [0.907, -0.197],
          [0.907, 0.332],
          [0.959, 0.332],
          [0.987, 0.273],
          [0.987, -0.181],
        ]),
      ),
      { solid: true },
    );
    d.add("capInset", "rail", "gap", cut(block(0, 0.986, 0.042, 1, 0.013, 0.378)));
    const interval = 1 / p.bays;
    for (let i = 0; i < p.bays; i++) {
      const k = "bay" + String(i),
        lo = -0.5 + interval * i,
        hi = lo + interval,
        x = (lo + hi) / 2;
      d.group(k, "consoleBay", [x, 0.5, 0]);
      const shoulder = p.recess * interval;
      // Sloping rear panels meet the runner. In the reference the lamp sits
      // *in the inclined face*, not on a floating screen parallel to it.
      const shell = (y: number) => -0.5 + (p.rake * (y - 0.06)) / (p.apron - 0.06);
      const slope = (
        x0: number,
        x1: number,
        y0: number,
        y1: number,
        offset: number,
        depth: number,
      ) =>
        cut(
          span(x0, x1, [
            [y0, shell(y0) + offset],
            [y1, shell(y1) + offset],
            [y1, shell(y1) + offset + depth],
            [y0, shell(y0) + offset + depth],
          ]),
        );
      d.add(
        k + ".skirt",
        "apron",
        "skin",
        cut(
          span(lo, hi, [
            [0.06, -0.43],
            [p.apron, -0.43 + p.rake],
            [p.apron, 0.036],
            [0.06, 0.036],
          ]),
        ),
        { solid: true },
      );
      for (const side of [-1, 1]) {
        const x0 = side < 0 ? lo : hi - shoulder;
        d.add(
          k + (side < 0 ? ".port" : ".starboard"),
          "brace",
          "frame",
          cut(
            span(x0, x0 + shoulder, [
              [0.06, -0.5],
              [p.apron, -0.5 + p.rake],
              [p.apron, 0.008],
              [0.06, 0.008],
            ]),
          ),
          { solid: true },
        );
      }
      if (p.rearLights) {
        // Keep the whole strip below the shoulder even at maximum aperture.
        const y = 0.079 + p.apron * 0.095,
          end = y + p.apron * p.stripHeight;
        d.add(
          k + ".bright",
          "light",
          "signal",
          slope(lo + shoulder, hi - shoulder, y, end, 0.062, 0.016),
        );
      }
      const y = (p.apron + 0.87) / 2,
        h = 0.87 - p.apron;
      const w = interval * 0.79;
      d.add(
        k + ".bezel",
        "housing",
        "edge",
        cut(offset(x, y, -0.151)(panel(w, h * 0.92, 0.031, 0.22))),
        { last: 1 },
      );
      d.add(
        k + ".intake",
        "grille",
        "gap",
        cut(offset(x, y, -0.176)(panel(w * 0.86, h * 0.75, 0.025, 0.23))),
        { last: 1 },
      );
      for (let j = 0; j < p.grilleBars; j++) {
        const yy = y + ((j + 0.5) / p.grilleBars - 0.5) * h * 0.6;
        d.add(
          k + ".slat" + String(j),
          "slat",
          "skin",
          cut(block(x, yy, -0.193, w * 0.73, (0.41 * h) / p.grilleBars, 0.014)),
          { last: 0 },
        );
      }
      if (p.hatches) {
        // Recessed inspection covers sit under the keyboard lip. One finish
        // tray and two inclined corners give the operator side some relief,
        // without reserving extra collision space in the access path.
        d.add(
          k + ".access",
          "plate",
          "skin",
          cut(offset(x, 0.386, 0.317)(panel(interval * 0.866, 0.495, 0.031, 0.17))),
          { last: 1 },
        );
        d.add(
          k + ".reveal",
          "panel",
          "frame",
          cut(offset(x, 0.391, 0.33)(panel(interval * 0.787, 0.433, 0.023, 0.17))),
          { last: 1 },
        );
        d.add(
          k + ".latch",
          "strip",
          "gap",
          cut(block(x, 0.521, 0.345, interval * 0.35, 0.057, 0.021)),
          { last: 0 },
        );
        d.add(
          k + ".pull",
          "rail",
          "edge",
          cut(block(x, 0.538, 0.354, interval * 0.322, 0.021, 0.031)),
          { last: 0 },
        );
        d.add(
          k + ".sill",
          "strip",
          "edge",
          cut(block(x, 0.178, 0.329, interval * 0.502, 0.021, 0.025)),
          { last: 0 },
        );
      }
      // Equal narrow lens pitch preserves the dot pattern on the angled ends.
      // Simple four-corner inserts retain the cap colour at long range.
      if (p.crown) {
        for (let row = 0; row < p.rows; row++)
          for (let j = 0; j < p.lenses; j++) {
            const xx = lo + (interval * (j + 0.5)) / p.lenses,
              zz = 0.042 + 0.34 * ((row + 0.5) / p.rows - 0.5);
            d.add(
              k + ".r" + String(row) + "l" + String(j),
              "lens",
              "signal",
              cut(block(xx, 0.996, zz, (interval * 0.92) / p.lenses, 0.008, 0.295 / p.rows)),
            );
          }
      }
      for (let j = 0; j < p.keys; j++) {
        const xx = lo + interval * (0.13 + (0.74 * (j + 0.5)) / p.keys);
        d.add(
          k + ".key" + String(j),
          "key",
          j % 3 === 0 ? "amber" : "gap",
          cut(block(xx, 0.853, 0.39, (interval * 0.55) / p.keys, 0.02, 0.105)),
          { last: 0 },
        );
      }
      for (let j = 0; j < p.lenses; j++) {
        const xx = lo + (interval * (j + 0.5)) / p.lenses;
        d.add(
          k + ".edge" + String(j),
          "plate",
          "skin",
          cut(block(xx, 0.945, -0.198, (interval * 0.84) / p.lenses, 0.046, 0.024)),
          { last: 1 },
        );
      }
    }
  },
);
