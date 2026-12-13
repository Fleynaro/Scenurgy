import { surveyPigment } from "./survey-pigment";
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
      near: "bde7bed39f126cbd2074ba09003cb21b7e32a094b1a04f92d50137f7e838cbe8:9a6bcb669003a6e757f4a08c137a41984a3f1018055bb2dcd3065021cc34cd34",
      far: "731835c308aacda0e90b12df4713c859fcf750d11944a002ad89310a8a711702:fed1fe6e97680255743fbb2df9da8e9fbbfe8c966598196231733383e4f890cc",
    },
    brief: basinBrief(0.8, 4.25, 36.8),
  },
  {
    seed: 107913,
    remote:
      "dcc8d0e064d8813a7efbfed0e0b17684f7bbd30ba24de7c188407fc7ae5caa64:e75d65fe0d39bb9cb050cb79d16770afcea27d98d679d0be0727afff2a3e8c3c",
    archive: {
      near: "3c64b008b19d3b385a91d9a0f7e75680c29e4b21911be3d78d08054ae4da73f7:5227a04915054dfaa052908698a8846545c780602f77253056b67ec4bfb96ae7",
      far: "8ec30f6811bb696ffd1279c1654b95dac5d0eb932eaf774bbe40f447bbc68d6b:66a7d0073fcfc3af9a242c1f157b63072a34c20a3a6a933fab17a2e1e3de3776",
    },
    brief: catchment(3.29, 33.17),
  },
  {
    seed: 847577,
    remote:
      "515518fce3d2112539736113ff959764afa5e1b9a86f2479e03c3b1d6b8309f9:f5dc8b23ee5355343bac9da5b4d4f04af77edfea09e64c50e6d59ef91100ca89",
    archive: {
      near: "0dfb2e6019885c8e4a6d1b36c5264458eba0f23e72b18994345fdf975c7cbcd3:e0dab38f2dd75288753fad60d16c53fd84480b34a6da2d2e703b775b3c7f82f4",
      far: "9f6f3a3964496d278ac6c09baaa1ae694bb5d0d21f8b5bed15811423958f2fb6:c31dddf0618d615342aeb5662bf51c2f47059a7d4066b9b1d72c69b5f85418cc",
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
      expect(surveyPigment(a.mesh)).toBe(archive[detail]);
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
      // The paired Babylon captures predate the pigment correction. The
      // first hash preserves the exact underlying geometry and addresses.
      expect(surveyPigment(near.mesh)).toBe(
        "42e7fa1da9fb88477d8b5f3b7bd944fe77c42b39f4e8546ec73123903d3a442f:e1eedfc041a1a4ddd776c37a15d4e5af944435d81673df7aeba5c947b3e2cb32",
      );
      expect(await probeNature(plan, near.mesh, [12, 11])).toBe(6);
    }
  },
  45000,
);
