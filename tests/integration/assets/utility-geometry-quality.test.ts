import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import cards from "@scenurgy/utilities-pack/gallery";
import { fixtures } from "@scenurgy/utilities-pack";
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
    if (!mesh.normals) throw Error("Missing utility normals");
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
    water: m.water,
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

it("all utility cards refine visible stock without adding owners, draws or control paths", async () => {
  expect(cards).toHaveLength(8);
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
      const edits = { lod, gloss: 0.74, wear: 0.14 };
      const a = await inspect(c.id, "eco", edits, 1);
      const b = await inspect(c.id, "ultra", edits, 1);
      expect(digest(b), c.id).toBe(digest(a));
      const fixture = fixtures.find((item) => item.id === c.id);
      if (!fixture) throw Error("Unlinked utility fixture");
      const level = lod === "mid" ? 1 : 2;
      const survey = fixture.native.buildNative({}, level);
      const triangles = survey.geometry.reduce((t, g) => t + g.indices.length / 3, 0);
      expect(triangles).toBe(survey.construction.lods[level]?.maxTriangles);
      expect(contracts(b), c.id).toEqual(contracts(a));
    }
  }
}, 30000);

it("spins a real cast shoulder but retains the landing and the stamped bolt's flat socket", async () => {
  const base = await inspect("hydrant", "standard");
  const close = await inspect("hydrant", "ultra");
  const profile = (m: GalleryModel) => {
    const rings = new Map<number, number>();
    for (const [x, y, z] of retainedMember(m, "bonnet.crown.dome"))
      rings.set(y, Math.max(rings.get(y) ?? 0, Math.hypot(x, z)));
    return [...rings].sort(([a], [b]) => a - b);
  };
  const reference = profile(base),
    refined = profile(close);
  expect(reference).toHaveLength(2);
  expect(refined.length).toBeGreaterThan(8);
  for (const i of [0, -1]) {
    expect(refined.at(i)?.[0]).toEqual(reference.at(i)?.[0]);
    expect(refined.at(i)?.[1]).toBeCloseTo(reference.at(i)?.[1] ?? NaN, 6);
  }
  const mid = refined[Math.floor(refined.length / 2)];
  expect(mid?.[1]).toBeGreaterThan(
    ((reference[0]?.[1] ?? 0) + (reference[1]?.[1] ?? 0)) / 2 + 0.01,
  );
  const bolt = retainedMember(close, "bonnet.nut.stud");
  const top = Math.max(...bolt.map(([, y]) => y));
  const middle = Math.max(...bolt.filter(([x, , z]) => Math.hypot(x, z) < 1e-5).map(([, y]) => y));
  expect(middle).toBeLessThan(top - 0.001);
  expect(
    bolt.filter(([x, y, z]) => Math.abs(y - middle) < 1e-6 && Math.hypot(x, z) > 0.001).length,
  ).toBeGreaterThanOrEqual(6);
});

it("retains a real open duct between both fitted annular ends", async () => {
  const p = {
    radius: 0.2,
    wall: 0.06,
    rise: 0.2,
    frontLip: 1.42,
    rearLip: 1.42,
    front: "bell",
    rear: "flange",
  };
  const y = 0.2 * 1.47 + 0.2;
  for (const tier of tiers) {
    const m = await inspect("pipe-section", tier, p);
    for (const id of ["span.duct.tube", "front.bell.socket", "rear.flange.face"]) {
      const near = Math.min(...retainedMember(m, id).map(([x, b]) => Math.hypot(x, b - y)));
      expect(near, id).toBeCloseTo(id.startsWith("span.") ? 0.188 : 0.2, 5);
    }
  }
});

it("discloses a whole-tier fallback for a maximum nine-fan grille", async () => {
  const p = { rows: 3, columns: 3, fins: 26, rings: 8, blades: 10, struts: 12 };
  const close = await inspect("condenser", "ultra", p);
  const fallback = close.facts?.["Geometry (budget limit)"];
  if (fallback !== "standard" && fallback !== "high") throw Error("Missing budget note");
  expect(digest(close)).toBe(digest(await inspect("condenser", fallback, p)));
  expect(retainedMember(close, "fan.2.2.guard.7").length).toBeGreaterThan(0);
});
