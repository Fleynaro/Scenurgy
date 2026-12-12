import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Ray } from "@babylonjs/core/Culling/ray";
import { decodeTreeTile } from "../../../apps/client/terrain/rendering/tree-lease";
import { terrainFrame } from "@scenurgy/nature-pack/elevation/terrain-design";
import { it, expect } from "vitest";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Material } from "@babylonjs/core/Materials/material";
import { treeSpecies } from "@scenurgy/nature-pack/landscape";
import {
  buildTree,
  prepareWoodland,
  treeAtlas,
  treeCovered,
  woodlandLevels,
  woodlandVersion,
} from "@scenurgy/nature-pack/trees";
import { landscapeFixture } from "./landscape-fixture";
import { range, settle } from "./flight-fixture";
import {
  fullCanopyTriangles,
  compactCanopyTriangles,
} from "../../../apps/client/terrain/rendering/canopy-plan";
import { decodeCanopy, runCanopyWork } from "../../../apps/client/terrain/generation/stock-work";
import { woodlandBudget } from "../../../apps/client/terrain/generation/woodland-work";
import type { CanopyQuality } from "../../../apps/client/terrain/rendering/flight-grove";
import type { GroundViewpoint } from "@scenurgy/player-sdk";

it("reserves a single shared battery per admitted family, validates independent ranges, transfers and masks", async () => {
  const env = await landscapeFixture(76205);
  try {
    for (const species of treeSpecies) {
      const recipe = await prepareWoodland(species, env.source.catalog);
      for (const finest of [0, 1, 2] as const) {
        const { input: legacy } = await env.job(species, finest);
        const input = {
          ...legacy,
          profile: woodlandVersion,
          recipe: env.land.woodlandRecipe,
          stock: recipe.digest,
        } as const;
        const packet = await runCanopyWork(input, env.telemetry, env.signal);
        const measured = packet.transfer.reduce((s, b) => s + b.byteLength, 0);
        const value = structuredClone(packet.output, { transfer: packet.transfer });
        expect(packet.transfer.every((b) => b.byteLength === 0)).toBe(true);
        const result = decodeCanopy(value, input, recipe);
        if (!("atlas" in result)) throw Error("Missing atlas");
        expect(result.bytes).toBe(measured);
        expect(result.bytes).toBeLessThanOrEqual(woodlandBudget(finest));
        expect(result.batches).toHaveLength(3 - finest);
        for (const { g, level } of result.batches) {
          const direct = buildTree(recipe, woodlandLevels[level]);
          expect(g.surfaces).toEqual(direct.g.surfaces);
        }
        expect(treeCovered(result.atlas, 0.2, 0.2)).toBe(true);
        expect(treeCovered(result.atlas, 0.51, 0.51)).toBe(false);
        expect(() => decodeCanopy(value, legacy, recipe)).toThrow();
        expect(() =>
          decodeCanopy({ ...value, atlas: new Uint8Array(256 * 256 * 4) }, input, recipe),
        ).toThrow();
        const bad = value.batches[0]?.[3];
        if (!bad) throw Error("Missing indices");
        bad[0] = 65535;
        expect(() => decodeCanopy(value, input, recipe)).toThrow();
      }
    }
  } finally {
    await env.close();
  }
}, 20000);

const visit = (quality: CanopyQuality, saved?: GroundViewpoint, branching = true, cover = false) =>
  range(quality, saved, undefined, cover, undefined, undefined, undefined, branching);
it("installs a real 25-tile forest, retains its independently pinned visual edition and changes quality on recovery", async () => {
  const first = await visit("full");
  let saved: GroundViewpoint | undefined;
  try {
    expect(await settle(first.flight)).toBe("streaming");
    const draws = first.active();
    expect(first.dataset["treeProfile"]).toBe("branching");
    expect(draws.length).toBeGreaterThan(0);
    expect(draws.length).toBeLessThanOrEqual(9);
    const triangles = draws.reduce(
      (n, m) => n + (m.thinInstanceCount * m.getTotalIndices()) / 3,
      0,
    );
    expect(triangles).toBeLessThanOrEqual(fullCanopyTriangles);
    expect(triangles).toBe(Number(first.dataset["canopyTriangles"]));
    for (const mesh of draws) {
      const m = mesh.material;
      if (!(m instanceof PBRMaterial)) throw Error("Missing tree material");
      expect(m.transparencyMode).toBe(Material.MATERIAL_ALPHATEST);
      expect(m.albedoTexture?.getSize().width).toBe(256);
      expect(mesh.isVerticesDataPresent("uv")).toBe(true);
    }
    await checkRays(first);
    expect(first.dataset["flightRecipe"]).toBe(first.landscape.woodlandRecipe);
  } finally {
    saved = await first.close();
  }
  if (!saved) throw Error("No woodland witness");
  const cold = await visit("compact", saved, false);
  try {
    expect(await settle(cold.flight)).toBe("streaming");
    expect(cold.dataset["treeProfile"]).toBe("branching");
    expect(cold.active().length).toBeLessThanOrEqual(3);
    expect(Number(cold.dataset["canopyTriangles"])).toBeLessThanOrEqual(compactCanopyTriangles);
    expect(cold.dataset["flightRecipe"]).toBe(saved.witness);
  } finally {
    await cold.close();
  }
}, 40000);

it("never upgrades a v3 saved witness when the fresh presentation flag is on", async () => {
  const old = await visit("compact", undefined, false);
  expect(await settle(old.flight)).toBe("streaming");
  const saved = await old.close();
  if (!saved) throw Error("Missing saved witness");
  const restored = await visit("full", saved, true);
  try {
    expect(await settle(restored.flight)).toBe("streaming");
    expect(restored.dataset["flightRecipe"]).toBe(restored.landscape.canopyRecipe);
    expect(restored.dataset["treeProfile"]).toBeUndefined();
    expect(restored.active().every((m) => !m.isVerticesDataPresent("uv"))).toBe(true);
  } finally {
    await restored.close();
  }
}, 40000);

it("pays for all roots before spending spare triangles on close branches and keeps the cover pin", async () => {
  const env = await landscapeFixture(90711);
  try {
    const saved = {
      frame: terrainFrame,
      centre: [977, 30, -288],
      yaw: 0,
      pitch: -0.34,
      witness: env.land.woodlandCoverRecipe,
    } as const;
    const first = await range("full", saved, undefined, false, undefined, undefined, env.journal);
    try {
      expect(await settle(first.flight)).toBe("streaming");
      expect(first.dataset["flightRecipe"]).toBe(saved.witness);
      expect(first.understorey().length).toBeGreaterThan(0);
      const active = first.active();
      expect(active.length).toBeLessThanOrEqual(9);
      // The selected real cell exceeds 52,544 triangles by 1,504 if all
      // roots receive the highest ring, but one downgrade is sufficient.
      const cell = { x: 15, z: -5 };
      const ref = await env.tile(cell);
      const expected = env.land.forest(cell)?.expected(cell);
      if (!expected) throw Error("Missing distribution pin");
      const count = decodeTreeTile(ref.forest, expected).candidates.length;
      expect(count).toBe(28);
      let close = 0,
        total = 0,
        triangles = 0;
      for (const mesh of active) {
        const full = mesh.name.split(":")[2] === "0";
        for (const matrix of mesh.thinInstanceGetWorldMatrices()) {
          const p = matrix.getTranslation().add(mesh.position);
          if (p.x < 0 || p.x >= 64 || p.z < -64 || p.z >= 0) continue;
          total++;
          triangles += mesh.getTotalIndices() / 3;
          if (full) close++;
          if (p.x === 17 && p.z === -32) expect(full).toBe(true);
        }
      }
      expect(total).toBe(count);
      expect(close).toBeGreaterThanOrEqual(26);
      expect(close).toBeLessThan(total);
      expect(triangles).toBeLessThanOrEqual(52544);
      expect(Number(first.dataset["canopyTriangles"])).toBeLessThanOrEqual(fullCanopyTriangles);
    } finally {
      await first.close();
    }
  } finally {
    await env.close();
  }
}, 40000);

/** @param view - Installed full-quality window. Short finite native rays
 * isolate one triangle on either of two actual thin instances. Probe only
 * uniform four-texel patches, so this check does not reproduce the runtime
 * bilinear filtering implementation. A transparent hit must not leak even
 * the name of the leaf group, let alone an object behind the leaf.
 */
async function checkRays(view: Awaited<ReturnType<typeof visit>>) {
  const mesh = view.active().find((m) => m.name.startsWith("flight-tree:oak:0:"));
  if (!mesh) throw Error("Missing review stock");
  const stock = await prepareWoodland("oak", "8".repeat(64));
  const { g } = buildTree(stock, woodlandLevels[0]);
  const { pixels } = treeAtlas(stock.shape, 256);
  const seen = new Set<string>();
  for (const [index, matrix] of mesh.thinInstanceGetWorldMatrices().slice(0, 2).entries()) {
    const recovered = new Set<string>();
    for (const slot of g.surfaces) {
      const foliage = slot.slot.endsWith("-fan");
      if (!foliage && slot.slot !== "stem") continue;
      const point = (j: number) =>
        Vector3.TransformCoordinates(
          Vector3.FromArray(g.positions, 3 * Number(g.indices[slot.firstIndex + j])),
          matrix,
        ).add(mesh.position);
      const a = point(0),
        b = point(1),
        c = point(2);
      const normal = Vector3.Cross(b.subtract(a), c.subtract(a)).normalize();
      for (const [wb, wc] of [
        [0.25, 0.35],
        [0.015, 0.015],
        [0.18, 0.44],
        [0.46, 0.46],
      ] as const) {
        const target = a
          .scale(1 - wb - wc)
          .add(b.scale(wb))
          .add(c.scale(wc));
        const ray = new Ray(target.add(normal.scale(0.002)), normal.negate(), 0.004);
        const hit = view.scene.pickWithRay(ray, (m) => m === mesh);
        if (!hit?.hit || hit.thinInstanceIndex !== index || hit.faceId !== slot.firstIndex / 3)
          continue;
        const uv = hit.getTextureCoordinates();
        if (!uv) throw Error("Missing picked UVs");
        const x = Math.floor(uv.x * 256 - 0.5),
          y = Math.floor(uv.y * 256 - 0.5);
        const alpha = [0, 1, 256, 257].map((d) => pixels[(x + y * 256 + d) * 4 + 3]);
        if (!alpha.every((a) => a === alpha[0])) continue;
        const value = view.host.inspection.resolve(hit)?.value;
        if (alpha[0] === 0) {
          expect(value).toBeUndefined();
          recovered.add("gap");
        } else {
          const fields = Object.fromEntries(value?.fields.map((f) => [f.label, f.value]) ?? []);
          expect(fields["Part"]).toBe(slot.slot);
          expect(fields["Material"]).toBe(foliage ? "leaves" : "bark");
          seen.add(String(fields["Feature"]));
          recovered.add(foliage ? "spray" : "stem");
        }
      }
      if (recovered.size === 3) break;
    }
    expect(recovered).toEqual(new Set(["gap", "spray", "stem"]));
  }
  expect(seen.size).toBe(2);
}
