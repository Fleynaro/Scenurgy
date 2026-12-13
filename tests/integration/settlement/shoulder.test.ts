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
import { fingerprint } from "./wet-rim";
it.each([
  {
    seed: 356093,
    brief: basinBrief(0.8, 4.25, 36.8),
    archive: {
      near: "6ee38574a40b7257ce99f9f0858c61b32b75649c3d5f81125b028ffc9ffc2bd1",
      far: "06281f7ffa8bbacef76a3ad6b81b45bedbdab434c97bb47876600dea0df714cd",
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
      near: "e7eb9cafdc8ae7bec624e52855b8374444868b0524bd88db2fb986a8339e1ddd",
      far: "cfa0ad0423b4a6059e8f16328f90f4fa6b32f5c6f6f7c3faa723156778d4a891",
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
      expect(fingerprint(a.mesh)).toBe(archive[detail]);
      expect([b.bytes, b.triangles, b.draws]).toEqual([a.bytes, a.triangles, a.draws]);
      expect([...report.values()].filter((v) => v.buried)).toHaveLength(0);
      expect(current.under).toBe(0);
    }
    if (seed === 356093) {
      // Exact transferred packet used by the paired WebGL2 shoulder capture.
      expect(fingerprint(next.near.mesh)).toBe(
        "f4312b2f996dc585c79e5333153bc58bcb86ffb7f2c8cd570e8deddf40438709",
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
    remote: "c037e275f9a7161e33e5cbea5e9ac18573e1b115425d35c5974ff83878472ab8",
  },
  {
    seed: 847577,
    cellSize: 3.7,
    relief: 27.65,
    remote: "8b85aa5202e741ca885a4ca664b465b9f32651fd782a128a55afbf0fadaea68d",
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
