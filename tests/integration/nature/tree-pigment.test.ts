import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { canopyGeometry, treeSpecies } from "@scenurgy/nature-pack/landscape";
import { growth, buildTree, treeLevels, prepareTree } from "@scenurgy/nature-pack/trees";
import type { GeometryBatch } from "@scenurgy/asset-sdk";

it("retains every canopy shell and tree UV, normal and binding as its pigment stops carrying light", async () => {
  // Pre-correction 45a8616. Include the actual UVs, skin slot partition and
  // construction digest; exclude only the optical vertex pigment stream.
  const h = createHash("sha256");
  const append = (g: GeometryBatch) => {
    h.update(g.positions).update(g.normals).update(g.indices).update(canonicalJson(g.surfaces));
    if (g.mapping.kind === "uv0") h.update(g.mapping.uv);
  };
  for (const species of treeSpecies)
    for (const level of [0, 1, 2] as const) {
      const g = canopyGeometry(species, level);
      append(g);
      const rgb = g.colors;
      if (!rgb) throw Error("Missing canopy pigment");
      // Every independent closed shell starts with the two terminal
      // corners. Even the frond underside is not a permanent shadow.
      for (const part of g.surfaces) {
        const start = Number(g.indices[part.firstIndex]);
        if (!rgb.subarray(4 * start, 4 * start + 4).every((v, k) => v === rgb[4 * (start + 1) + k]))
          throw Error("End-dependent pigment: " + part.slot);
      }
    }
  for (const hollow of [0, 0.88]) {
    const recipe = await prepareTree(growth({ hollow, seed: 555 }), "9".repeat(64));
    h.update(recipe.digest);
    for (const l of treeLevels) {
      const { g } = buildTree(recipe, l);
      append(g);
      const pigment = g.colors;
      if (!pigment || g.mapping.kind !== "uv0") throw Error("Missing branch pigments");
      const uv = g.mapping.uv;
      let count = 0;
      for (let i = 0; i < pigment.length / 4; ) {
        if (Number(uv[2 * i]) < 0.5 && Number(uv[2 * i + 1]) < 0.5) {
          i++;
          continue;
        }
        // Each independent leaf card may be variegated differently, but
        // its vertex tint cannot depend on the direction of the petiole.
        const card = pigment.subarray(4 * i, 4 * i + 16);
        if (card.length !== 16 || !card.every((v, k) => v === card[k % 4]))
          throw Error("Card gradient");
        count++;
        i += 4;
      }
      expect(count).toBeGreaterThan(0);
    }
  }
  expect(h.digest("hex")).toBe("eefb4e421c075336393e100779b456e5d2d1cecd128ae38380f6e60ea916f192");
});
