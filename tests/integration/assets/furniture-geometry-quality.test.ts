import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import cards from "@scenurgy/furniture-pack/gallery";
import type { GalleryGeometryQuality, GalleryModel } from "@scenurgy/asset-sdk";

const tiers = ["eco", "standard", "high", "ultra"] as const;
function inspect(id: string, geometryQuality: GalleryGeometryQuality, lod = "near", preset = 0) {
  const card = cards.find((b) => b.id === id);
  const sample = card?.presets[preset];
  if (!sample || !card.buildGeometry) throw Error("Missing furniture profile " + id);
  return card.buildGeometry({ ...sample.values, lod }, { geometryQuality });
}
function shape(m: GalleryModel) {
  const digest = createHash("sha256");
  for (const mesh of m.meshes) {
    if (!mesh.normals) throw Error("Missing normals");
    digest.update(mesh.positions).update(mesh.indices).update(mesh.normals);
  }
  return digest.digest("hex");
}
function physical(m: GalleryModel) {
  return {
    mechanisms: m.mechanisms,
    stage: m.stage,
    draws: m.meshes.map((g) => [
      g.material,
      g.stock,
      g.roughness,
      g.color,
      g.surfaces?.map((r) => [r.part, r.slot]),
    ]),
  };
}
function owner(m: GalleryModel, id: string) {
  for (const g of m.meshes) {
    const r =
      g.surfaces?.find((s) => s.part === id) ??
      (g.part === id ? { firstIndex: 0, indexCount: g.indices.length } : undefined);
    if (!r) continue;
    const points = new Map<number, number>();
    for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
      const index = g.indices[i];
      if (index === undefined) throw Error("Truncated owner interval");
      const y = g.positions[3 * index + 1] ?? NaN;
      const z = g.positions[3 * index + 2] ?? NaN;
      points.set(y, Math.max(points.get(y) ?? -Infinity, z));
    }
    return Array.from(points).sort(([a], [b]) => a - b);
  }
  throw Error("Missing owner " + id);
}

test("all 50 cards retain materials, analytic joins and live controls when resampling stock", async () => {
  expect(cards).toHaveLength(50);
  for (const c of cards) {
    const sample = c.presets[0];
    if (!sample) throw Error("Missing preset");
    const base = await c.build(sample.values);
    let previous = 0;
    for (const tier of tiers) {
      const m = await inspect(c.id, tier);
      expect(physical(m), c.id).toEqual(physical(base));
      if (tier === "standard") expect(shape(m), c.id).toBe(shape(base));
      const triangles = m.meshes.reduce((n, g) => n + g.indices.length / 3, 0);
      expect(triangles, c.id).toBeGreaterThan(previous);
      expect(triangles, c.id).toBeLessThanOrEqual(48000);
      previous = triangles;
    }
  }
}, 60000);

test.each(["spindle-chair", "sofa", "dresser", "serving-trolley"])(
  "%s: a second configuration never increases Mid or Far",
  async (id) => {
    for (const lod of ["mid", "far"]) {
      const hashes = new Set<string>();
      for (const tier of tiers) hashes.add(shape(await inspect(id, tier, lod, 1)));
      expect(hashes.size).toBe(1);
    }
  },
);

test("the front boxing seam is a local recess in the seat itself", async () => {
  const rows = owner(await inspect("armchair", "ultra"), "seat.cushion");
  const i = Math.floor(rows.length / 2);
  const centre = rows[i]?.[1] ?? NaN;
  expect(centre).toBeLessThan((rows[i - 2]?.[1] ?? NaN) - 0.001);
  expect(centre).toBeLessThan((rows[i + 2]?.[1] ?? NaN) - 0.001);
});

test("a broad rolled tabletop stays on the same end planes", async () => {
  const before = owner(await inspect("pedestal-table", "standard"), "top.slab");
  const after = owner(await inspect("pedestal-table", "ultra"), "top.slab");
  expect(after.length).toBeGreaterThan(before.length);
  expect(after[0]?.[0]).toBe(before[0]?.[0]);
  expect(after.at(-1)?.[0]).toBe(before.at(-1)?.[0]);
  expect(after.at(-1)?.[1]).toBeLessThan(before.at(-1)?.[1] ?? NaN);
});

test("an oversized chest steps down as a unit without losing any working drawer", async () => {
  const high = await inspect("dresser", "high", "near", 1);
  const limited = await inspect("dresser", "ultra", "near", 1);
  expect(limited.facts?.["Geometry (budget limit)"]).toBe("high");
  expect(shape(limited)).toBe(shape(high));
  expect(limited.mechanisms?.controls.length).toBeGreaterThan(1);
  expect(physical(limited)).toEqual(physical(high));
});
