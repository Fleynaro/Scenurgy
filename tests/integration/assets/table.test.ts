import { expect, it } from "vitest";
import type { BuiltAsset, GeometryBatch, PreparedAsset } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { measureStaticPlacement } from "@scenurgy/asset-sdk";
import { interiorManifest, interiorManifest1_0 } from "@scenurgy/interior-pack";
import { loadWorkerCatalog } from "../../../apps/client/assets/committed/worker-catalog";
import { loadWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";

/** @param value - Fixture durable ID. @returns Branded identity. */
const id = (value: string) => parseDurableId(value, "");

/**
 * @param interior - Exact first-party manifest version.
 * @returns Verified and linked operation context with a room-scale worker budget.
 */
async function fixture(
  interior: typeof interiorManifest | typeof interiorManifest1_0 = interiorManifest,
) {
  const pin = {
    namespace: interior.namespace,
    version: interior.version,
    digest: await canonicalHash(interior),
  };
  const setting = {
    schemaVersion: 1,
    namespace: "fixture",
    version: "1.0.0",
    dependencies: [pin],
    symbols: [{ id: "fixture:hall", label: "Joinery hall", kind: "setting" }],
  };
  const settingPin = {
    namespace: setting.namespace,
    version: setting.version,
    digest: await canonicalHash(setting),
  };
  const manifests = [
    { pin, text: canonicalJson(interior) },
    { pin: settingPin, text: canonicalJson(setting) },
  ];
  const control = { signal: new AbortController().signal };
  const catalog = await loadWorkerCatalog(manifests, control.signal);
  const registry = await loadWorkerAssetRegistry(manifests, catalog.lock, control.signal);
  const input = {
    catalog: catalog.lock,
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-3, 0, -3], max: [3, 2, 3] },
    frame: id("fixture:floor"),
    seed: parseWorldSeed(1729),
    feature: "fixture/hall/furniture",
    token: {
      world: id("fixture:world"),
      timeline: id("fixture:main"),
      writerEpoch: 1,
      revision: 0,
      session: id("fixture:session"),
      branch: parseLocalId("root", ""),
      job: parseLocalId("furniture", ""),
    },
    budget: { bytes: 1024 * 1024, triangles: 12000, work: 128 },
  } as const;
  return { registry, input, control, scope: { setting: "fixture:hall" } };
}

/**
 * @param mesh - Actual emitted tabletop geometry.
 * @param x - Sample X in the asset's local frame.
 * @param z - Sample Z in the asset's local frame.
 * @returns Highest triangle intersection at the sample, or negative infinity.
 */
function upperSurface(mesh: GeometryBatch, x: number, z: number): number {
  let highest = -Infinity;
  for (let first = 0; first < mesh.indices.length; first += 3) {
    const a = (mesh.indices[first] ?? NaN) * 3;
    const b = (mesh.indices[first + 1] ?? NaN) * 3;
    const c = (mesh.indices[first + 2] ?? NaN) * 3;
    const [ax, ay, az] = [
      mesh.positions[a] ?? NaN,
      mesh.positions[a + 1] ?? NaN,
      mesh.positions[a + 2] ?? NaN,
    ];
    const bx = (mesh.positions[b] ?? NaN) - ax,
      bz = (mesh.positions[b + 2] ?? NaN) - az;
    const cx = (mesh.positions[c] ?? NaN) - ax,
      cz = (mesh.positions[c + 2] ?? NaN) - az;
    const det = bx * cz - bz * cx;
    if (Math.abs(det) <= 1e-12) continue;
    const u = ((x - ax) * cz - (z - az) * cx) / det;
    const v = (bx * (z - az) - bz * (x - ax)) / det;
    if (u < -1e-8 || v < -1e-8 || u + v > 1 + 1e-8) continue;
    highest = Math.max(
      highest,
      ay + u * ((mesh.positions[b + 1] ?? NaN) - ay) + v * ((mesh.positions[c + 1] ?? NaN) - ay),
    );
  }
  return highest;
}

it.each([
  { style: "apron", wood: "oak", width: 1.48, depth: 0.82, surfaceHeight: 0.76, feet: 4, parts: 9 },
  {
    style: "trestle",
    wood: "walnut",
    width: 2.1,
    depth: 0.96,
    surfaceHeight: 0.83,
    feet: 2,
    parts: 8,
  },
] as const)(
  "builds $style joinery with a real flat tabletop and clear long-side approach",
  async ({ feet, parts, ...params }) => {
    const { registry, input, control, scope } = await fixture();
    const operation = registry.open("table", "interior:joineryTable", scope);
    const recipe = await operation.prepare({ ...input, params }, control);
    if (recipe.kind !== "Witness") throw new Error("Expected complete table preparation");
    const built = await operation.build({ ...input, prepared: recipe.value, level: 0 }, control);
    const coarse = await operation.build({ ...input, prepared: recipe.value, level: 1 }, control);
    if (built.kind !== "Witness" || coarse.kind !== "Witness")
      throw new Error("Expected both materializations");
    expect(built.value.geometry).toHaveLength(parts);
    // Ensure the declared top slot is supported by actual upper triangles
    // at the center and four interior corners of the useful top surface.
    const top = built.value.geometry.find((mesh) => mesh.id === "top.mesh");
    if (top === undefined) throw new Error("Missing real top surface");
    expect(top.surfaces[0]?.slot).toBe("top.finish");
    for (const [x, z] of [
      [0, 0],
      [-0.25, 0.17],
      [0.25, 0.17],
      [-0.25, -0.17],
      [0.25, -0.17],
    ] as const)
      expect(upperSurface(top, x, z)).toBeCloseTo(params.surfaceHeight, 6);
    expect(recipe.value.construction.attachments).toMatchObject([{ id: "place", part: "top" }]);
    const load = recipe.value.construction.supports.find((port) => port.id === "topLoad");
    expect(load).toMatchObject({ part: "top", mode: "supports", required: true });
    expect(load?.loadNewtons).toBeGreaterThan(0);
    expect(recipe.value.construction.slots.find((slot) => slot.id === "top.finish")).toMatchObject({
      substance: "interior:" + params.wood,
      appearance: "interior:" + params.wood + "Oil",
      optical: { kind: "opaque" },
    });
    const support = measureStaticPlacement(recipe.value, built.value, {
      frame: input.frame,
      scope: input.scope,
      pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
      floor: { frame: input.frame, height: 0, min: [-3, -3], max: [3, 3] },
    });
    if (support.kind !== "Witness") throw new Error("No actual floor support for table");
    expect(support.contacts).toHaveLength(feet);
    expect(coarse.value.geometry.map((item) => item.surfaces[0]?.slot)).toEqual(
      built.value.geometry.map((item) => item.surfaces[0]?.slot),
    );
    expect(coarse.value.geometry.reduce((sum, item) => sum + item.indices.length / 3, 0)).toBe(
      parts * 12,
    );
    // Check a finite knee approach prism against the actual solid box
    // extents, accounting for parent-relative part Y. The two fixtures use
    // feasible heights and both allow center access from the positive Z side.
    const prism = {
      min: [-0.2, 0.37, params.depth / 2 - 0.14],
      max: [0.2, 0.57, params.depth / 2 + 0.22],
    } as const;
    const topY = recipe.value.construction.parts[0]?.pose.position[1] ?? NaN;
    for (const collider of recipe.value.construction.colliders) {
      if (collider.response !== "solid" || collider.shape.kind !== "box")
        throw new Error("Expected individual stock colliders");
      const part = recipe.value.construction.parts.find((entry) => entry.id === collider.part);
      if (part === undefined) throw new Error("Collider has no actual semantic parent");
      const center = [
        part.pose.position[0],
        part.pose.position[1] + (part.parent === undefined ? 0 : topY),
        part.pose.position[2],
      ] as const;
      const size = collider.shape.size;
      expect(
        [0, 1, 2].some((axis) => {
          const c = center[axis] ?? NaN,
            r = (size[axis] ?? NaN) / 2;
          return c + r <= (prism.min[axis] ?? NaN) || c - r >= (prism.max[axis] ?? NaN);
        }),
        collider.id,
      ).toBe(true);
    }
  },
);

it("links the original chair-only manifest separately from the additive furniture release", async () => {
  const old = await fixture(interiorManifest1_0);
  const current = await fixture();
  expect(old.registry.discover("chair", old.scope)).toMatchObject([{ availability: "Linked" }]);
  expect(current.registry.discover("table", current.scope)).toMatchObject([
    { availability: "Linked" },
  ]);
  const versions: { readonly prepared: PreparedAsset; readonly built: BuiltAsset }[] = [];
  for (const entry of [old, current]) {
    const chair = entry.registry.open("chair", "interior:joineryChair", entry.scope);
    const prepared = await chair.prepare({ ...entry.input, params: {} }, entry.control);
    if (prepared.kind !== "Witness") throw new Error("Expected historical chair recipe");
    const built = await chair.build(
      { ...entry.input, prepared: prepared.value, level: 0 },
      entry.control,
    );
    if (built.kind !== "Witness") throw new Error("Expected matching historical geometry");
    versions.push({ prepared: prepared.value, built: built.value });
  }
  const [before, after] = versions;
  if (before === undefined || after === undefined)
    throw new Error("Expected both exact pack bindings");
  expect(before.prepared.packageDigest).not.toBe(after.prepared.packageDigest);
  expect(before.prepared.digest).not.toBe(after.prepared.digest);
  expect(before.prepared.construction).toEqual(after.prepared.construction);
  expect(before.built.geometry).toEqual(after.built.geometry);
  await expect(
    current.registry.open("chair", "interior:joineryChair", current.scope).build(
      {
        ...current.input,
        prepared: before.prepared,
        level: 0,
      },
      current.control,
    ),
  ).rejects.toMatchObject({ code: "PackageUnavailable" });
});

it("keeps the thinnest long tabletop usable and preserves seed-independent assignment and bounds", async () => {
  const { input, registry, control, scope } = await fixture();
  const op = registry.open("table", "interior:joineryTable", scope);
  const params = { width: 2.6, depth: 1.2, topThickness: 0.028, stockWidth: 0.052 };
  const first = await op.prepare({ ...input, params }, control);
  const second = await op.prepare({ ...input, params, seed: parseWorldSeed(1730) }, control);
  if (first.kind !== "Witness" || second.kind !== "Witness")
    throw new Error("Valid parameter boundary was rejected");
  expect(first.value.digest).not.toBe(second.value.digest);
  expect(first.value.construction.bounds).toEqual(second.value.construction.bounds);
  expect(first.value.construction.attachments[0]?.pose).toEqual(
    second.value.construction.attachments[0]?.pose,
  );
  expect(
    first.value.construction.supports.find((port) => port.id === "topLoad")?.loadNewtons,
  ).toBeGreaterThan(0);
  // A handler must neither silently shrink a hard extent nor silently
  // materialize fewer parts when the supplied output budget is exhausted.
  await expect(op.prepare({ ...input, params: { width: 2.61 } }, control)).rejects.toMatchObject({
    path: "/table/width",
  });
  await expect(
    op.prepare({ ...input, params, budget: { ...input.budget, work: 2 } }, control),
  ).resolves.toEqual({ kind: "Unknown", reason: "BudgetExceeded" });
});
