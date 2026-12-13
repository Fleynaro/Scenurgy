import { expect, it } from "vitest";
import {
  applyPose,
  canonicalAssetRecipe,
  checkedGalleryValues,
  decodeAssetRecipeRecord,
  validateBuiltAsset,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import type { GalleryMesh, GalleryModel, ProviderData } from "@scenurgy/asset-sdk";
import { parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import {
  buildNabooN1,
  placeNabooN1,
  nabooN1Gallery,
  decodeNabooN1Parameters,
  decodeNabooN1Recipe,
  linkNabooN1,
  nabooN1Defaults,
  nabooN1Provider,
  n1Berth,
  N1_HANGAR_FINISH,
  N1_BERTH_CLEARANCE,
} from "@scenurgy/star-wars-pack/spacecraft/naboo-n1-starfighter";

const frame = parseDurableId("fixture:theed", "");
const token = {
  world: frame,
  timeline: frame,
  session: frame,
  branch: parseLocalId("test", ""),
  job: parseLocalId("exterior", ""),
  revision: 0,
  writerEpoch: 1,
};
const budget = { bytes: 2 * 1024 * 1024, triangles: 20000, work: 12 };
const control = { signal: new AbortController().signal };
const installed = linkNabooN1({ namespace: "star-wars", version: "1.0.0", digest: "a".repeat(64) });
/** @param params - New director assignments. @returns A fixture detached through the durable codec. */
async function prepare(params: ProviderData = {}) {
  const record = await installed.open().prepare(
    {
      frame,
      token,
      params,
      budget,
      reads: [],
      seed: parseWorldSeed(17),
      scope: { min: [-15, -15, -15], max: [15, 15, 15] },
      feature: nabooN1Provider,
      catalog: "b".repeat(64),
      dependencyFingerprint: "c".repeat(64),
    },
    control,
  );
  if (record.kind !== "Witness") throw new Error(record.kind);
  return validatePreparedAsset(
    decodeAssetRecipeRecord(JSON.parse(canonicalAssetRecipe(record.value))),
  );
}
/** @param model - Real transferred geometry. @param x - Lateral position. @param z - Position along nose.
 * @returns The first actual triangle owner below a vertical observer. This independent
 * XZ barycentric test deliberately ignores part centres, colliders and draw order. */
function fromAbove(model: GalleryModel, x: number, z: number) {
  let top = -Infinity,
    owner: string | undefined;
  for (const mesh of model.meshes)
    for (const range of mesh.surfaces ?? []) {
      const { indices, positions: p } = mesh;
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
        const a = (indices[i] ?? 0) * 3,
          b = (indices[i + 1] ?? 0) * 3,
          c = (indices[i + 2] ?? 0) * 3;
        const ax = p[a] ?? 0,
          az = p[a + 2] ?? 0,
          bx = (p[b] ?? 0) - ax,
          bz = (p[b + 2] ?? 0) - az,
          cx = (p[c] ?? 0) - ax,
          cz = (p[c + 2] ?? 0) - az;
        const det = bx * cz - cx * bz;
        if (Math.abs(det) < 1e-10) continue;
        const u = ((x - ax) * cz - (z - az) * cx) / det,
          v = ((z - az) * bx - (x - ax) * bz) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const y = (1 - u - v) * (p[a + 1] ?? 0) + u * (p[b + 1] ?? 0) + v * (p[c + 1] ?? 0);
        if (y > top) {
          top = y;
          owner = range.part;
        }
      }
    }
  return owner;
}
it("admits sparse independent edits but rejects mismatched, stale or nonfinite assignments", () => {
  const { design, ...p } = decodeNabooN1Parameters({});
  expect(design).toBe("star-wars:naboo-n1-v1");
  expect(p).toEqual(nabooN1Defaults);
  expect(decodeNabooN1Parameters({ length: 10.083, dome: false, hullColor: 0 })).toMatchObject({
    length: 10.083,
    dome: false,
    hullColor: 0,
  });
  for (const bad of [
    null,
    [],
    { design: "wrong" },
    { style: "hangar" },
    { dome: 1 },
    { polish: 101 },
    { hullColor: 1.2 },
    { span: Infinity },
    { length: NaN },
    { wear: undefined },
  ])
    expect(() => decodeNabooN1Parameters(bad)).toThrow();
});
it("reopens sealed v1 recipes, honours cancellation and refuses over-budget levels", async () => {
  const prepared = await prepare();
  expect(prepared.provider).toBe(nabooN1Provider);
  expect(prepared.construction.attachments).toEqual([n1Berth]);
  expect(applyPose([0, 0, 1], n1Berth.pose)).toEqual([0, 1.08, -6.5]);
  expect(() => decodeNabooN1Recipe({ ...prepared, recipeVersion: 2 })).toThrow();
  expect(() =>
    decodeNabooN1Recipe(
      Object.assign({ ...prepared }, { parameters: { design: "star-wars:naboo-n1-v1" } }),
    ),
  ).toThrow();
  const operation = installed.open(),
    input = { prepared, level: 0, token, budget };
  for (const delta of [{ triangles: 1 }, { bytes: 1024 }, { work: 11 }]) {
    await expect(
      operation.build({ ...input, budget: { ...budget, ...delta } }, control),
    ).resolves.toEqual({ kind: "Unknown", reason: "BudgetExceeded" });
  }
  await expect(operation.build({ ...input, level: 3 }, control)).resolves.toEqual({
    kind: "Unknown",
    reason: "Unsupported",
  });
  await expect(operation.build(input, { signal: AbortSignal.abort() })).rejects.toThrow();
});
it("pins the berth, footprint and semantic owners at every LOD while reducing geometry and bytes", async () => {
  const prepared = await prepare();
  let triangles = Infinity,
    bytes = Infinity;
  for (const level of [0, 1, 2] as const) {
    const built = await installed.open().build({ prepared, budget, level, token }, control);
    if (built.kind !== "Witness") throw new Error(built.kind);
    const report = validateBuiltAsset(prepared, built.value);
    expect(report.triangles).toBeLessThan(triangles);
    expect(report.bytes).toBeLessThan(bytes);
    ({ triangles, bytes } = report);
    expect(report.bounds?.min[0]).toBeCloseTo(-3.95, 5);
    expect(report.bounds?.max[0]).toBeCloseTo(3.95, 5);
    expect(report.bounds?.min[1]).toBeCloseTo(0, 5);
    expect(report.bounds?.max[1]).toBeCloseTo(2.15, 5);
    expect(report.bounds?.min[2]).toBe(-5.5);
    expect(report.bounds?.max[2]).toBe(5.5);
    expect(prepared.construction.lods[level]?.ports).toContain(n1Berth.id);
    const visual = buildNabooN1(level);
    expect(visual.meshes.length).toBeLessThanOrEqual(6);
    // The hangar uses the same loft as the verified provider, not an independently drawn substitute.
    for (const [i, batch] of built.value.geometry.entries()) {
      expect(visual.meshes[i]?.positions).toEqual(batch.positions);
      expect(visual.meshes[i]?.indices).toEqual(batch.indices);
      expect(visual.meshes[i]?.colors).toEqual(batch.colors);
    }
    for (const [x, z, part] of [
      [0.04, 0.01, "canopy"],
      [0.01, -1.035, "dome"],
      [0.015, -4.7, "tail"],
      [0.11, 3.18, "nose"],
      [3.36, 3.45, "starboard.cowl"],
      [-3.36, 3.45, "port.cowl"],
      [3.37, 4.69, "starboard.ring"],
      [-3.37, 5.19, "port.cap"],
      [2.1, 2.88, "starboard.leading"],
      [-2.12, 1.79, "port.wing"],
      [1.85, -1, undefined],
    ] as const)
      expect(fromAbove(visual, x, z)).toBe(part);
  }
});
it("exposes only fitted features, while colour changes never move a vertex", () => {
  const bare = buildNabooN1(0, { dome: false, pinstripes: false });
  expect(fromAbove(bare, 0.01, -1.035)).toBe("collar");
  const owners = bare.meshes.flatMap((m) => m.surfaces?.map((r) => r.part) ?? []);
  expect(owners.some((k) => k.startsWith("dome") || k === "canopy.arch")).toBe(false);
  const gold = buildNabooN1(),
    patina = buildNabooN1(0, N1_HANGAR_FINISH);
  expect(gold.meshes.map((m) => m.positions)).toEqual(patina.meshes.map((m) => m.positions));
  expect(gold.meshes.map((m) => m.color)).not.toEqual(patina.meshes.map((m) => m.color));
  expect(buildNabooN1(0, { brushing: 0 }).meshes.every((m) => m.colors === undefined)).toBe(true);
  expect(gold.meshes.filter((m) => m.colors).length).toBe(2);
});
it("rotates the entire 35 cm terminal envelope into a berth without aliasing two occurrences", () => {
  const meshes: GalleryMesh[] = [];
  const pose = { id: "east.n1", at: [8, 1, 3] as const, yaw: Math.PI / 2 };
  placeNabooN1(meshes, 0, pose, N1_HANGAR_FINISH);
  const second = meshes.length;
  placeNabooN1(meshes, 0, { ...pose, id: "west.n1", yaw: -Math.PI / 2 });
  expect(meshes[0]?.positions.buffer).not.toBe(meshes[second]?.positions.buffer);
  let terminal = 0;
  for (const [i, m] of meshes.entries())
    for (const range of m.surfaces ?? []) {
      const key = i < second ? "east.n1." : "west.n1.";
      expect(range.slot).toBe(range.part + ".skin");
      expect(range.part.startsWith(key)).toBe(true);
      if (range.part !== "east.n1.tail") continue;
      for (let j = range.firstIndex; j < range.firstIndex + range.indexCount; j++) {
        const v = 3 * (m.indices[j] ?? 0),
          x = m.positions[v] ?? 0;
        if (x > 2.5 + N1_BERTH_CLEARANCE.depth) continue;
        terminal++;
        expect(
          Math.hypot((m.positions[v + 1] ?? 0) - 2.08, (m.positions[v + 2] ?? 0) - 3),
        ).toBeLessThan(N1_BERTH_CLEARANCE.radius);
      }
    }
  expect(terminal).toBeGreaterThan(0);
  expect(() => {
    placeNabooN1(meshes, 0, { ...pose, id: "a".repeat(111) });
  }).toThrow();
  expect(meshes).toHaveLength(2 * second);
  expect(() => {
    placeNabooN1(meshes, 0, { ...pose, yaw: NaN });
  }).toThrow();
});
it("validates every gallery example, the opposite corners and mixed independent edits", async () => {
  const g = nabooN1Gallery;
  const fixtures = g.presets.map((p) => checkedGalleryValues(g, p.values));
  for (let i = 0; i < 10; i++) {
    const values = Object.fromEntries(
      g.fields.map((f, j) => [
        f.key,
        f.kind === "range"
          ? i === 0 || (i > 1 && (i * 13 + j * 7) % 11 < 6)
            ? f.min
            : f.max
          : f.kind === "toggle"
            ? i % 3 !== 2
            : f.kind === "select"
              ? f.options[0]?.value
              : "",
      ]),
    );
    fixtures.push(checkedGalleryValues(g, values));
  }
  for (const values of fixtures)
    for (const lod of ["near", "mid", "far"]) {
      const model = await g.build({ ...values, lod });
      expect(model.facts?.Provider).toBe(nabooN1Provider);
    }
});
