import { assert, expect, it } from "vitest";
import {
  parcelCells,
  type SiteSketch,
  type Cell,
  type DescentDemand,
} from "@scenurgy/settlement-pack";
import {
  descentSitePack,
  cavernSitePack,
  karstSitePack,
  thicketSitePack,
  siteOrientationPack,
} from "@scenurgy/settlement-pack/specialists";
import { walkRiftWindow } from "./rift-walk";
import { survey } from "./forest-work";
import { front } from "./site-footpath";
import { watershed } from "./watershed";

const extra = (q: DescentDemand) => [
  siteOrientationPack,
  cavernSitePack,
  karstSitePack,
  descentSitePack(q),
];
const cases = [
  {
    turned: false,
    seed: 774639,
    fallMm: 4375,
    gradePermille: 240,
    throatMm: 4610,
    bank: "west",
    talus: 17,
    pitch: 4.63,
    wet: 10,
    dry: 23,
    rise: 1.40544857,
    ticks: 1616,
    lock: "50aa3b0818b1883a38fea3c27b4d69558a5019035c4de903fc43201311bbdf66",
  },
  {
    turned: true,
    seed: 834959,
    fallMm: 5000,
    gradePermille: 238,
    throatMm: 5630,
    bank: "east",
    talus: 31,
    pitch: 5.36,
    wet: 21,
    dry: 7,
    rise: -1.66903257,
    ticks: 1712,
    lock: "6bbc94e75e3ef6940fe0684479ffba1c0e2e37d75d779e45909658aca68127bf",
  },
] as const;

// End the same four-hub painted trail at the first station beyond the
// rotated cut. No authored elevation on the trail or on either shelf.
function scene(v: (typeof cases)[number]) {
  const { turned, fallMm, gradePermille, throatMm, bank, talus, pitch, wet, dry } = v;
  const q: DescentDemand = {
    fallMm,
    gradePermille,
    throatMm,
    bank,
    talus,
    throatFit: "metric/v1",
    floorFit: "phase/v1",
  };
  const recipe = descentSitePack(q).recipes[0];
  assert(recipe);
  const { depth } = parcelCells(recipe, pitch);
  const at = (u: number, v: number): Cell => (turned ? [v, u] : [u, v]);
  const land = watershed(turned, wet, dry, pitch);
  const brief: SiteSketch = {
    ...land,
    relief: 34.4,
    vegetation: 0.29,
    samples: [...land.samples, { at: at(16, turned ? 25 : 5), layer: "height", value: 0.94 }],
    items: [
      {
        id: "ore",
        form: "rift:NarrowDescent",
        facing: turned ? "north" : "west",
        pin: at(3 + (depth + 1) / 2, dry),
      },
    ],
  };
  return { q, brief, at };
}

for (const v of cases)
  it(
    "crosses a graded dry trail from the signed watershed to the lower shelf and back: " +
      String(v.seed),
    async () => {
      const { q, brief, at } = scene(v);
      const w = await survey(v.seed, brief, thicketSitePack, extra(q));
      expect(w.kit.metadata.lock).toBe(v.lock);
      expect(w.kit.metadata.packPin("rift")?.version).toMatch(/^1\.4\.0-/u);
      expect(w.kit.metadata.packPin("habitat")?.version).toMatch(/^1\.18\.0-/u);
      const item = w.plan.placed.find((i) => i.id === "ore");
      assert(item);
      expect(front(item)).toEqual(at(3, v.dry));
      const tile = ([x, z]: Cell) => w.plan.tiles[x + z * w.plan.size];
      const rim = tile(at(0, v.dry)),
        crest = tile(at(16, v.turned ? 25 : 5));
      assert(rim && crest);
      expect(crest.y).toBeCloseTo(0.94 * brief.relief, 5);
      expect(item.y - rim.y).toBeCloseTo(v.rise, 5);
      expect(w.plan.rivers).toHaveLength(1);
      const first = await walkRiftWindow(w, item, q, { reverse: false });
      const last = await walkRiftWindow(w, item, q, { reverse: true });
      expect(first.ticks).toBe(v.ticks);
      expect(last.ticks).toBe(first.ticks);
      expect(last.pages).toEqual(first.pages);
    },
    60000,
  );
