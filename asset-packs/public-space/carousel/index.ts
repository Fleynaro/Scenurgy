import type { AssetConstruction } from "@scenurgy/asset-sdk";
import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import { count, lighting, metres, stone, surface, timber, tint, toggle, type Spec } from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import { inlays } from "../workshop/lighting";
import { register } from "../workshop/provider";
import { turn, type V } from "../workshop/section";
import { equip } from "./mounts";
import { pavilion } from "./pavilion";

/** Mechanics and profile topology are independent of the finish and the city.
 * The shortest permitted radius leaves room for the longest carving at every
 * station. Wider pavilions can still use the same sparse, open arrangements. */
const controls = {
  radius: metres("Round platform radius", 4.85, 4.4, 5.8),
  deck: metres("Boarding level", 0.34, 0.28, 0.42),
  steps: count("Approach steps", 2, 1, 3),
  aisle: metres("Boarding stair width", 1.65, 1.35, 2.05),
  setback: metres("Outer aisle to saddle centre", 0.85, 0.74, 0.98),
  stations: count("Mount stations", 9, 6, 10),
  coaches: count("Bench carriages", 2, 0, 3),
  jumpers: toggle("Lift alternating mounts"),
  stroke: metres("Carved figure travel", 0.27, 0.12, 0.35),
  flying: toggle("Extended galloping legs"),
  skirts: toggle("Carriage side panels"),
  headroom: metres("Deck to turning frame", 3.06, 2.75, 3.45),
  bays: count("Crown panels", 14, 10, 16),
  rise: metres("Canopy rise", 1.34, 0.85, 1.87),
  overhang: metres("Canopy projection", 0.42, 0.29, 0.58),
  lantern: toggle("Raised roof lantern"),
  medallions: toggle("Embossed brow plates"),
  lamps: toggle("Fascia lamp circuit"),
  ...surface, timber, stone, ...lighting,
  paint: tint("Canopy enamel", 0x8c2835),
  metal: tint("Cream mouldings", 0xf3dfbf),
  pad: tint("Saddle and cushioning", 0x39292c),
};
export type Plan = Spec<typeof controls>;

/** @param p - Checked independent controls. @param i - One mount.
 * Evenly distribute integer coach slots instead of clustering them across
 * one side of the boarding lane. Alternate high/low starts on actual horses. */
function schedule(p: Plan, i: number) {
  const c = p.coaches, n = p.stations;
  const done = Math.ceil((i * c) / n);
  const coach = Math.ceil(((i + 1) * c) / n) !== done;
  return {
    angle: turn / 4 + turn * i / n,
    coach,
    high: !coach && p.jumpers && (i - done) % 2 === 1,
  };
}

/** @param p - Same plan that determines the installed shafts.
 * A six-segment cosine approximation eases into both stroke reversals. Each
 * paired translation is cumulative, not an absolute height. The final Y-axis
 * hinge carries the figure with the table. Exactly seven or fewer outputs
 * per mesh; no global time, separate script or host-only moving duplicate. */
function revolution(p: Plan): GalleryJoint {
  const hinge = (group: string) => ({
    root: "group." + group, kind: "hinge" as const,
    pivot: [0, p.deck, 0] as const, axis: [0, 1, 0] as const, radians: -turn,
  });
  const motion: GalleryJoint["motions"][number][] = [hinge("table")];
  for (let i = 0; i < p.stations; ++i) {
    const { coach, high } = schedule(p, i);
    const group = "mount" + i;
    if (!coach && p.jumpers) {
      let start = 0, previous = 0;
      for (const end of [0.125, 0.375, 0.5, 0.625, 0.875, 1]) {
        const level = (1 - Math.cos(turn * end)) / 2;
        motion.push({
          root: "group." + group, kind: "translate", phase: [start, end],
          delta: [0, (high ? -1 : 1) * p.stroke * (level - previous), 0],
        });
        start = end;
        previous = level;
      }
    }
    motion.push(hinge(group));
  }
  return {
    id: "turn", label: "Carousel revolution", initial: 0, durationTicks: 720,
    stops: [
      { id: "board", label: "Boarding", value: 0 },
      { id: "quarter", label: "Quarter turn", value: 0.25 },
      { id: "lift", label: "Opposite side", value: 0.5 },
      { id: "return", label: "Complete circuit", value: 1 },
    ],
    motions: motion,
  };
}

class Carousel {
  readonly controls = controls;

  /** @param p - Generated plan. @param stock - Actual lamp survey.
   * @param level - No control for a bank culled at this distance. The
   * stationary valance keeps light centres fixed as the animals move. */
  preview(p: Plan, stock: AssetConstruction, level: number) {
    return {
      joints: [revolution(p)],
      ...inlays(p, stock, level, "Marquee lights", 2.6, ([x, y, z]) => [x, y - 0.115, z]),
    };
  }

  /** @param f - This one fixture. @param p - Presentation-independent parameters. */
  compose(f: Fixture, p: Plan) {
    pavilion(f, p);
    for (let i = 0; i < p.stations; i++) {
      const { angle, coach, high } = schedule(p, i);
      equip(f, p, i, angle, coach, high);
    }
  }
}

export default register(new Carousel(), {
  id: "carousel",
  name: "Pavilion carousel",
  category: "Amusement rides",
  kg: 12300,
  description: "Turning timber platform with carved gallopers, coach benches and an independent fixed marquee.",
  examples: [
    ["Garden pavilion", "Raised lantern, low carriage sides and long-stride horses.", {}],
    ["Boardwalk gallery", "Wider passing aisle, dense horse ring and a low twelve-panel crown.",
      { stations: 10, radius: 5.62, setback: 0.96, coaches: 1, bays: 12,
        flying: false, rise: 1.07, lantern: false, headroom: 3.32, paint: 0x275675 }],
    ["Orchard standers", "Low fixed mounts, no coach, sparse unlit cornice.",
      { stations: 6, coaches: 0, radius: 4.4, lamps: false, jumpers: false, bays: 10,
        flying: false, medallions: false, overhang: 0.32, paint: 0x356251 }],
    ["Festival saloons", "Three open bench cars below a steep, fluted roof.",
      { coaches: 3, stations: 8, radius: 5.04, stroke: 0.31, bays: 16, rise: 1.75, aisle: 1.91,
        deck: 0.4, steps: 3, skirts: false, metal: 0xe7d29b, paint: 0x65456a }],
  ],
});
