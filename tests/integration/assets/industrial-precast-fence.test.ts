import { expect, it } from "vitest";
import { fixtures, streetscape } from "@scenurgy/streetscape-pack";
import gallery from "@scenurgy/streetscape-pack/gallery";
import { exteriorProviders } from "@scenurgy/generation-pack/providers";
import type { GalleryMesh, GalleryValues } from "@scenurgy/asset-sdk";
import legacyFence from "../../../asset-packs/streetscape/fence";

const fence = gallery.find(({ id }) => id === "fence");
const native = fixtures.find(({ id }) => id === "fence");
const supplier = exteriorProviders.find(({ id }) => id === "streetscape.fence");
if (!fence || !native || !supplier) throw Error("Missing fence catalog");
const named = (name: string) => {
  const recipe = fence.presets.find((p) => p.name === name);
  if (!recipe) throw Error("Missing fixture " + name);
  return recipe.values;
};
const part = (m: readonly GalleryMesh[], matches: (v: string) => boolean) =>
  m.flatMap(({ surfaces }) => (surfaces ?? []).filter(({ part }) => matches(part)));
const draw = async (r: GalleryValues, lod: 0 | 1 | 2) => {
  const { lod: _, ...params } = r;
  const result = await supplier.build({ classId: "fence", id: "factory.concrete",
    seed: 71, lod, maxWidth: 18, maxDepth: 13, params });
  if (!result.asset) throw Error(result.issue.message);
  return result.asset;
};

it("installs a grounded precast perimeter with real cast facets and stable physical support", async () => {
  const values = named("Industrial precast perimeter");
  const { lod: _, ...p } = values;
  const construction = native.mechanical.survey(native.mechanical.parse(p)).construction;
  expect(construction.supports.map(({ id, pose }) => [id, pose.position[1]])).toEqual(
    [0, 1, 2, 3].map((i) => ["contact.pier." + String(i), 0]));
  expect(construction.colliders.filter(({ part }) => part.includes(".panel.body"))).toHaveLength(3);
  expect(construction.colliders.some(({ part }) => part.includes(".relief."))).toBe(false);
  const meshes = await Promise.all(([0, 1, 2] as const).map((lod) => draw(values, lod)));
  const counts = meshes.map((asset) => asset.meshes.reduce((n, m) => n + m.indices.length / 3, 0));
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  expect(Math.max(...counts)).toBeLessThan(5000);
  for (const asset of meshes) {
    expect(asset.providerId).toBe("streetscape.fence");
    expect(asset.params.panelPattern).toBe("precast-rhombus");
    expect(asset.min.y).toBeCloseTo(0, 5);
    expect(asset.max.y).toBeCloseTo(2.27, 5);
    expect(asset.max.z - asset.min.z).toBeLessThan(0.5);
    expect(part(asset.meshes, (p) => p.endsWith(".panel.body"))).toHaveLength(3);
    expect(part(asset.meshes, (p) => p.endsWith(".post.shaft"))).toHaveLength(4);
  }
  expect(part(meshes[0]!.meshes, (p) => p.includes(".outside.") && !p.endsWith(".crest"))).toHaveLength(84);
  expect(part(meshes[1]!.meshes, (p) => p.includes(".outside.") && !p.endsWith(".crest"))).toHaveLength(84);
  expect(part(meshes[1]!.meshes, (p) => p.endsWith(".crest"))).toHaveLength(0);
  expect(part(meshes[2]!.meshes, (p) => p.includes(".relief."))).toHaveLength(0);
  const flat = named("Renewed service boundary");
  const reduced = await draw({ ...flat, gate: false, rise: 0.16 }, 2);
  expect(reduced.max.y).toBeGreaterThan(2.5);
  expect(reduced.min.y).toBeCloseTo(0, 5);
});

it("leaves full vehicle and separately hinged staff clearance at every detail level", async () => {
  const base = named("Factory vehicle gateway");
  const { lod: _, ...p } = base;
  const s = native.mechanical.survey(native.mechanical.parse(p));
  expect(s.joints.map(({ id, motions }) => [id, motions[0]?.root])).toEqual(
    [["swing", "assembly.gateway.left"], ["swing", "assembly.gateway.right"]]);
  expect(s.construction.supports).toHaveLength(2);
  expect(s.construction.colliders.some(({ part }) => part.includes(".panel.body"))).toBe(false);
  for (const lod of [0, 1, 2] as const) {
    const truck = await draw(base, lod);
    const staff = await draw({ ...base, gatewayMode: "pedestrian", gatewayWidth: 2.16 }, lod);
    const clear = (geom: readonly GalleryMesh[], width: number) => {
      // Check actual indexed vertices, not claimed portal metadata. Wide
      // shoes and hinges remain outside the centre approach in the open pose.
      for (const mesh of geom) for (const i of mesh.indices)
        expect(Math.abs(mesh.positions[3 * i]!) > width / 2 - 0.04).toBe(true);
    };
    clear(truck.meshes, 7.6);
    clear(staff.meshes, 2.16);
    expect(part(staff.meshes, (q) => q.startsWith("gateway.right") && !q.startsWith("gateway.post"))).toHaveLength(0);
  }
});

it("keeps the previous street manifest and the default residential fence's native mesh", async () => {
  const old = streetscape.retained.find(({ manifest }) => manifest.version === "1.7.0");
  expect(old?.manifest.symbols.some(({ id }) => id === "streetscape:finish.concrete")).toBe(false);
  expect(streetscape.current.manifest.symbols.some(({ id }) => id === "streetscape:finish.concrete")).toBe(true);
  const a = legacyFence.native.buildNative({ bays: 3, pitch: 2.2, seed: 71 }, 2);
  const b = native.native.buildNative({ bays: 3, pitch: 2.2, seed: 71 }, 2);
  expect(b.geometry).toEqual(a.geometry);
  const world = await draw({ bays: 3, pitch: 2.2, seed: 71, lod: "far" }, 2);
  expect(world.params.panelPattern).toBeUndefined();
});
