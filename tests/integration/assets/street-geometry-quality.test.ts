import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import cards from "@scenurgy/streetscape-pack/gallery";
import { fixtures } from "@scenurgy/streetscape-pack";
import type { GalleryGeometryQuality, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { retainedMember } from "./retained-pose-survey";

const tiers = ["eco", "standard", "high", "ultra"] as const;
function inspect(
  id: string,
  geometryQuality: GalleryGeometryQuality,
  edits: GalleryValues = {},
  index = 0,
) {
  const card = cards.find((item) => item.id === id);
  const preset = card?.presets[index];
  if (!card?.geometryQuality || !preset || !card.buildGeometry)
    throw Error("Missing inspection geometry " + id);
  return card.buildGeometry({ ...preset.values, ...edits }, { geometryQuality });
}

function digest(model: GalleryModel) {
  const hash = createHash("sha256");
  for (const mesh of model.meshes) {
    if (!mesh.normals) throw Error("Missing streetscape normals");
    hash.update(mesh.indices).update(mesh.positions).update(mesh.normals);
  }
  return hash.digest("hex");
}

function contracts(m: GalleryModel) {
  return {
    facts: m.facts,
    stage: m.stage,
    mechanisms: m.mechanisms,
    emission: m.emissionControls,
    light: m.lightControls,
    stock: m.meshes.map((g) => [
      g.part,
      g.stock,
      g.color,
      g.roughness,
      g.material,
      g.surfaces?.map((r) => [r.part, r.slot]),
    ]),
  };
}

it("all streetscape cards refine visible stock without adding owners, draws or control paths", async () => {
  expect(cards.map((card) => card.id)).toEqual(fixtures.map((fixture) => fixture.id));
  expect(cards.map((card) => card.id)).toEqual(
    expect.arrayContaining(["filling-station", "tower-crane", "park-table", "advertising-board"]),
  );
  for (const c of cards) {
    const preset = c.presets[0];
    if (!preset) throw Error("Missing baseline");
    const base = await c.build(preset.values);
    let previous = 0;
    for (const tier of tiers) {
      const m = await inspect(c.id, tier);
      expect(contracts(m), c.id).toEqual(contracts(base));
      if (tier === "standard") expect(digest(m), c.id).toBe(digest(base));
      const triangles = m.meshes.reduce((t, g) => t + g.indices.length / 3, 0);
      expect(triangles, c.id).toBeGreaterThan(previous);
      expect(triangles, c.id).toBeLessThanOrEqual(50000);
      previous = triangles;
    }
    // The control must not enlarge distant World surveys, even with a
    // different finish and an alternative set of installed fittings.
    for (const lod of ["mid", "far"]) {
      const edits = { lod, polish: 0.74, wear: 0.14 };
      const a = await inspect(c.id, "eco", edits, 1);
      const b = await inspect(c.id, "ultra", edits, 1);
      expect(digest(b), c.id).toBe(digest(a));
      const fixture = fixtures.find((item) => item.id === c.id);
      if (!fixture) throw Error("Unlinked streetscape fixture");
      const level = lod === "mid" ? 1 : 2;
      const survey = fixture.native.buildNative({}, level);
      const triangles = survey.geometry.reduce((t, g) => t + g.indices.length / 3, 0);
      expect(triangles).toBe(survey.construction.lods[level]?.maxTriangles);
      expect(contracts(b), c.id).toEqual(contracts(a));
    }
  }
}, 30000);

it("actually forms the canopy shoulder and does not move its two mating faces", async () => {
  const canopy = (m: GalleryModel) => {
    const radii = new Map<number, number>();
    for (const [x, y] of retainedMember(m, "apex.hood.canopy")) {
      radii.set(y, Math.max(radii.get(y) ?? 0, Math.abs(x)));
    }
    return [...radii].sort(([a], [b]) => a - b);
  };
  // One square-section head on a timber post. The reveal should be a
  // real step in the silhouette even at a fixed finish, not a paint stripe.
  const base = canopy(await inspect("street-light", "standard", {}, 1));
  const close = canopy(await inspect("street-light", "ultra", {}, 1));
  expect(base).toHaveLength(2);
  expect(close.length).toBeGreaterThan(8);
  expect(close.at(0)).toEqual(base.at(0));
  expect(close.at(-1)).toEqual(base.at(-1));
  expect(close[1]?.[1]).toBe(close[0]?.[1]);
  const x = close[5]?.[1] ?? NaN;
  expect(x).toBeGreaterThan(0.77 * (base[0]?.[1] ?? NaN));
});

it("keeps a whole dense planting under the face cap, without dropping the last bloom", async () => {
  const edits = { clumps: 36, blades: 8, petals: 8, flowering: 1, round: true, ribs: 60, bands: 4 };
  const detailed = await inspect("planter", "ultra", edits);
  const standard = await inspect("planter", "standard", edits);
  expect(detailed.facts?.["Geometry (budget limit)"]).toBe("high");
  expect(detailed.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0)).toBeLessThanOrEqual(
    50000,
  );
  expect(contracts(detailed).stock).toEqual(contracts(standard).stock);
  expect(digest(detailed)).toBe(digest(await inspect("planter", "high", edits)));
});
