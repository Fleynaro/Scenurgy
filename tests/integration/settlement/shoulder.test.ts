import { surveyPigment } from "./survey-pigment";
import { pickSkirt } from "./shoulder-pick";
import { it, expect } from "vitest";
import {
  hillsideSitePack,
  shoulderSitePack,
  seatedSitePack,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { survey } from "./forest-work";
import { preserved, range } from "./slope-range";
import { surveyFoliage } from "./slope-evidence";
import { reading } from "./shoulder-read";
import { basinBrief } from "../player/p20-basin-input";
import { probeNature } from "../player/p20-nature-probe";
it.each([
  {
    seed: 356093,
    brief: basinBrief(0.8, 4.25, 36.8),
    archive: {
      near: "42e7fa1da9fb88477d8b5f3b7bd944fe77c42b39f4e8546ec73123903d3a442f:e1eedfc041a1a4ddd776c37a15d4e5af944435d81673df7aeba5c947b3e2cb32",
      far: "64d0fad955767228c5716db613a6e0212bc3f354406d6beac58b0c70e80edc92:e8b46d5fa8026426ce7116023f88cfb302cac4b8072052389cfbedfe0c14fa2a",
    },
  },
  {
    seed: 774371,
    brief: {
      size: 27,
      cellSize: 2.91,
      relief: 32.35,
      vegetation: 0.84,
      rivers: 1,
      lakes: 1,
      items: [],
      links: [],
      style: { period: 0.73, hue: 14, richness: 0.34 },
      samples: [],
    },
    archive: {
      near: "a2ca3f83779bc90169bb0a8093fbfa940eb9bd1bd7052b91a7bbdb7fc4613897:4a6a28404fee586c97f02182d3247b66a57357c79c01873849568d2dd8dadbf2",
      far: "e8a284c35fbfbb9097250d18217bb01d61b7104a558a1b83db4ac48c9b504930:a7340a7cbe593909275177b276af961795caff26942161ca904dd4d88973d75d",
    },
  },
])(
  "preserves downhill crown reach on $seed",
  async ({ seed, brief, archive }) => {
    const prior = await survey(seed, brief, hillsideSitePack),
      next = await survey(seed, brief, shoulderSitePack);
    expect(next.plan).toEqual(prior.plan);
    await expect(restoreSite(prior.cold, undefined, next.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    await expect(restoreSite(next.cold, undefined, prior.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    expect(next.charge).toBe(prior.charge);
    expect(next.contact).not.toBe(prior.contact);
    const pitch = next.plan.cellSize;
    for (const detail of ["near", "far"] as const) {
      const a = prior[detail],
        b = next[detail];
      preserved(a.mesh, b.mesh);
      const old = reading(a.mesh, pitch),
        current = reading(b.mesh, pitch);
      const report = surveyFoliage([{ mesh: b.mesh, offset: [0, 0] }], pitch);
      const stats = [];
      for (const [key, tree] of old.measured) {
        const item = current.measured.get(key);
        if (!item) throw Error("Missing stand");
        if (!tree.below || !tree.above || !item.above || !item.below) continue;
        const radius = item.wide - tree.wide,
          skirt = tree.low - item.low;
        const d0 = tree.down / tree.below,
          d1 = item.down / item.below,
          u0 = tree.up / tree.above,
          u1 = item.up / item.above;
        const lift = u1 - d1 - (u0 - d0);
        if (Math.abs(skirt) > 0.001) expect(item.mismatch).toBe(0);
        stats.push({ key, radius, skirt, low: d0 - d1, lift });
      }

      const count = stats.length;
      expect(count).toBeGreaterThan(150);
      expect(stats.filter((v) => v.skirt > 0.25).length).toBeGreaterThan(0.45 * count);
      expect(stats.reduce((s, r) => s + r.radius, 0)).toBeGreaterThan(0.02 * count);
      expect(stats.reduce((s, r) => s + r.lift, 0)).toBeGreaterThan(0.05 * count);
      expect(stats.reduce((s, r) => s + r.low, 0)).toBeGreaterThan(0.35 * count);
      expect(current.centres).toEqual(old.centres);
      expect(current.bad).toBeLessThan(old.bad / 2);
      expect(current.wood).toBe(0);
      expect(current.stem).toBe(0);
      expect(current.marked).toBe(old.marked);
      const example = stats.find((s) => s.skirt > 0.5);
      if (!example) throw Error("Missing visible change");
      pickSkirt(b.mesh, example.key);
      expect(surveyPigment(a.mesh)).toBe(archive[detail]);
      expect([b.bytes, b.triangles, b.draws]).toEqual([a.bytes, a.triangles, a.draws]);
      expect([...report.values()].filter((v) => v.buried)).toHaveLength(0);
      expect(current.under).toBe(0);
    }
    if (seed === 356093) {
      // The WebGL2 shoulder capture predates the foliage colour correction.
      expect(surveyPigment(next.near.mesh)).toBe(
        "f51f85c8aa292efeeb530d1554c79f73dbe17237ae5c221c5096e8848ccfbc8a:7c2334048f0a3b94a29bc289bfc6fc70232323efaf0bd8d7b1ae02a98e9e66f5",
      );
      expect(await probeNature(next.plan, next.near.mesh, [12, 11])).toBe(6);
    }
  },
  45000,
);

it.each([
  {
    seed: 107913,
    cellSize: 3.29,
    relief: 33.17,
    remote:
      "dcc8d0e064d8813a7efbfed0e0b17684f7bbd30ba24de7c188407fc7ae5caa64:e75d65fe0d39bb9cb050cb79d16770afcea27d98d679d0be0727afff2a3e8c3c",
  },
  {
    seed: 847577,
    cellSize: 3.7,
    relief: 27.65,
    remote:
      "515518fce3d2112539736113ff959764afa5e1b9a86f2479e03c3b1d6b8309f9:f5dc8b23ee5355343bac9da5b4d4f04af77edfea09e64c50e6d59ef91100ca89",
  },
])(
  "retains water rims, tree supports and exposure in signed watershed $seed",
  async ({ seed, cellSize, relief, remote }) => {
    const brief = {
      size: 31,
      cellSize,
      relief,
      vegetation: 0.84,
      rivers: 1,
      lakes: 1,
      items: [],
      links: [],
      style: { period: 0.13, hue: 140, richness: 0.46 },
      samples: [],
    };
    // Lock the baseline to the last pre-adaptation geometry: these pages are
    // known to cover buried crowns, not an already flat or unpopulated map.
    const old = await survey(seed, brief, seatedSitePack),
      fresh = await survey(seed, brief, shoulderSitePack);
    expect((await range(fresh, old)).archived).toBe(remote);
  },
  45000,
);
