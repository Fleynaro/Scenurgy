import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import type {
  BuiltAsset,
  GeometryBatch,
  PreparedAsset,
  ProviderData,
  ProviderResult,
  SurfaceRange,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { linkArclight, starWarsManifest, starWarsSetting } from "@scenurgy/star-wars-pack";

const budget = { bytes: 8 * 1024 * 1024, triangles: 50000, work: 128 };
const standard = {
  length: 1000,
  beam: 100,
  bridgeHeight: 100,
  bayOpening: 80,
  engineCount: 5,
  livery: "crimson",
  panelDensity: 75,
  runningLights: true,
};
const liveries = ["crimson", "cobalt", "ochre", "graphite"] as const;
const seeds = [1729, 911, 2603] as const;

/** @param result - Registry-validated provider result. @returns The requested witness, or a diagnostic for the fixture report. */
function witness<T>(result: ProviderResult<T>): T {
  if (result.kind !== "Witness")
    throw Error("Expected Arclight witness, received " + JSON.stringify(result));
  return result.value;
}

/** @returns A fresh scoped production registry and the same resource limits as the gallery worker. */
async function fixture() {
  const pin = {
    namespace: starWarsManifest.namespace,
    version: starWarsManifest.version,
    digest: await canonicalHash(starWarsManifest),
  };
  const bytes = new TextEncoder().encode(canonicalJson(starWarsManifest));
  const catalog = await loadCatalog([pin], {
    read: (requested) => Promise.resolve(requested.digest === pin.digest ? bytes : undefined),
  });
  const registry = new AssetRegistry(catalog, [linkArclight(pin)]);
  const operation = registry.open("cruiser", "star-wars:arclightCruiser", {
    setting: starWarsSetting,
  });
  const frame = parseDurableId("fixture:space", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("root", ""),
    job: parseLocalId("cruiser", ""),
  };
  const input = {
    frame,
    catalog: catalog.lock,
    params: {},
    seed: parseWorldSeed(1729),
    feature: "fleet/escort",
    scope: { min: [-1600, -1600, -1600], max: [1600, 1600, 1600] } as const,
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    token,
    budget,
  };
  const control = { signal: new AbortController().signal };
  /** @param params - Public sparse assignments. @param seed - World seed for deterministic detail. @returns A validated, sealed recipe. */
  async function prepare(params: ProviderData = {}, seed = 1729) {
    return witness(
      await operation.prepare({ ...input, params, seed: parseWorldSeed(seed) }, control),
    );
  }
  /** @param prepared - Recipe from the public registry. @param level - Requested representation. @returns Geometry after SDK checks for winding, ranges, normals, bounds and buffer budgets. */
  async function build(prepared: PreparedAsset, level: number) {
    return witness(await operation.build({ prepared, level, token, budget }, control));
  }
  return { operation, control, input, prepare, build };
}

/** Actual triangles joined to stable semantic ownership, independent of mesh IDs and draw order. */
interface Draw {
  /** Geometry batch in the public metre frame. */ readonly mesh: GeometryBatch;
  /** Indices bound to this one slot. */ readonly range: SurfaceRange;
  /** Owner reached through the prepared slot. */ readonly part: string;
  /** Appearance actually referenced by these triangles. */ readonly appearance: string;
}

/** @param recipe - Stable construction bindings. @param built - SDK-validated geometry. @returns All material ranges with their semantic owners. */
function draws(recipe: PreparedAsset, built: BuiltAsset): Draw[] {
  const slots = new Map(recipe.construction.slots.map((slot) => [slot.id, slot]));
  return built.geometry.flatMap((mesh) =>
    mesh.surfaces.map((range) => {
      const slot = slots.get(range.slot);
      if (!slot) throw Error("Unbound material range " + range.slot);
      return { mesh, range, part: slot.part, appearance: slot.appearance };
    }),
  );
}

/** @param surfaces - Selected indexed ranges. @param axis - Asset axis X, Y or Z. @returns Measured minimum and maximum reached by referenced vertices. */
function extents(surfaces: readonly Draw[], axis: 0 | 1 | 2): [number, number] {
  let low = Infinity,
    high = -Infinity;
  for (const { mesh, range } of surfaces) {
    for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
      const coordinate = mesh.positions[3 * (mesh.indices[i] ?? NaN) + axis] ?? NaN;
      low = Math.min(low, coordinate);
      high = Math.max(high, coordinate);
    }
  }
  if (!Number.isFinite(low + high)) throw Error("Missing or nonfinite indexed geometry");
  return [low, high];
}

/** @param surfaces - Selected triangle ranges. @param visit - Receives positions, coordinate offsets and the owning draw. */
function visitTriangles(
  surfaces: readonly Draw[],
  visit: (p: Float32Array, a: number, b: number, c: number, draw: Draw) => void,
) {
  for (const draw of surfaces) {
    const { mesh, range } = draw;
    for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3)
      visit(
        mesh.positions,
        3 * (mesh.indices[i] ?? NaN),
        3 * (mesh.indices[i + 1] ?? NaN),
        3 * (mesh.indices[i + 2] ?? NaN),
        draw,
      );
  }
}

/** Intersect each indexed triangle with a transverse plane, then merge its projected X intervals.
 * Distinct silhouette islands (drive bells, bow prongs, open covers) survive changes in tessellation.
 * @param surfaces - Selected solid surfaces. @param z - Section station in metres from the asset origin.
 * @returns Ordered disjoint X intervals, including the interior of each projected triangle slice. */
function section(surfaces: readonly Draw[], z: number): [number, number][] {
  const slices: [number, number][] = [];
  visitTriangles(surfaces, (p, a, b, c) => {
    const crossings: number[] = [];
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const x = p[u] ?? NaN,
        otherX = p[v] ?? NaN;
      const dz = (p[u + 2] ?? NaN) - z,
        otherDz = (p[v + 2] ?? NaN) - z;
      // Include endpoints on the plane. Otherwise only opposite sides intersect the open edge.
      if (dz === 0) crossings.push(x);
      else if (dz * otherDz < 0) crossings.push(x + ((otherX - x) * dz) / (dz - otherDz));
    }
    if (crossings.length) slices.push([Math.min(...crossings), Math.max(...crossings)]);
  });
  const merged: [number, number][] = [];
  for (const span of slices.sort((a, b) => a[0] - b[0])) {
    const previous = merged.at(-1);
    if (previous && span[0] <= previous[1] + 0.0001) previous[1] = Math.max(previous[1], span[1]);
    else merged.push(span);
  }
  return merged;
}

/** @param surfaces - All emitted surfaces, including possible obstructions above the opening.
 * @param x - Lateral ray coordinate. @param z - Longitudinal station.
 * @returns First surface under a ray from above the craft, or undefined in open space. */
function dorsalHit(surfaces: readonly Draw[], x: number, z: number) {
  let hit: { height: number; part: string } | undefined;
  visitTriangles(surfaces, (p, a, b, c, draw) => {
    const ax = p[a] ?? NaN,
      az = p[a + 2] ?? NaN,
      ay = p[a + 1] ?? NaN;
    const bx = (p[b] ?? NaN) - ax,
      bz = (p[b + 2] ?? NaN) - az;
    const cx = (p[c] ?? NaN) - ax,
      cz = (p[c + 2] ?? NaN) - az;
    const det = bx * cz - bz * cx;
    if (Math.abs(det) < 1e-10) return;
    const u = ((x - ax) * cz - (z - az) * cx) / det,
      v = (bx * (z - az) - bz * (x - ax)) / det;
    if (u < 0 || v < 0 || u + v > 1) return;
    const height = ay + u * ((p[b + 1] ?? NaN) - ay) + v * ((p[c + 1] ?? NaN) - ay);
    if (!hit || height > hit.height) hit = { height, part: draw.part };
  });
  return hit;
}

/** @param built - Actual worker output. @returns Byte-sensitive geometry fingerprint independent of recipe IDs and appearance substitutions. */
function geometryDigest(built: BuiltAsset): string {
  const hash = createHash("sha256");
  for (const mesh of built.geometry) {
    hash.update(canonicalJson([mesh.id, mesh.surfaces, mesh.mapping.kind]));
    hash.update(mesh.positions).update(mesh.normals).update(mesh.indices);
    if (mesh.mapping.kind === "uv0") hash.update(mesh.mapping.uv);
    else hash.update(String(mesh.mapping.metresPerUnit));
  }
  return hash.digest("hex");
}

/** @param built - Actual indexed geometry. @returns Triangle count across all draw batches. */
function triangleCount(built: BuiltAsset): number {
  return built.geometry.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0);
}

it("measures the split prow and sliding flight bay at every Arclight LOD", async () => {
  const { prepare, build } = await fixture();
  const openings = [0, 50, 100];
  const recipes = await Promise.all(openings.map((bayOpening) => prepare({ bayOpening })));
  for (const recipe of recipes) {
    const towers = recipe.construction.parts.filter(
      (part) => part.type === "star-wars:CommandTower",
    );
    expect(towers.map((part) => part.id)).toEqual(["bridge"]);
  }
  const triangles: number[] = [];
  for (const level of [0, 1, 2]) {
    const gaps: number[] = [],
      visible: { height: number; part: string }[] = [];
    for (const recipe of recipes) {
      const built = await build(recipe, level);
      const surfaces = draws(recipe, built),
        parts = new Set(surfaces.map((draw) => draw.part));
      for (const part of [
        "hull",
        "portWing",
        "starboardWing",
        "bridge",
        "hangar",
        "engines",
        "keel",
      ])
        expect(parts.has(part), part).toBe(true);
      const tower = surfaces.filter((draw) => draw.part === "bridge");
      const deck = surfaces.filter((draw) => draw.part === "hull");
      expect(extents(tower, 1)[1]).toBeGreaterThan(extents(deck, 1)[1]);
      const [stern, bow] = extents(surfaces, 2);
      const prongs = section(surfaces, bow - 0.02 * (bow - stern));
      expect(prongs).toHaveLength(2);
      const [port, starboard] = prongs;
      if (!port || !starboard) throw Error("Missing bow prongs");
      expect(port[1]).toBeLessThan(0);
      expect(starboard[0]).toBeGreaterThan(0);
      expect(port[0]).toBeCloseTo(-starboard[1], 2);
      expect(port[1]).toBeCloseTo(-starboard[0], 2);

      const dock = recipe.construction.attachments.find((p) => p.id === "dock");
      if (!dock) throw Error("Missing ventral dock");
      // The rigid dock must still reach the required interface plane on every representation.
      const keel = surfaces.filter((d) => d.part === "keel");
      expect(extents(keel, 1)[0]).toBeCloseTo(dock.pose.position[1], 4);
      expect(recipe.construction.lods[level]?.ports).toContain(dock.id);
      const doors = surfaces.filter((draw) => draw.part === "hangar");
      // The reference design locates the forward bay amidships, 100 m ahead of the origin on a 1 km hull.
      const station = 0.1 * (bow - stern);
      const lids = section(doors, station);
      expect(lids.length).toBeGreaterThan(0);
      expect(lids.length).toBeLessThanOrEqual(2);
      const [left, right] = lids;
      if (!left) throw Error("Missing door section");
      const gap = right ? right[0] - left[1] : 0;
      gaps.push(gap);
      const clearances = recipe.construction.colliders.flatMap((c) => {
        if (c.part !== "hangar" || c.response !== "solid" || c.shape.kind !== "box") return [];
        return [Math.abs(c.pose.position[0]) - c.shape.size[0] / 2];
      });
      expect(clearances).toHaveLength(2);
      for (const clearance of clearances) expect(clearance).toBeCloseTo(gap / 2, 4);
      // Offset the ray from the meeting seam. The open bay must reveal a deeper surface in the real hull.
      const hit = dorsalHit(surfaces, 0.0031 * (bow - stern), station);
      if (!hit) throw Error("Missing flight bay floor");
      visible.push(hit);
      if (recipe === recipes[0]) triangles.push(triangleCount(built));
    }
    const [closed, partial, open] = gaps;
    expect(closed).toBe(0);
    expect(partial).toBeGreaterThan(0);
    expect(open).toBeGreaterThan(partial ?? Infinity);
    expect(visible[0]?.part).toBe("hangar");
    expect(visible[2]?.part).not.toBe("hangar");
    expect(visible[2]?.height).toBeLessThan(visible[0]?.height ?? -Infinity);
  }
  expect(triangles[0]).toBeGreaterThan(triangles[1] ?? Infinity);
  expect(triangles[1]).toBeGreaterThan(triangles[2] ?? Infinity);
});

/** @param i - Reproducible fixture row, 0–99. @returns Two opposite physical limits and off-grid interior recombinations. */
function assignment(i: number) {
  if (i === 0)
    return {
      ...standard,
      length: 600,
      beam: 120,
      bridgeHeight: 120,
      bayOpening: 100,
      engineCount: 7,
      panelDensity: 100,
    };
  if (i === 1)
    return {
      ...standard,
      length: 1500,
      beam: 80,
      bridgeHeight: 80,
      bayOpening: 0,
      engineCount: 3,
      panelDensity: 0,
      runningLights: false,
    };
  return {
    length: 600.125 + ((i * 179) % 900),
    beam: 80 + ((i * 13) % 41),
    bridgeHeight: 80 + ((i * 17) % 41),
    bayOpening: (i * 37) % 101,
    engineCount: 3 + (i % 5),
    livery: liveries[i % 4] ?? "crimson",
    panelDensity: (i * 47) % 101,
    runningLights: i % 7 < 3,
  };
}

it("measures 100 seeded Arclight assignments and counts their separate stern outlets", async () => {
  const { prepare, build } = await fixture();
  for (let i = 0; i < 100; i++) {
    const params = assignment(i);
    const seed = seeds[Math.floor(i / 5) % seeds.length] ?? 1729;
    const recipe = await prepare(params, seed);
    // Both end points at every level, then one rotating level per interior row.
    for (const level of i < 2 ? [0, 1, 2] : [i % 3]) {
      const built = await build(recipe, level),
        surfaces = draws(recipe, built);
      const context = JSON.stringify({ i, params, seed, level });
      const [stern, bow] = extents(surfaces, 2),
        [left, right] = extents(surfaces, 0);
      expect(Math.abs(bow - stern - params.length), context).toBeLessThan(0.001);
      expect(Math.abs(left + right), context).toBeLessThan(0.001);
      const drives = surfaces.filter((draw) => draw.part === "engines");
      expect(extents(drives, 2)[0], context).toBeCloseTo(stern, 3);
      const outlets = section(drives, stern + 0.0001 * params.length);
      expect(outlets, context).toHaveLength(params.engineCount);
      expect(triangleCount(built), context).toBeLessThanOrEqual(budget.triangles);
      expect(built.geometry.length, context).toBeLessThanOrEqual(level === 2 ? 24 : 56);
      for (const batch of built.geometry) expect(batch.indices).toBeInstanceOf(Uint16Array);
    }
  }
}, 15000);

it("rebuilds identical Arclight buffers and measures independent hull and finish controls", async () => {
  const { prepare, build, input, operation, control } = await fixture();
  const defaults = await prepare();
  const retry = witness(
    await operation.prepare(
      {
        ...input,
        params: standard,
        token: { ...input.token, revision: 1, job: parseLocalId("retry", "") },
      },
      control,
    ),
  );
  expect(retry.digest).toBe(defaults.digest);
  const reference = await build(defaults, 0);
  const hash = geometryDigest(reference);
  expect(geometryDigest(await build(retry, 0))).toBe(hash);
  expect(geometryDigest(await build(await prepare({}, 911), 0))).not.toBe(hash);

  /** @param params - One public control override. @returns Measurements of its actual near representation. */
  async function changed(params: ProviderData) {
    const recipe = await prepare(params);
    const built = await build(recipe, 0);
    return { surfaces: draws(recipe, built), built };
  }
  for (const livery of liveries) {
    const { built, surfaces } = await changed({ livery });
    expect(geometryDigest(built)).toBe(hash);
    const stripes = surfaces.filter((draw) => draw.range.slot.endsWith(".stripe"));
    expect(stripes.length).toBeGreaterThan(0);
    expect(new Set(stripes.map((draw) => draw.appearance))).toEqual(
      new Set(["star-wars:" + livery]),
    );
  }
  const lit = draws(defaults, reference),
    unlit = (await changed({ runningLights: false })).surfaces;
  for (const paint of [".signal", ".window"]) {
    const before = lit.filter((draw) => draw.range.slot.endsWith(paint));
    expect(before.length).toBeGreaterThan(0);
    const after = new Map(unlit.map((draw) => [draw.range.slot, draw.appearance]));
    for (const draw of before) {
      expect(after.has(draw.range.slot)).toBe(true);
      expect(after.get(draw.range.slot)).not.toBe(draw.appearance);
    }
  }
  const sparse = await changed({ panelDensity: 0 }),
    dense = await changed({ panelDensity: 100 });
  expect(triangleCount(dense.built)).toBeGreaterThan(triangleCount(sparse.built));
  const [narrow, wide] = await Promise.all([80, 120].map((beam) => changed({ beam })));
  if (!narrow || !wide) throw Error("Missing beam measurements");
  /** @param surfaces - Emitted surfaces for a given beam control. @returns Tip-to-tip beam in metres. */
  const width = (surfaces: Draw[]) => {
    const [left, right] = extents(surfaces, 0);
    return right - left;
  };
  expect(width(wide.surfaces) / width(narrow.surfaces)).toBeCloseTo(1.5, 3);
  const bridgeTop: number[] = [];
  for (const bridgeHeight of [80, 100, 120]) {
    const { surfaces } = await changed({ bridgeHeight });
    bridgeTop.push(
      extents(
        surfaces.filter((draw) => draw.part === "bridge"),
        1,
      )[1],
    );
  }
  expect(bridgeTop[0]).toBeLessThan(bridgeTop[1] ?? -Infinity);
  expect(bridgeTop[1]).toBeLessThan(bridgeTop[2] ?? -Infinity);
});

it("rejects invalid Arclight assignments and honors cancellation and each gallery budget", async () => {
  const { prepare, operation, input, control } = await fixture();
  const prepared = await prepare(),
    request = { prepared, level: 0, token: input.token, budget };
  const invalid: ProviderData[] = [
    { length: 599.9 },
    { length: 1500.1 },
    { beam: 79.9 },
    { beam: 120.1 },
    { bridgeHeight: 79.9 },
    { bridgeHeight: 120.1 },
    { bayOpening: -1 },
    { bayOpening: 101 },
    { panelDensity: -1 },
    { panelDensity: 101 },
    { engineCount: 2 },
    { engineCount: 4.5 },
    { engineCount: 8 },
    { livery: "unknown" },
    { runningLights: 1 },
    { length: null },
    { design: "fixture:unknown" },
    { unexpected: true },
  ];
  for (const params of invalid)
    await expect(operation.prepare({ ...input, params }, control)).rejects.toMatchObject({
      code: "InvalidRequirement",
    });
  for (const resource of ["work", "bytes", "triangles"] as const) {
    const exhausted = { ...budget, [resource]: 0 };
    const expected = { kind: "Unknown", reason: "BudgetExceeded" };
    await expect(
      operation.prepare({ ...input, budget: exhausted }, control),
    ).resolves.toMatchObject(expected);
    await expect(
      operation.build({ ...request, budget: exhausted }, control),
    ).resolves.toMatchObject(expected);
  }
  await expect(operation.build({ ...request, level: 3 }, control)).resolves.toMatchObject({
    kind: "Unknown",
    reason: "Unsupported",
  });
  const cancelled = { signal: AbortSignal.abort() };
  await expect(operation.prepare(input, cancelled)).rejects.toMatchObject({ name: "AbortError" });
  await expect(operation.build(request, cancelled)).rejects.toMatchObject({ name: "AbortError" });
});
