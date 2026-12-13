import { it, expect } from "vitest";
import { type SiteSketch } from "@scenurgy/settlement-pack";
import {
  hillsideSitePack,
  seatedSitePack,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { survey } from "./forest-work";
import { surveyFoliage } from "./slope-evidence";
import { preserved, range } from "./slope-range";
import { fingerprint } from "./wet-rim";
import { census } from "../player/nature-census";
import { basinBrief } from "../player/p20-basin-input";
import { probeNature } from "../player/p20-nature-probe";

/** @param cellSize - Physical spacing. @param relief - Allowed height span.
 * @returns A fresh request without plant positions, pre-routed river or forced outline. */
function catchment(cellSize: number, relief: number): SiteSketch {
  return {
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
}
it.each([
  {
    seed: 356093,
    remote: undefined,
    archive: {
      near: "2e1eba0de81cd9a982d4241da797b2222b58cc6c84b7324d40afb8cd427f50cb",
      far: "715d0b8e6eb9e2f0d0e1956ea9927d4377394a28ffe281e477042b19cbb0e663",
    },
    brief: basinBrief(0.8, 4.25, 36.8),
  },
  {
    seed: 107913,
    remote: "c037e275f9a7161e33e5cbea5e9ac18573e1b115425d35c5974ff83878472ab8",
    archive: {
      near: "72ccdef372cad1d76bde781ec37ee4bbc60ae1a0cdee578bf0eaf1434e313028",
      far: "67ccca011148a1b07803423bb87dfd1daf2260bc812969091c0310e65850e9e7",
    },
    brief: catchment(3.29, 33.17),
  },
  {
    seed: 847577,
    remote: "8b85aa5202e741ca885a4ca664b465b9f32651fd782a128a55afbf0fadaea68d",
    archive: {
      near: "b2c66ddd52a975ffadf086809a1bdffcccf025a33abc6d716e0d4bf07ea910bc",
      far: "549f7e24f58741bc4c5277cda6bbdc209a268db138927b30a1ce60b6b5fdbe52",
    },
    brief: catchment(3.7, 27.65),
  },
])(
  "fits hillside growth on cold watershed $seed",
  async ({ seed, brief, remote, archive }) => {
    const prior = await survey(seed, brief, seatedSitePack),
      fresh = await survey(seed, brief, hillsideSitePack);
    const { kit, plan, near, far } = fresh,
      pitch = plan.cellSize;
    expect(plan).toEqual(prior.plan);
    expect(prior.kit.metadata.lock).not.toBe(kit.metadata.lock);
    await expect(restoreSite(prior.cold, undefined, kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    await expect(restoreSite(fresh.cold, undefined, prior.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    // Both versions are installed explicitly: a changed default must not turn
    // this into a comparison of two current worlds.
    expect(prior.kit.metadata.lock).toBe(
      "c8c72e262dfd56a52902e44acc4570b7071006fac3e860414aeb37d3de81ccbc",
    );
    expect(near.bytes).toBeGreaterThan(far.bytes);
    expect(fresh.charge).toBe(prior.charge);
    expect(fresh.contact).not.toBe(prior.contact);
    for (const detail of ["near", "far"] as const) {
      const a = prior[detail],
        b = fresh[detail];
      preserved(a.mesh, b.mesh);
      const cover = census(b.mesh, plan);
      expect(cover.stations).toEqual(census(a.mesh, plan).stations);
      const before = [...surveyFoliage([{ mesh: a.mesh, offset: [0, 0] }], pitch).values()];
      const after = [...surveyFoliage([{ mesh: b.mesh, offset: [0, 0] }], pitch).values()];
      const affected = before.filter((v) => v.low < -0.05);
      expect(fingerprint(a.mesh)).toBe(archive[detail]);
      expect([b.bytes, b.draws, b.triangles]).toEqual([a.bytes, a.draws, a.triangles]);
      const trees = [...cover.stations]
        .filter(([, form]) => ["oak", "birch", "fir", "spruce"].includes(form))
        .map(([index, form]) => ({
          y: plan.tiles[index]?.y ?? -1,
          needle: form === "fir" || form === "spruce",
        }))
        .sort((a, b) => a.y - b.y);
      expect(trees.length).toBe(after.length);
      const quartile = Math.floor(trees.length / 4);
      const valley = trees.slice(0, quartile),
        ridge = trees.slice(-quartile);
      const pines = (rows: typeof trees) => rows.filter((t) => t.needle).length;
      // These paired surveys span distinct climates. No absolute pine
      // quota is required: cold shoulders favour needles over broadleaf.
      expect(pines(ridge)).toBeGreaterThan(pines(valley));
      expect(after.every((tree) => tree.seen > 0 && tree.high > 0)).toBe(true);
      expect(Number(ridge[0]?.y) - Number(valley.at(-1)?.y)).toBeGreaterThan(2);
      expect(affected.length).toBeGreaterThan(15);
      expect(Math.min(...before.map((v) => v.low))).toBeLessThan(-2);
      expect(after.filter((v) => v.buried)).toHaveLength(0);
      expect(after.length).toBe(before.length);
    }
    if (remote) expect((await range(fresh, prior)).archived).toBe(remote);
    else {
      // Both paired Babylon captures are receipts of these exact packets,
      // rather than gallery renders with a separately placed population.
      expect(fingerprint(near.mesh)).toBe(
        "6ee38574a40b7257ce99f9f0858c61b32b75649c3d5f81125b028ffc9ffc2bd1",
      );
      expect(await probeNature(plan, near.mesh, [12, 11])).toBe(6);
    }
  },
  45000,
);
