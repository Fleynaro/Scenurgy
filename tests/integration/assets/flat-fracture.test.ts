import { expect, it } from "vitest";
import {
  canonicalAssetRecipe,
  decodeAssetRecipeRecord,
  sealAssetRecipe,
  validatePreparedAsset,
  type BuiltAsset,
  type PreparedAsset,
} from "@scenurgy/asset-sdk";
import {
  prepareFlatFracture,
  type FlatFractureInput,
  type FlatFracturePlan,
  type FlatFractureState,
} from "@scenurgy/asset-runtime";
import {
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  type LocalId,
} from "@scenurgy/contracts";
import { loadWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { chairFixture } from "./chair-fixture";

const owner = parseDurableId("test:structure", "");
const budget = { work: 4096 };

/** @param value - Case-local fixture key. @returns Checked identity. */
const key = (value: string) => parseLocalId(value, "");

/** @param recipe - Provider-checked construction. @returns Its local mechanical recipe. */
function local(recipe: PreparedAsset) {
  const graph = recipe.construction.fracture;
  if (graph.kind !== "local") throw new Error("Expected prepared local fracture");
  return graph;
}

/** @param result - Preparation result. @returns Complete plan or fails this positive control. */
function witness(result: Awaited<ReturnType<typeof prepareFlatFracture>>): FlatFracturePlan {
  if (result.kind !== "Witness") throw new Error("Preparation unresolved: " + result.reason);
  return result.value;
}

/** @param recipe - Prepared local construction. @param near - Validated emitted actual fine triangles.
 * @param far - Independently materialized coarse triangles. @returns Fixed contacts measured at Y=0. */
function supported(recipe: PreparedAsset, near: BuiltAsset, far: BuiltAsset) {
  const graph = local(recipe);
  const used = new Set(graph.pieces.flatMap((p) => p.supports));
  const slotParts = new Map(recipe.construction.slots.map((slot) => [slot.id, slot.part]));
  return recipe.construction.supports.flatMap((port) => {
    if (!used.has(port.id)) return [];
    for (const detail of [near, far]) {
      let minY = Infinity;
      for (const mesh of detail.geometry) {
        for (const range of mesh.surfaces) {
          if (slotParts.get(range.slot) !== port.part) continue;
          for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++)
            minY = Math.min(minY, mesh.positions[3 * (mesh.indices[i] ?? NaN) + 1] ?? NaN);
        }
      }
      expect(minY, port.id).toBeCloseTo(0, 6);
    }
    return [{ port: port.id, state: "fixed" as const }];
  });
}

it.each([
  { type: "chair", output: "interior:joineryChair", params: { style: "ladder", wood: "oak" } },
  { type: "table", output: "interior:joineryTable", params: { style: "trestle", wood: "walnut" } },
])(
  "prepares local and whole failure against a real $type and resumes sparse wear on its cold SDK recipe",
  async (design) => {
    const f = await chairFixture();
    const open = async () =>
      (await loadWorkerAssetRegistry(f.manifests, f.input.catalog, f.control.signal)).open(
        design.type,
        design.output,
        { setting: "test:home" },
      );
    const op = await open();
    const prepared = await op.prepare({ ...f.input, params: design.params }, f.control);
    if (prepared.kind !== "Witness") throw new Error("Expected provider stock");
    const recipe = prepared.value;
    const build = async (operation: typeof op, asset: PreparedAsset, level: number) => {
      const result = await operation.build({ ...f.input, prepared: asset, level }, f.control);
      if (result.kind !== "Witness") throw new Error("Expected real provider geometry");
      return result.value;
    };
    const supports = supported(recipe, await build(op, recipe, 0), await build(op, recipe, 1));
    expect(supports.length).toBeGreaterThanOrEqual(2);
    const graph = local(recipe);
    const isolated = graph.pieces.find((piece) => piece.supports.length > 0);
    if (isolated === undefined) throw new Error("Expected a real foot with support");
    const links = graph.bonds.filter((bond) => bond.pieces.includes(isolated.id));
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((one) => one.resistance === 1)).toBe(true);
    const target = {
      kind: "local" as const,
      weights: links.map((link) => ({ bond: link.id, weight: 1 })),
    };
    const hit = { owner, amount: 0.5, target, supports } satisfies FlatFractureInput;
    const first = witness(await prepareFlatFracture(recipe, hit, budget));
    expect(first.islands).toHaveLength(1);
    expect(first.newlyBroken).toEqual([]);
    expect(first.state.wear).toHaveLength(links.length);
    expect(first.state.wear.every((row) => row.wear === 0.5)).toBe(true);
    const baseline = canonicalJson(first.state);
    // No cast weakens the materializer: it rechecks the complete provider pin and descriptor
    // after constructing a fresh catalog and registry, then compares actual replayed buffers.
    const coldState = JSON.parse(baseline) as FlatFractureState;
    const coldRecipe = validatePreparedAsset(
      decodeAssetRecipeRecord(JSON.parse(canonicalAssetRecipe(recipe)) as unknown),
    );
    const coldOp = await open();
    expect(await build(coldOp, coldRecipe, 1)).toEqual(await build(op, recipe, 1));
    const noOp = witness(
      await prepareFlatFracture(coldRecipe, { ...hit, previous: coldState, amount: 0 }, budget),
    );
    expect(noOp.state).toEqual(first.state);
    expect(noOp.brokenBonds).toEqual([]);

    const finish = { ...hit, previous: coldState };
    const result = witness(await prepareFlatFracture(coldRecipe, finish, budget));
    expect(result).toEqual(
      witness(await prepareFlatFracture(recipe, { ...hit, previous: first.state }, budget)),
    );
    expect(result.newlyBroken).toEqual(links.map((edge) => edge.id).sort());
    expect(result.islands.filter((group) => group.pieces.includes(isolated.id))).toEqual([
      expect.objectContaining({
        pieces: [isolated.id],
        parts: isolated.parts,
        massKg: isolated.mass,
        fixedSupports: isolated.supports,
      }),
    ]);
    expect(result.islands.flatMap((group) => group.parts).sort()).toEqual(
      recipe.construction.parts.map((p) => p.id).sort(),
    );
    expect(result.islands.reduce((sum, group) => sum + group.massKg, 0)).toBeCloseTo(
      graph.pieces.reduce((sum, piece) => sum + piece.mass, 0),
      12,
    );
    for (const bond of result.brokenBonds) {
      const actual = recipe.construction.slots.find((slot) => slot.id === bond.cap);
      expect(actual?.appearance).toBe("interior:endGrain");
    }
    const total = witness(
      await prepareFlatFracture(
        coldRecipe,
        {
          ...hit,
          previous: result.state,
          amount: 1,
          target: { kind: "whole" },
        },
        budget,
      ),
    );
    expect(total.islands.length).toBe(graph.pieces.length);
    expect(total.brokenBonds.length).toBe(graph.bonds.length);
    expect(total.newlyBroken.length + result.newlyBroken.length).toBe(graph.bonds.length);
    expect(canonicalJson(first.state)).toBe(baseline);

    await expect(
      prepareFlatFracture(
        coldRecipe,
        { ...finish, owner: parseDurableId("test:sibling", "") },
        budget,
      ),
    ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/previous" });
    await expect(
      prepareFlatFracture(coldRecipe, { ...finish, supports: supports.slice(1) }, budget),
    ).resolves.toEqual({ kind: "Unknown", reason: "IncompleteContext" });
    expect(await prepareFlatFracture(coldRecipe, finish, { work: result.work })).toEqual({
      kind: "Witness",
      value: result,
    });
    expect(await prepareFlatFracture(coldRecipe, finish, { work: result.work - 1 })).toEqual({
      kind: "Unknown",
      reason: "BudgetExceeded",
    });
    // The accepted prepared recipe still binds exact type/member parts but now has changed wear capacity.
    // A matching old local digest is insufficient if the complete asset recipe bytes changed.
    const forged = {
      ...coldRecipe,
      construction: {
        ...coldRecipe.construction,
        fracture: {
          ...local(coldRecipe),
          bonds: local(coldRecipe).bonds.map((b) => ({ ...b, resistance: 2 })),
        },
      },
    };
    await expect(prepareFlatFracture(forged, finish, budget)).rejects.toMatchObject({
      code: "InvalidAsset",
      path: "/recipe/digest",
    });
  },
);

type FixtureEdge = readonly [a: number, b: number, resistance: number];

/** @param masses - Prepared piece masses. @param links - Stable undirected edge declarations.
 * @param declaredSupport - Piece indices that declare boundary interfaces.
 * @param reverse - Permute the nonsemantic descriptor enumeration, including edge endpoints.
 * @returns Sealed opt-in partition recipe; not a built/published physical wall. */
async function partition(
  masses: readonly number[],
  links: readonly FixtureEdge[],
  declaredSupport: readonly number[],
  reverse = false,
): Promise<PreparedAsset> {
  const pin = "a".repeat(64);
  const ids = masses.map((_, i) => key("panel." + String(i)));
  const at = (i: number): LocalId => {
    const id = ids[i];
    if (id === undefined) throw new Error("Invalid fixture endpoint");
    return id;
  };
  const pose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
  const symbol = (value: string) => parseSymbol("test:" + value, "");
  const support = (part: LocalId) => key(part + ".base");
  const supports = declaredSupport.map((i) => ({
    id: support(at(i)),
    part: at(i),
    mode: "requiresSupport" as const,
    contract: symbol("mount"),
    version: 1,
    pose,
    tolerance: 0.002,
    required: false,
    loadNewtons: 5,
  }));
  const pieces = ids.map((id, i) => ({
    id,
    parts: [id],
    mass: masses[i] ?? NaN,
    supports: declaredSupport.includes(i) ? [support(id)] : [],
  }));
  const clip = key("joint.cap");
  const bonds = links.map(([a, b, resistance], i) => ({
    id: key("joint." + String(i)),
    pieces: reverse ? ([at(b), at(a)] as const) : ([at(a), at(b)] as const),
    resistance,
    cap: clip,
  }));
  return sealAssetRecipe({
    provider: symbol("partition"),
    packageDigest: pin,
    catalog: pin,
    dependencyFingerprint: pin,
    recipeVersion: 1,
    construction: {
      schemaVersion: 1,
      bounds: { min: [-1, 0, -1], max: [1, 2, 1] },
      accuracy: "conservative",
      parts: ids.map((id) => ({ id, pose, type: symbol("panel") })),
      slots: [
        {
          id: clip,
          part: at(0),
          substance: symbol("wood"),
          appearance: symbol("cut"),
          optical: { kind: "opaque" },
        },
      ],
      supports,
      attachments: [],
      colliders: [],
      body: { kind: "static" },
      fracture: {
        kind: "local",
        recipe: pin,
        pieces: reverse ? pieces.reverse() : pieces,
        bonds: reverse ? bonds.reverse() : bonds,
      },
      lods: [
        { level: 0, deviation: 0, maxTriangles: 16, maxBytes: 2048, exactParts: ids, ports: [] },
      ],
    },
  });
}

/** @param recipe - Small graph fixture. @param broken - Independently expected failed row indices.
 * @param supports - Fixed ports by piece index. @returns Partition from a cubic closure oracle,
 * not the production worker's traversal or its sparse state. */
function oracle(recipe: PreparedAsset, broken: ReadonlySet<number>, supports: ReadonlySet<number>) {
  const graph = local(recipe);
  const piece = [...graph.pieces].sort((a, b) => (a.id < b.id ? -1 : a.id === b.id ? 0 : 1));
  const n = piece.length;
  const options = new Uint32Array(n);
  const number = (id: LocalId) => Number(id.slice("panel.".length));
  for (let i = 0; i < n; i++) options[i] = 1 << i;
  for (const bond of graph.bonds) {
    if (broken.has(Number(bond.id.slice("joint.".length)))) continue;
    const a = number(bond.pieces[0]),
      b = number(bond.pieces[1]);
    options[a] = (options[a] ?? 0) | (1 << b);
    options[b] = (options[b] ?? 0) | (1 << a);
  }
  for (let waypoint = 0; waypoint < n; waypoint++)
    for (let source = 0; source < n; source++)
      if (((options[source] ?? 0) & (1 << waypoint)) !== 0)
        options[source] = (options[source] ?? 0) | (options[waypoint] ?? 0);
  return [...new Set(options)].map((mask) => {
    const keys = piece.filter((_, i) => (mask & (1 << i)) !== 0);
    return {
      pieces: keys.map((p) => p.id),
      parts: keys.flatMap((p) => p.parts),
      massKg: keys.reduce((mass, p) => mass + p.mass, 0),
      fixedSupports: keys.filter((p) => supports.has(number(p.id))).flatMap((p) => p.supports),
    };
  });
}

it("matches independent reachability and binary-rational wear over varied supports, parallel links, weak and strong bonds", async () => {
  let bits = 12387638;
  const next = () => (bits = (Math.imul(bits, 1664525) + 1013904223) >>> 0) >>> 16;
  for (let seed = 0; seed < 36; seed++) {
    const n = 3 + (next() % 7);
    const masses = Array.from({ length: n }, () => 1 + (next() % 8));
    const link: FixtureEdge[] = [];
    const strength = [0.25, 0.5, 1, 2] as const;
    const supportedPieces = masses.flatMap((_, i) => (next() % 3 ? [] : [i]));
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        const r = strength[next() % strength.length] ?? 1;
        if (next() % 3 !== 0) link.push([a, b, r]);
        if (next() % 7 === 0) link.push([a, b, r * 2]);
      }
    const fixedIndices = new Set(supportedPieces.filter(() => next() % 2));
    const supports = supportedPieces.map((i) => ({
      port: key("panel." + String(i) + ".base"),
      state: fixedIndices.has(i) ? ("fixed" as const) : ("unbound" as const),
    }));
    const [normal, permuted] = await Promise.all([
      partition(masses, link, supportedPieces),
      partition(masses, link, supportedPieces, true),
    ]);
    const expectedWear = new Map<number, number>();
    let before: FlatFractureState | undefined;
    let beforePermuted: FlatFractureState | undefined;
    for (let effect = 0; effect < 3; effect++) {
      const choices = link.map((_, i) => ({
        i,
        bond: key("joint." + String(i)),
        weight: (next() % 3) / 2,
      }));
      const amount = effect === 0 ? 0 : effect === 1 ? 0.5 : 1;
      const whole = effect === 2;
      const broke = new Set<number>();
      for (const { i, weight } of choices) {
        const r = link[i]?.[2] ?? NaN;
        const increment = (amount / r) * (whole ? 1 : weight);
        const cumulative = Math.min(1, (expectedWear.get(i) ?? 0) + increment);
        if (cumulative) expectedWear.set(i, cumulative);
        if (cumulative === 1) broke.add(i);
      }
      const run = (
        recipe: PreparedAsset,
        previous: FlatFractureState | undefined,
        unordered: boolean,
      ) =>
        prepareFlatFracture(
          recipe,
          {
            owner,
            ...(previous === undefined ? {} : { previous }),
            supports: unordered ? [...supports].reverse() : supports,
            amount,
            target: whole
              ? { kind: "whole" }
              : {
                  kind: "local",
                  weights: unordered ? [...choices].reverse() : choices,
                },
          },
          budget,
        );
      const [a, b] = (
        await Promise.all([run(normal, before, false), run(permuted, beforePermuted, true)])
      ).map(witness);
      if (a === undefined || b === undefined) throw new Error("Expected checked variants");
      expect(a.islands).toEqual(oracle(normal, broke, fixedIndices));
      expect(a.islands).toEqual(b.islands);
      expect(a.brokenBonds).toEqual(b.brokenBonds);
      expect(a.newlyBroken).toEqual(b.newlyBroken);
      expect(a.work).toBe(b.work);
      expect(new Map(a.state.wear.map((row) => [Number(row.bond.slice(6)), row.wear]))).toEqual(
        expectedWear,
      );
      before = a.state;
      beforePermuted = b.state;
    }
  }
});

it("does not merge fixed but unrelated pieces, or turn an internally linked cycle into support", async () => {
  const recipe = await partition(
    [1, 2, 3, 4, 5],
    [
      [0, 1, 1],
      [1, 2, 2],
      [2, 3, 2],
      [3, 1, 2],
    ],
    [0, 4],
  );
  const input = {
    owner,
    amount: 1,
    target: { kind: "whole" },
    supports: [0, 4].map((i) => ({ port: key("panel." + String(i) + ".base"), state: "fixed" })),
  } as const satisfies FlatFractureInput;
  const result = witness(await prepareFlatFracture(recipe, input, budget));
  expect(result.islands).toEqual(oracle(recipe, new Set([0]), new Set([0, 4])));
  expect(result.islands.map((group) => group.massKg)).toEqual([1, 9, 5]);
  expect(result.islands.map((group) => group.fixedSupports)).toEqual([
    ["panel.0.base"],
    [],
    ["panel.4.base"],
  ]);
  expect(result.newlyBroken).toEqual(["joint.0"]);
  expect(result.state.wear).toEqual(
    [1, 0.5, 0.5, 0.5].map((wear, i) => ({ bond: "joint." + String(i), wear })),
  );

  const boundary = { ...input, previous: result.state };
  await expect(prepareFlatFracture(recipe, { ...boundary, supports: [] }, budget)).resolves.toEqual(
    { kind: "Unknown", reason: "IncompleteContext" },
  );
  await expect(
    prepareFlatFracture(
      recipe,
      { ...boundary, supports: [...input.supports.slice(0, 1), ...input.supports.slice(0, 1)] },
      budget,
    ),
  ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/supports" });
  await expect(
    prepareFlatFracture(
      recipe,
      {
        ...boundary,
        target: { kind: "local", weights: [{ bond: key("unseen"), weight: 1 }] },
      },
      budget,
    ),
  ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/target/weights" });
  await expect(
    prepareFlatFracture(
      recipe,
      {
        ...boundary,
        previous: { ...result.state, wear: [{ bond: key("joint.0"), wear: 0 }] },
      },
      budget,
    ),
  ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/previous/wear" });
  const { wear, ...truncated } = result.state;
  expect(wear.length).toBeGreaterThan(0);
  await expect(
    prepareFlatFracture(recipe, { ...boundary, previous: truncated as FlatFractureState }, budget),
  ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/previous/wear" });
  const cancelled = new AbortController();
  const waited = prepareFlatFracture(recipe, boundary, budget, { signal: cancelled.signal });
  cancelled.abort();
  expect(await waited).toEqual({ kind: "Unknown", reason: "Cancelled" });
  expect(await prepareFlatFracture(recipe, boundary, budget, { signal: cancelled.signal })).toEqual(
    { kind: "Unknown", reason: "Cancelled" },
  );
  const { digest, ...body } = recipe;
  const noFracture = await sealAssetRecipe({
    ...body,
    construction: { ...body.construction, fracture: { kind: "whole", recipe: digest } },
  });
  expect(await prepareFlatFracture(noFracture, input, budget)).toEqual({
    kind: "Unknown",
    reason: "Unsupported",
  });
});

it("bounds a long sparse graph before producing any island, then resolves one full iterative cut", async () => {
  const count = 900;
  const split = 373;
  const links: FixtureEdge[] = Array.from({ length: count - 1 }, (_, i) => [i, i + 1, 1]);
  const recipe = await partition(Array<number>(count).fill(1), links, [0, count - 1]);
  const input = {
    owner,
    target: { kind: "local", weights: [{ bond: key("joint." + String(split - 1)), weight: 1 }] },
    amount: 1,
    supports: [0, count - 1].map((i) => ({
      port: key("panel." + String(i) + ".base"),
      state: "fixed" as const,
    })),
  } as const satisfies FlatFractureInput;
  expect(await prepareFlatFracture(recipe, input, { work: 4000 })).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
  const enough = witness(await prepareFlatFracture(recipe, input, { work: 16000 }));
  expect(enough.islands.map((group) => group.massKg)).toEqual([split, count - split]);
  // A common ground contact does not restore the separated edge or merge its two islands.
  expect(enough.islands.map((group) => group.fixedSupports)).toEqual([
    ["panel.0.base"],
    ["panel.899.base"],
  ]);
  expect(enough.state.wear).toEqual([{ bond: "joint.372", wear: 1 }]);
});
