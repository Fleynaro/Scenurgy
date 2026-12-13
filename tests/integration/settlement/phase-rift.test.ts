import { assert, it, expect } from "vitest";
import {
  materializeDescent,
  inspectDescent,
  parcelCells,
  type SiteSketch,
  type Cell,
  type SiteSample,
  type DescentDemand,
} from "@scenurgy/settlement-pack";
import {
  descentSitePack,
  cavernSitePack,
  karstSitePack,
  bendSitePack,
  siteOrientationPack,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { survey } from "./forest-work";
import { crossRift } from "./rift-walk";
import { throatWidth } from "./descent-aperture";
import { fingerprint } from "./wet-rim";
import { inspectStripe } from "./rift-stripe";

const examples = [
  {
    seed: 661241,
    turned: false,
    size: 23,
    pitch: 4.63,
    relief: 18.4,
    fallMm: 4375,
    gradePermille: 240,
    bank: "west",
    throatMm: 4610,
    talus: 17,
    control: 4450,
    ticks: 1352,
    prior: "56ea6517ce62d3e38c52da7fc041775b74a5521cdf685be1f96f050b49f87373",
  },
  {
    seed: 237499,
    turned: true,
    size: 22,
    pitch: 5.36,
    relief: 27.1,
    fallMm: 5000,
    gradePermille: 238,
    bank: "east",
    throatMm: 5630,
    talus: 31,
    control: 5037,
    ticks: 1406,
    prior: "a466f56264a7abb2390de5bf53f5f5a2721f0c329d1d00bb20b683bc4b7126a9",
  },
] as const;
const stock = (q: DescentDemand) => [
  siteOrientationPack,
  cavernSitePack,
  karstSitePack,
  descentSitePack(q),
];
type Story = (typeof examples)[number];

/** @param story - Separate upland or lower basin with opposite turns.
 * @param depth - Minimum longitudinal pitch count from the provider's
 * installed physical extent. @returns A held-out Director request; keep a
 * single clear approach on the last station, not a grade or a hidden pose. */
function terrain({ turned, size, pitch, relief }: Story, depth: number): SiteSketch {
  const at = (u: number, v: number): Cell => (turned ? [v, u] : [u, v]),
    samples: SiteSample[] = [];
  for (let a = 0; a < size; a++)
    for (const v of [0, size - 1]) {
      samples.push({ at: at(a, v), layer: "water", value: 0 });
      if (a > 0 && a < size - 1 && a !== 16)
        samples.push({ at: at(v, a), layer: "water", value: 0 });
    }
  samples.push({ at: at(7, 10), layer: "height", value: turned ? 0.28 : 0.83 });
  return {
    size,
    cellSize: pitch,
    rivers: 1,
    lakes: 0,
    relief,
    vegetation: 0.32,
    style: { period: 0.2, richness: 0.44, hue: 90 },
    items: [
      {
        id: "drift",
        form: "rift:NarrowDescent",
        pin: at(size - 1 - (depth + 1) / 2, 6),
        facing: turned ? "south" : "east",
      },
      { id: "cabin", form: "house", pin: at(4, 5) },
    ],
    links: [],
    samples,
  };
}

for (const story of examples)
  it(
    "restores a continuous " +
      (story.turned ? "south" : "east") +
      " incline over a formerly upright support stripe",
    async () => {
      const { seed, pitch, fallMm, gradePermille, throatMm, talus, bank, control } = story;
      const old = { fallMm, gradePermille, throatMm, talus, bank, throatFit: "metric/v1" } as const;
      const q = { ...old, floorFit: "phase/v1" } as const;
      const recipe = descentSitePack(q).recipes[0];
      assert(recipe);
      const input = terrain(story, parcelCells(recipe, pitch).depth);
      await expect(survey(seed, input, bendSitePack, stock(old))).rejects.toThrow(
        '"kind":"Unresolved","reason":"Unsupported"',
      );
      const w = await survey(seed, input, bendSitePack, stock(q));
      const item = w.plan.placed.find((i) => i.id === "drift");
      assert(item);
      expect(item.form).toBe("rift:Sink");
      expect(item.turn).toBe(story.turned ? 0 : 1);
      expect(w.plan.rivers).toHaveLength(1);
      expect(w.plan.placed.find((i) => i.id === "cabin")?.form).toBe("house");
      expect(w.kit.metadata.packPin("rift")?.version).toMatch(/^1\.4\.0-/u);
      for (const detail of [8, 16, 32] as const) {
        const before = materializeDescent(old, item, pitch, w.plan.seed, detail);
        const after = materializeDescent(q, item, pitch, w.plan.seed, detail);
        const read = inspectDescent(item, after, q);
        assert(read.kind === "Measured");
        expect(read.side).toBe(story.turned ? 1 : -1);
        expect(read.slab).toBeGreaterThan(1.5);
        expect(throatWidth(after)).toBe(throatWidth(before));
        expect(after.batches.length).toBe(2);
        const count = after.batches.reduce((n, b) => n + b.indices.length / 3, 0);
        expect(count).toBeLessThan(detail === 8 ? 10000 : detail === 16 ? 18500 : 35000);
        if (detail === 16) {
          expect(fingerprint(before)).toBe(story.prior);
          expect(inspectDescent(item, before, old)).toEqual({
            kind: "Refused",
            reason: "Floor",
            leg: 6,
          });
          inspectStripe(before, after, 16);
        }
        // No hazardous alignment at this tier: even the new release must
        // reproduce every old index, semantic range and surface attribute.
        if (detail === 32) expect(fingerprint(after)).toBe(fingerprint(before));
      }
      // A *different* prior grade fits the same pad. No solver retry or
      // silent relaxation of the target slope is allowed in the new World.
      const prior = await survey(seed, input, bendSitePack, stock({ ...old, fallMm: control }));
      expect(prior.plan).toEqual(w.plan);
      await expect(restoreSite(w.cold, undefined, prior.kit)).rejects.toThrow();
      await expect(restoreSite(prior.cold, undefined, w.kit)).rejects.toThrow();
      const ticks = await crossRift(w, prior, item, q);
      expect(ticks).toBe(story.ticks);
    },
    60000,
  );

it("avoids independently aligned coarse and inspection strips without changing the requested slope", () => {
  const pitch = 4.63;
  for (const [fallMm, gradePermille, bank, detail, leg] of [
    [4000, 225, "east", 8, 6],
    [3900, 245, "west", 32, 9],
  ] as const) {
    const old = {
      fallMm,
      gradePermille,
      throatMm: 4610,
      talus: 17,
      bank,
      throatFit: "metric/v1",
    } as const;
    const fitted = { ...old, floorFit: "phase/v1" } as const;
    const rec = descentSitePack(fitted).recipes[0];
    assert(rec);
    const item = {
      id: "drift",
      form: rec.form,
      ...parcelCells(rec, pitch),
      floors: 1,
      style: { period: 0.4, hue: 32, richness: 0.38 },
      support: "land",
      entrance: true,
    } as const;
    const before = materializeDescent(old, item, pitch, 2293906130, detail);
    const after = materializeDescent(fitted, item, pitch, 2293906130, detail);
    expect(inspectDescent(item, before, old)).toEqual({ kind: "Refused", reason: "Floor", leg });
    expect(inspectDescent(item, after, fitted).kind).toBe("Measured");
    inspectStripe(before, after, detail);
    expect(() =>
      descentSitePack({ ...old, floorFit: "phase/v999" } as unknown as DescentDemand),
    ).toThrow(RangeError);
    expect(() => descentSitePack({ fallMm, gradePermille, bank, floorFit: "phase/v1" })).toThrow(
      RangeError,
    );
  }
}, 15000);
