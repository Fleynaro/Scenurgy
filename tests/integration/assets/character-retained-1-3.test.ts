import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { canonicalHash } from "@scenurgy/contracts";
import { charactersManifest, charactersManifest1_3 } from "@scenurgy/characters-deprecated-pack";
import { characterFixture } from "./character-fixture";
import { geometryDigest } from "./starship-probes";

// These hashes were recorded through a normal worker install before
// the Studio fitting pass. The retired pin must not silently rebuild
// with the new source body or a newly fitted bind pose.
const recipes = [
  {
    product: "human",
    parameters: { height: 1.71, femininity: 0.8, fat: 0.64, muscle: 0.27, top: "jacket" },
    geometry: [
      "b65c6155e39d8085a86d12bd89dfbbd0947e2a93be964a90d0da567fcaa5394d",
      "b06294a22351be35ae27251c209680fddb4ed526d1e8b0dc8d6ddaab689cd1a5",
      "15c240c0eb06173e41e329bcd01d1075353059b7a481b078dfee66de55f885c5",
    ],
    rig: "32367771ddbf97042291cd4e2aae4894815b63e1e994b4cd878325f34f4a042e",
  },
  {
    product: "species",
    parameters: { saurian: 0.47, lynx: 0.31, reef: 0.22, jawWidth: 0.87, top: "suit" },
    geometry: [
      "132906cc78d9cfc35008263a6257090f014d80e475c23687ac47e39cb9ce92aa",
      "505fb30956ed1b69c17444c7b0468c6c788f92a8f8c0a5f0beb07de0bd37779d",
      "adefea0b38b99d0cb9c27a9bd31b8c337992287ff1d9fd8ab1d141c7b538d0da",
    ],
    rig: "e7ba4438579d4f03d4110fbf399f88026d9e6a0196c3f45dced5d6e013e8b5f3",
  },
] as const;

it.each(recipes)(
  "retains the signed 1.3 $product stock and rig",
  async (row) => {
    expect(charactersManifest1_3.version).toBe("1.3.0");
    expect(await canonicalHash(charactersManifest1_3)).toBe(
      "bd446dd9484fe09da26c53e2b2c534e6f3ae34e8d9465a0d0f71a9134c4ba2bc",
    );
    const old = await characterFixture(charactersManifest1_3, row.product);
    const recipe = await old.prepare(row.parameters);
    for (const [level, expected] of row.geometry.entries()) {
      const built = await old.build(recipe, level);
      expect(geometryDigest(built)).toBe(expected);
      expect(createHash("sha256").update(JSON.stringify(built.rig)).digest("hex")).toBe(row.rig);
    }
    const current = await characterFixture(charactersManifest, row.product);
    await expect(current.build(recipe, 0)).rejects.toThrow();
  },
  18000,
);
