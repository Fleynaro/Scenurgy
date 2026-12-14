import type { Assembly } from "../construction/assembly";
import { add, unit, type V } from "../construction/frame";
import { count, finish, lamp, range, toggle, type Values } from "../construction/inputs";
import type { AssetConstruction } from "@scenurgy/asset-sdk";
import { markingCircuits, register } from "../construction/provider";

const controls = {
  hoops: count("Bent hoops", 4, 1, 12),
  spacing: range("Stand spacing", 0.65, 0.37, 1.4, 0.01, "m"),
  height: range("Hoop centreline height", 0.79, 0.52, 1.4, 0.01, "m"),
  depth: range("Distance between feet", 0.78, 0.4, 1.28, 0.01, "m"),
  radius: range("Bend / half depth", 0.51, 0.24, 1),
  stagger: range("Alternate lift", 0, 0, 0.42, 0.01, "m"),
  offset: range("Alternate lateral shift", 0, -0.34, 0.34, 0.01, "m"),
  gauge: range("Tube radius", 0.027, 0.014, 0.049, 0.001, "m"),
  round: toggle("Round tube", true),
  stripe: range("Marker coverage", 0.24),
  reflective: toggle("Self-lit marker", false),
  tie: range("Locking bar fraction (0 = omit)", 0.5, 0, 0.86),
  cross: toggle("Low cross-rail", false),
  feet: range("Mount / tube width", 2.07, 1.2, 3.1),
  anchorHeight: range("Plinth height", 0.038, 0.012, 0.079, 0.001, "m"),
  ...finish,
  ...lamp,
};

/** Standing loops rather than generic decorative arches: actual gripping
 * rail, clear centre and two separately surveyed sockets per hoop. */
class CycleRackBuilder {
  readonly controls = controls;
  /** Only actual lights, never painted substitutes or absent coarse markings. */
  practicals(p: Values<typeof controls>, stock: AssetConstruction, level: number) {
    return p.reflective ? markingCircuits(p, stock, level, "Marker sleeves") : {};
  }
  /** @param w - Static, per-member survey. @param p - Admitted section and layout. */
  compose(w: Assembly, p: Values<typeof controls>) {
    const half = p.depth / 2,
      r = p.gauge;
    for (let i = 0; i < p.hoops; i++) {
      const group = "hoop." + String(i),
        x = (i - (p.hoops - 1) / 2) * p.spacing,
        z = (i % 2) * p.offset,
        high = p.height + (i % 2) * p.stagger,
        // At least 0.17 m of straight upright remains even on short racks.
        bend = Math.min(high - 0.17, half * p.radius),
        shoulder = high - bend,
        at = (u: number, y: number): V => [x, y, z + u];
      w.datum(group, at(0, high));
      for (const side of [-1, 1]) {
        const name = side === 1 ? "front" : "back",
          u = side * half;
        w.foot(group + "." + name, at(u, 0));
        w.rod(
          group,
          "base",
          name,
          "metal",
          at(u, 0),
          at(u, p.anchorHeight),
          r * p.feet,
          { taper: 0.91 },
          p.round,
        );
        w.rod(
          group,
          "post",
          name,
          "metal",
          at(u, p.anchorHeight / 2),
          at(u, shoulder + r * 0.16),
          r,
          {},
          p.round,
        );
        if (p.stripe > 0) {
          const origin = p.anchorHeight + (shoulder - p.anchorHeight) * (1 - p.stripe) * 0.62;
          w.rod(
            group,
            "sleeve",
            name,
            p.reflective ? "light" : "trim",
            at(u, origin),
            at(u, origin + (shoulder - p.anchorHeight) * p.stripe),
            r * 1.11,
            { last: 1 },
            p.round,
          );
        }
        if (p.tie > 0) {
          const y = p.anchorHeight + (shoulder - p.anchorHeight) * p.tie;
          w.rod(
            group,
            "collar",
            name,
            "trim",
            at(u, y - 0.019),
            at(u, y + 0.019),
            r * 1.14,
            { last: 0 },
            p.round,
          );
        }
        // Four equal quarter-turn chords. Extend to the tangent bisector:
        // R*tan(half angle) seals the outside corner of two capped sweeps.
        const corner = (j: number) =>
          at(
            side * (half - bend + bend * Math.cos((j * Math.PI) / 8)),
            shoulder + bend * Math.sin((j * Math.PI) / 8),
          );
        for (let j = 0; j < 4; j++) {
          const a = corner(j),
            b = corner(j + 1),
            e = unit(add(b, a, -1)),
            extra = r * Math.tan(Math.PI / 16);
          w.rod(
            group,
            "loop",
            name + "." + String(j),
            "metal",
            add(a, e, -extra),
            add(b, e, extra),
            r,
            {},
            p.round,
          );
        }
      }
      if (half - bend > 1e-6)
        w.rod(
          group,
          "loop",
          "crown",
          "metal",
          at(-half + bend, high),
          at(half - bend, high),
          r,
          {},
          p.round,
        );
      if (p.tie > 0) {
        const y = p.anchorHeight + (shoulder - p.anchorHeight) * p.tie;
        w.rod(group, "rail", "lock", "metal", at(-half, y), at(half, y), r * 0.71, {}, p.round);
        w.datum(group + ".lock", at(0, y));
      }
      // A site can use through-bolts or a connected pad. The link follows
      // actual socket positions even when alternating rows are offset.
      if (p.cross && i > 0)
        for (const side of [-1, 1]) {
          const y = p.anchorHeight * 0.6;
          w.rod(
            group,
            "rail",
            side === 1 ? "front" : "back",
            "metal",
            [x - p.spacing, y, (1 - (i % 2)) * p.offset + side * half],
            at(side * half, y),
            [p.anchorHeight * 0.34, r],
            {},
            false,
          );
        }
    }
  }
}
export default register(new CycleRackBuilder(), {
  id: "cycle-rack",
  name: "Cycle parking hoops",
  category: "Transit",
  kg: 51,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description:
    "Bent stands with optional tie rails, offset mounts, articulated feet and guide bands.",
  presets: [
    ["Market stands", "Bowed corners, lock bars and painted sleeves.", {}],
    [
      "Library arches",
      "Three semicircular brushed hoops on a joined pad.",
      {
        hoops: 3,
        radius: 1,
        spacing: 0.82,
        depth: 0.85,
        metal: 0xa7adab,
        tie: 0,
        cross: true,
        stripe: 0,
        polish: 0.82,
      },
    ],
    [
      "Canal terrace",
      "Tall and short squared uprights with staggered feet.",
      {
        hoops: 5,
        spacing: 0.48,
        depth: 0.58,
        height: 0.63,
        stagger: 0.3,
        offset: 0.18,
        radius: 0.25,
        round: false,
        gauge: 0.03,
        metal: 0x982e25,
        trim: 0xe2b869,
        tie: 0.34,
        cross: true,
        wear: 0.39,
      },
    ],
    [
      "Station beacons",
      "Two larger arches with luminous cuffs.",
      {
        hoops: 2,
        spacing: 0.95,
        height: 0.97,
        radius: 0.86,
        depth: 0.96,
        gauge: 0.042,
        light: 0x70c3ff,
        reflective: true,
        stripe: 0.62,
        tie: 0.24,
        metal: 0x213051,
      },
    ],
  ],
});
