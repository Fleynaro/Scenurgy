import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import type {
  AssetBounds,
  BuiltAsset,
  GeometryBatch,
  PreparedAsset,
  ProviderData,
  ProviderInput,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { interiorManifest, linkInteriorChair } from "@scenurgy/interior-pack";

/** @param value - Fixture durable ID. @returns Exact branded identity. */
const id = (value: string) => parseDurableId(value, "");

/** @returns Exact registry operation and bounded worker input fixture. */
async function fixture() {
  const pin = {
    namespace: interiorManifest.namespace,
    version: interiorManifest.version,
    digest: await canonicalHash(interiorManifest),
  };
  const setting = {
    schemaVersion: 1,
    namespace: "test",
    version: "1.0.0",
    dependencies: [pin],
    symbols: [{ id: "test:home", kind: "setting", label: "Furniture fixture" }],
  };
  const settingPin = {
    namespace: setting.namespace,
    version: setting.version,
    digest: await canonicalHash(setting),
  };
  const sources = new Map([
    [pin.digest, canonicalJson(interiorManifest)],
    [settingPin.digest, canonicalJson(setting)],
  ]);
  const catalog = await loadCatalog([pin, settingPin], {
    read: (requested) => {
      const manifest = sources.get(requested.digest);
      return Promise.resolve(
        manifest === undefined ? undefined : new TextEncoder().encode(manifest),
      );
    },
  });
  const scope = { setting: "test:home", continuity: id("fixture:story") };
  const registry = new AssetRegistry(catalog, [linkInteriorChair(pin)]);
  expect(registry.discover("chair", scope)).toMatchObject([{ availability: "Linked" }]);
  const operation = registry.open("chair", "interior:joineryChair", scope);
  const token = {
    world: id("fixture:world"),
    timeline: id("fixture:main"),
    revision: 0,
    writerEpoch: 1,
    session: id("fixture:session"),
    branch: parseLocalId("root", ""),
    job: parseLocalId("chair", ""),
  };
  const budget = { bytes: 2 * 1024 * 1024, triangles: 10000, work: 128 };
  const input: ProviderInput<ProviderData> = {
    params: {},
    scope: { min: [-2, 0, -2], max: [2, 2, 2] },
    frame: id("fixture:room"),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    catalog: catalog.lock,
    seed: parseWorldSeed(1729),
    feature: "hall/furniture/chair4",
    token,
    budget,
  };
  const control = { signal: new AbortController().signal };
  /** @param proposal - Assigned chair shape and scope. @returns Pinned stock recipe. */
  async function prepare(proposal: ProviderInput<ProviderData>): Promise<PreparedAsset> {
    const result = await operation.prepare(proposal, control);
    if (result.kind !== "Witness") throw new Error("Expected prepared chair, got " + result.kind);
    return result.value;
  }
  /** @param prepared - Previously checked recipe. @param level - Requested LOD. @returns Actual closed stock meshes. */
  async function build(prepared: PreparedAsset, level: number): Promise<BuiltAsset> {
    const result = await operation.build({ prepared, level, budget, token }, control);
    if (result.kind !== "Witness") throw new Error("Expected built chair, got " + result.kind);
    return result.value;
  }
  return { input, prepare, build, control, operation };
}

/** @param geometry - Packed emitted mesh. @returns AABB from actual vertex coordinates. */
function measured(geometry: GeometryBatch): AssetBounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const [index, value] of geometry.positions.entries()) {
    const axis = (index % 3) as 0 | 1 | 2;
    min[axis] = Math.min(min[axis], value);
    max[axis] = Math.max(max[axis], value);
  }
  return { min, max };
}

/** @param points - Emitted XYZ vertices. @param id - Vertex ordinal. @returns Actual mesh position. */
function vertex(points: Float32Array, id: number | undefined): Vec3 {
  if (id === undefined) throw new Error("Incomplete triangle in checked fixture");
  const i = id * 3;
  return [points[i] ?? NaN, points[i + 1] ?? NaN, points[i + 2] ?? NaN];
}

/**
 * Check each indexed outward triangle plane of this convex rounded piece.
 * This independent point classifier knows neither the stock dimensions nor
 * the declared part pose from which the provider built the mesh.
 * @param g - Emitted convex stock geometry.
 * @param point - Proposed point in the same asset frame.
 * @returns Whether the point lies within the visible solid up to numeric tolerance.
 */
function inside(g: GeometryBatch, point: Vec3): boolean {
  for (let i = 0; i < g.indices.length; i += 3) {
    const a = vertex(g.positions, g.indices[i]),
      b = vertex(g.positions, g.indices[i + 1]),
      c = vertex(g.positions, g.indices[i + 2]);
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    if (
      nx * (point[0] - a[0]) + ny * (point[1] - a[1]) + nz * (point[2] - a[2]) >
      1e-7 * Math.hypot(nx, ny, nz)
    )
      return false;
  }
  return true;
}

it.each([
  { style: "ladder", wood: "oak" },
  { style: "upholstered", wood: "walnut", width: 0.63, depth: 0.54, lean: 0.18 },
])(
  "materializes $style/$wood stock, preserves its contacts and checks emitted construction joins",
  async (params) => {
    const { input, prepare, build } = await fixture();
    const recipe = await prepare({ ...input, params });
    const fine = await build(recipe, 0),
      far = await build(recipe, 1);
    const nearCount = fine.geometry.reduce((sum, batch) => sum + batch.indices.length / 3, 0);
    expect(far.geometry.reduce((sum, batch) => sum + batch.indices.length / 3, 0)).toBeLessThan(
      nearCount / 3,
    );
    expect(far.geometry.map((batch) => batch.surfaces[0]?.slot)).toEqual(
      fine.geometry.map((batch) => batch.surfaces[0]?.slot),
    );
    const lookup = new Map(fine.geometry.map((mesh) => [mesh.id, mesh]));
    const root = recipe.construction.parts.find((part) => part.parent === undefined);
    if (root === undefined) throw new Error("Expected one chair root");
    for (const part of recipe.construction.parts) {
      const mesh = lookup.get(parseLocalId(part.id + ".mesh", ""));
      if (mesh === undefined) throw new Error("Part has no actual emitted geometry");
      const box = measured(mesh);
      // Every rounded member is centrally symmetric. Its emitted AABB
      // midpoint independently verifies the prepared parent-relative pose.
      for (const axis of [0, 1, 2] as const)
        expect((box.min[axis] + box.max[axis]) / 2).toBeCloseTo(
          part.pose.position[axis] + (part.parent === undefined ? 0 : root.pose.position[axis]),
          5,
        );
    }
    expect(recipe.construction.supports).toHaveLength(4);
    for (const port of recipe.construction.supports) {
      const mesh = lookup.get(parseLocalId(port.part + ".mesh", ""));
      if (mesh === undefined) throw new Error("Required floor port lost its part");
      expect(measured(mesh).min[1]).toBeCloseTo(0, 7);
    }
    expect(fine.geometry.some((mesh) => inside(mesh, [0, 0.1, 0]))).toBe(false);
    // Verify an interior witness at each actual declared mechanical join.
    // A contact claimed by the provider does not count unless two emitted
    // convex solids contain a common point near that interface.
    const fracture = recipe.construction.fracture;
    if (fracture.kind !== "local") throw new Error("Expected local chair fracture graph");
    for (const bond of fracture.bonds) {
      const a = lookup.get(parseLocalId(bond.pieces[0] + ".mesh", "")),
        b = lookup.get(parseLocalId(bond.pieces[1] + ".mesh", ""));
      if (a === undefined || b === undefined)
        throw new Error("Fracture reference missing emitted stock");
      const aBox = measured(a),
        bBox = measured(b);
      const x = (Math.max(aBox.min[0], bBox.min[0]) + Math.min(aBox.max[0], bBox.max[0])) / 2;
      const y = (Math.max(aBox.min[1], bBox.min[1]) + Math.min(aBox.max[1], bBox.max[1])) / 2;
      const z = (Math.max(aBox.min[2], bBox.min[2]) + Math.min(aBox.max[2], bBox.max[2])) / 2;
      expect(inside(a, [x, y, z]) && inside(b, [x, y, z]), bond.id).toBe(true);
    }
  },
);

it("keys shape variation to the stable feature and preserves exact parameters and work limits", async () => {
  const { input, prepare, build, operation, control } = await fixture();
  const first = await prepare(input);
  const repeated = await prepare({
    ...input,
    token: { ...input.token, writerEpoch: 2, session: id("fixture:retry"), revision: 3 },
  });
  expect(repeated.digest).toEqual(first.digest);
  const changed = await prepare({ ...input, seed: parseWorldSeed(1730) });
  expect(changed.digest).not.toEqual(first.digest);
  expect(changed.construction.attachments).toEqual(first.construction.attachments);
  expect(await build(first, 0)).toEqual(await build(repeated, 0));
  await expect(
    operation.prepare({ ...input, params: { width: 2 } }, control),
  ).rejects.toMatchObject({ path: "/chair/width" });
  await expect(
    operation.prepare({ ...input, budget: { ...input.budget, bytes: 64 } }, control),
  ).resolves.toEqual({ kind: "Unknown", reason: "BudgetExceeded" });
  await expect(
    operation.build(
      { prepared: first, level: 0, token: input.token, budget: { ...input.budget, triangles: 5 } },
      control,
    ),
  ).resolves.toEqual({ kind: "Unknown", reason: "BudgetExceeded" });
});
