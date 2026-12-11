import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import {
  atlasKey,
  atlasManifest,
  atlasSetting,
  kestrelArtifacts,
  kestrelDesign,
  linkAtlasCourier,
} from "@scenurgy/atlas-pack";
import type { KestrelArtifactSource } from "@scenurgy/atlas-pack";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { measureStaticPlacement } from "@scenurgy/generation";

/** @param value - Test-scoped durable identity. @returns Branded key. */
const id = (value: string) => parseDurableId(value, "");

/** @param wrongSource - Route the far model bytes under the near request when testing digest rejection. @returns Exact scoped registry and inputs. */
async function fixture(wrongSource = false) {
  const atlas = {
    namespace: atlasManifest.namespace,
    version: atlasManifest.version,
    digest: await canonicalHash(atlasManifest),
  };
  const other = {
    schemaVersion: 1,
    namespace: "fixture",
    version: "1.0.0",
    dependencies: [],
    symbols: [{ id: "fixture:foreign", kind: "setting", label: "Unrelated setting" }],
  };
  const foreign = {
    namespace: other.namespace,
    version: other.version,
    digest: await canonicalHash(other),
  };
  const text = new Map([
    [atlas.digest, canonicalJson(atlasManifest)],
    [foreign.digest, canonicalJson(other)],
  ]);
  const catalog = await loadCatalog([atlas, foreign], {
    read: (pin) => {
      const data = text.get(pin.digest);
      return Promise.resolve(data === undefined ? undefined : new TextEncoder().encode(data));
    },
  });
  const source: KestrelArtifactSource = {
    read: (level) =>
      readFile(
        new URL(
          level === 1 || wrongSource
            ? "../../../asset-packs/atlas/courier/kestrel-far.glb"
            : "../../../asset-packs/atlas/courier/kestrel-near.glb",
          import.meta.url,
        ),
      ),
  };
  const registry = new AssetRegistry(catalog, [linkAtlasCourier(atlas, source)]);
  const input = {
    catalog: catalog.lock,
    params: { design: kestrelDesign },
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-7, 0, -7], max: [7, 7, 7] },
    frame: id("fixture:pad"),
    seed: parseWorldSeed(1729),
    feature: "fixture/pad/courier",
    token: {
      world: id("fixture:world"),
      timeline: id("fixture:main"),
      writerEpoch: 1,
      revision: 0,
      session: id("fixture:session"),
      branch: parseLocalId("root", ""),
      job: parseLocalId("courier", ""),
    },
    budget: { bytes: 1024 * 1024, triangles: 4000, work: 128 },
  } as const;
  return {
    catalog,
    registry,
    input,
    control: { signal: new AbortController().signal },
    operation: registry.open("courier", "atlas:courierModel", { setting: atlasSetting }),
  };
}

/** @param points - Actual SDK float vectors. @param index - Vertex ordinal. @returns Measured XYZ tuple. */
function vertex(points: Float32Array, index: number): Vec3 {
  const at = index * 3;
  return [points[at] ?? NaN, points[at + 1] ?? NaN, points[at + 2] ?? NaN];
}

/** @param point - Sample point from a different LOD. @param a - First face vertex. @param b - Second face vertex. @param c - Third face vertex. @returns Euclidean distance to the actual triangle. */
function distance(point: Vec3, a: Vec3, b: Vec3, c: Vec3): number {
  /** @param u - Left vector. @param v - Right vector. @returns Component-wise difference. */
  const sub = (u: Vec3, v: Vec3): Vec3 => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
  /** @param u - First operand. @param v - Second operand. @returns Inner product. */
  const dot = (u: Vec3, v: Vec3) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const u = sub(b, a),
    v = sub(c, a),
    w = sub(point, a);
  const uv = dot(u, v),
    uu = dot(u, u),
    vv = dot(v, v),
    wu = dot(w, u),
    wv = dot(w, v);
  const area = uu * vv - uv * uv;
  const s = (wu * vv - wv * uv) / area,
    t = (wv * uu - wu * uv) / area;
  // Orthogonal projection covers the interior. When outside the face,
  // the nearest point is on an edge and must be clamped to that segment.
  if (s >= 0 && t >= 0 && s + t <= 1)
    return Math.hypot(
      w[0] - s * u[0] - t * v[0],
      w[1] - s * u[1] - t * v[1],
      w[2] - s * u[2] - t * v[2],
    );
  return Math.min(
    ...(
      [
        [a, b],
        [b, c],
        [c, a],
      ] as const
    ).map(([start, end]) => {
      const edge = sub(end, start),
        delta = sub(point, start);
      const parameter = Math.min(1, Math.max(0, dot(delta, edge) / dot(edge, edge)));
      return Math.hypot(
        delta[0] - parameter * edge[0],
        delta[1] - parameter * edge[1],
        delta[2] - parameter * edge[2],
      );
    }),
  );
}

it("materializes exact original Kestrel resources, hard metric geometry and stable authored contacts", async () => {
  const { operation, input, control, catalog } = await fixture();
  const design = catalog.resolve("kestrel", "design", { setting: atlasSetting }, "");
  expect(design.id).toBe(kestrelDesign);
  expect(
    catalog.resolve("atlas:kestrel-one", "subject", { setting: atlasSetting }, "").subject?.design,
  ).toBe(kestrelDesign);
  expect(() =>
    catalog.resolve("atlas:Courier", "type", { setting: "fixture:foreign" }, ""),
  ).toThrow();
  const prepared = await operation.prepare(input, control);
  if (prepared.kind !== "Witness") throw new Error("Expected an exact authored design");
  const near = await operation.build({ ...input, prepared: prepared.value, level: 0 }, control);
  const far = await operation.build({ ...input, prepared: prepared.value, level: 1 }, control);
  if (near.kind !== "Witness" || far.kind !== "Witness")
    throw new Error("Expected pinned original representations");
  const measured = measureStaticPlacement(prepared.value, near.value, {
    frame: input.frame,
    scope: input.scope,
    pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
    floor: { frame: input.frame, height: 0, min: [-6, -6], max: [6, 6] },
  });
  expect(measured).toMatchObject({
    kind: "Witness",
    contacts: ["portFoot.landing", "starFoot.landing", "noseFoot.landing"],
  });
  if (measured.kind !== "Witness") throw new Error("Expected measured source bounds");
  // GLB stores local vertices in Float32 before composing its double
  // precision node transform. Allow that nanometre round-off at Y=0.
  expect(measured.bounds.min[0]).toBe(-2);
  expect(measured.bounds.min[1]).toBeCloseTo(0, 7);
  expect(measured.bounds.min[2]).toBe(-5);
  expect(measured.bounds.max).toEqual([2, 3, 5]);
  expect(prepared.value.construction.attachments).toMatchObject([{ part: "collar", id: "dock" }]);
  const collar = near.value.geometry.find((mesh) => mesh.id === "collar.mesh.0");
  if (collar === undefined) throw new Error("Expected the actual authored collar mesh");
  // The outward +X docking frame lies on the collar's right face.
  // Measure the independent approval point against the actual triangles.
  let dockGap = Infinity;
  const dockPoint: Vec3 = [1.375, 1.64, 0.47];
  for (let i = 0; i < collar.indices.length; i += 3) {
    const a = vertex(collar.positions, collar.indices[i] ?? NaN);
    const b = vertex(collar.positions, collar.indices[i + 1] ?? NaN);
    const c = vertex(collar.positions, collar.indices[i + 2] ?? NaN);
    dockGap = Math.min(dockGap, distance(dockPoint, a, b, c));
  }
  expect(dockGap).toBeLessThan(1e-6);
  expect(near.value.geometry.reduce((sum, batch) => sum + batch.indices.length / 3, 0)).toBe(1356);
  expect(far.value.geometry.reduce((sum, batch) => sum + batch.indices.length / 3, 0)).toBe(540);
  // Sample each near vertex against actual triangles of the corresponding
  // far part. Bounds alone could miss a shape change inside the envelope.
  const farById = new Map(far.value.geometry.map((batch) => [batch.id, batch]));
  let testedDeviation = 0;
  for (const detailed of near.value.geometry) {
    const coarse = farById.get(detailed.id);
    if (coarse === undefined) throw new Error("Coarse level lost a stable part");
    expect(coarse.surfaces.map((range) => range.slot)).toEqual(
      detailed.surfaces.map((range) => range.slot),
    );
    const triangles = [];
    for (let i = 0; i < coarse.indices.length; i += 3)
      triangles.push([
        vertex(coarse.positions, coarse.indices[i] ?? NaN),
        vertex(coarse.positions, coarse.indices[i + 1] ?? NaN),
        vertex(coarse.positions, coarse.indices[i + 2] ?? NaN),
      ] as const);
    for (let i = 0; i < detailed.positions.length / 3; i++) {
      const point = vertex(detailed.positions, i);
      testedDeviation = Math.max(
        testedDeviation,
        Math.min(...triangles.map(([a, b, c]) => distance(point, a, b, c))),
      );
    }
  }
  expect(testedDeviation).toBeLessThanOrEqual(prepared.value.construction.lods[1]?.deviation ?? 0);
});

it("changes only approved finish data, preserves seed-independent shape, and rejects wrong original bytes", async () => {
  const { input, operation, control } = await fixture();
  const survey = await operation.prepare(input, control);
  const rescue = await operation.prepare(
    { ...input, params: { design: kestrelDesign, livery: "rescue" } },
    control,
  );
  const retry = await operation.prepare({ ...input, seed: parseWorldSeed(1730) }, control);
  if (survey.kind !== "Witness" || rescue.kind !== "Witness" || retry.kind !== "Witness")
    throw new Error("Expected exact immutable recipes");
  expect(retry.value.digest).toBe(survey.value.digest);
  expect(rescue.value.digest).not.toBe(survey.value.digest);
  expect(rescue.value.construction.parts).toEqual(survey.value.construction.parts);
  expect(rescue.value.construction.colliders).toEqual(survey.value.construction.colliders);
  expect(rescue.value.construction.slots[0]?.appearance).toBe(atlasKey("rescueEnamel"));
  await expect(
    operation.prepare({ ...input, params: { design: atlasKey("another-edition") } }, control),
  ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/kestrel/design" });
  const reference = kestrelArtifacts[0];
  const tooSmall = {
    ...input.budget,
    bytes: 2 * reference.sourceBytes + reference.geometryBytes - 1,
  };
  // The source and the immutable verification copy may both remain live
  // during import. A smaller allowance must stop before reading the file.
  await expect(operation.prepare({ ...input, budget: tooSmall }, control)).resolves.toMatchObject({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
  await expect(
    operation.build({ ...input, prepared: survey.value, level: 0, budget: tooSmall }, control),
  ).resolves.toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
  const wrong = await fixture(true);
  await expect(
    wrong.operation.build({ ...wrong.input, level: 0, prepared: survey.value }, wrong.control),
  ).rejects.toMatchObject({ code: "InvalidAsset", message: /digest mismatch/ });
});
