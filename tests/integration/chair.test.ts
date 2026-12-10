import { expect, it, vi } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { sealAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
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
import { measureStaticPlacement } from "@scenurgy/generation";
import type { StaticPlacement } from "@scenurgy/generation";
import { WorldJournal } from "@scenurgy/world";
import type { AssetBinding, CheckedProposal, MutationGrant, Proposal } from "@scenurgy/world";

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

it("rejects explicit null before preparing a default chair", async () => {
  const { input, prepare, operation, control } = await fixture();
  // The omitted assignments still select the original coherent family.
  const defaults = await prepare(input);
  expect(defaults.construction.slots.some((slot) => slot.appearance === "interior:oakOil")).toBe(
    true,
  );
  for (const parameter of ["width", "style", "wood"]) {
    await expect(
      operation.prepare({ ...input, params: { [parameter]: null } }, control),
    ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/chair/" + parameter });
  }
});

it("checks transformed floor support on the emitted triangles of the actual chair", async () => {
  const { input, prepare, build } = await fixture();
  const prepared = await prepare(input);
  const built = await build(prepared, 0);
  const { frame } = input;
  const pose = { position: [1, 0, -1], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] } as const;
  const placement: StaticPlacement = {
    frame,
    pose,
    scope: input.scope,
    floor: { frame, height: 0, min: [-2, -2], max: [2, 2] },
  };
  const finish = vi.fn();
  const checked = measureStaticPlacement(prepared, built, placement, {
    observe: () => ({
      child: () => {
        throw new Error("No nested observation expected");
      },
      finish,
    }),
  });
  if (checked.kind !== "Witness") throw new Error("Actual four-foot support was not certified");
  expect(checked.contacts).toHaveLength(4);
  expect(checked.bounds.min[1]).toBeCloseTo(0, 7);
  // A quarter-turn around Y maps asset-local Z to X and +X to -Z.
  // Independently compute extrema via these axis permutations.
  const boxes = built.geometry.map(measured);
  expect(checked.bounds.min[0]).toBeCloseTo(1 + Math.min(...boxes.map((box) => box.min[2])), 7);
  expect(checked.bounds.max[2]).toBeCloseTo(-1 - Math.min(...boxes.map((box) => box.min[0])), 7);
  expect(finish.mock.calls[0]).toMatchObject([
    "ok",
    "Witness",
    { "scenurgy.placement.contacts": 4 },
  ]);
  expect(measureStaticPlacement(prepared, built, { frame, pose, scope: input.scope })).toEqual({
    kind: "Unknown",
    reason: "IncompleteContext",
  });
  expect(measureStaticPlacement(prepared, built, placement, { maxWork: 1 })).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
  const cancelled = new AbortController();
  cancelled.abort();
  expect(() =>
    measureStaticPlacement(prepared, built, placement, { signal: cancelled.signal }),
  ).toThrow(DOMException);
  expect(
    measureStaticPlacement(prepared, built, {
      ...placement,
      scope: { min: [0, 0, -2], max: [1, 2, 0] },
    }),
  ).toEqual({ kind: "RejectedAssignment", reason: "OutsideScope" });
  const { digest: originalDigest, ...recipe } = prepared;
  // A forged contact lies on the floor plane but away from the triangles
  // of its own leg. Keep the altered recipe self-consistent so descriptor
  // validation cannot satisfy the independent measurement by itself.
  const shiftedContact = await sealAssetRecipe({
    ...recipe,
    construction: {
      ...recipe.construction,
      supports: recipe.construction.supports.map((port, index) =>
        index === 0
          ? { ...port, pose: { ...port.pose, position: [0.18, port.pose.position[1], 0] as const } }
          : port,
      ),
    },
  });
  expect(shiftedContact.digest).not.toBe(originalDigest);
  expect(
    measureStaticPlacement(shiftedContact, { ...built, recipe: shiftedContact.digest }, placement),
  ).toEqual({
    kind: "RejectedAssignment",
    reason: "MissingContact",
  });
  const far = await build(prepared, 1);
  expect(measureStaticPlacement(prepared, far, placement)).toEqual({
    kind: "Unknown",
    reason: "IncompleteContext",
  });
});

it("detects a solid crossing a small floor footprint even when all emitted vertices miss it", async () => {
  const { input, prepare, build } = await fixture();
  const prepared = await prepare(input);
  const { digest: originalDigest, ...recipe } = prepared;
  // The negative geometry fixture asks for containment and exclusion
  // without independently required support. The seat projects across
  // a small square at its center while the legs miss the square.
  const uncheckedPorts = await sealAssetRecipe({
    ...recipe,
    construction: {
      ...recipe.construction,
      supports: recipe.construction.supports.map((port) => ({ ...port, required: false })),
    },
  });
  expect(uncheckedPorts.digest).not.toBe(originalDigest);
  const built = { ...(await build(prepared, 0)), recipe: uncheckedPorts.digest };
  const floor = {
    frame: input.frame,
    height: 0,
    min: [-0.015, -0.015],
    max: [0.015, 0.015],
  } as const;
  for (const batch of built.geometry) {
    for (let i = 0; i < batch.positions.length; i += 3) {
      expect(
        Math.abs(batch.positions[i] ?? NaN) > 0.015 ||
          Math.abs(batch.positions[i + 2] ?? NaN) > 0.015,
      ).toBe(true);
    }
  }
  const placement = {
    frame: input.frame,
    pose: { position: [0, -0.425, 0], rotation: [0, 0, 0, 1] },
    scope: { min: [-1, -1, -1], max: [1, 2, 1] },
    floor,
  } as const;
  expect(measureStaticPlacement(uncheckedPorts, built, placement)).toEqual({
    kind: "RejectedAssignment",
    reason: "FloorPenetration",
  });
  expect(
    measureStaticPlacement(uncheckedPorts, built, {
      ...placement,
      floor: { ...floor, min: [0.6, 0.6], max: [0.7, 0.7] },
    }),
  ).toMatchObject({ kind: "Witness", contacts: [] });
});

it("publishes and recovers an exact pinned chair recipe atomically with its owner", async () => {
  const { input, prepare, build } = await fixture();
  const prepared = await prepare({ ...input, params: { style: "upholstered", wood: "walnut" } });
  const { world, timeline, writerEpoch } = input.token;
  const owner = id("fixture:halls-chair");
  const genesis = {
    world,
    timeline,
    writerEpoch,
    catalog: input.catalog,
    seed: input.seed,
    revision: 0,
    nextSequence: 1,
  };
  const checked = vi.fn();
  const journal = new WorldJournal(genesis, {
    instrumentation: {
      start: (phase) => ({
        finish: (...result) => {
          checked(phase, ...result);
        },
      }),
    },
  });
  const grant: MutationGrant = {
    world,
    timeline,
    continuity: id("fixture:story"),
    genesisTypes: ["interior:Chair"],
    subjectGenesis: [],
    destroyIds: [],
    roles: ["seat"],
    assetBindings: [
      {
        owner,
        frame: input.frame,
        provider: prepared.provider,
        packageDigest: prepared.packageDigest,
      },
    ],
  };
  const pose = { position: [1, 0, -2], rotation: [0, 1, 0, 0] } as const;
  const binding = {
    schemaVersion: 1,
    owner,
    frame: input.frame,
    pose,
    recipe: prepared,
  } satisfies AssetBinding;
  const proposal: Proposal = {
    // A construction can reference genesis in the same batch regardless of
    // event ordering. No subsystem may see the new entity before its asset.
    events: [
      { kind: "Asset.Bind", binding },
      { kind: "Entity.Genesis", entity: { id: owner, types: ["interior:Chair"] } },
    ],
    bindings: { seat: owner },
  };
  const intent = {
    world,
    timeline,
    catalog: genesis.catalog,
    commandId: id("fixture:chair-command"),
    hash: await canonicalHash({ owner, pose }),
  };
  const noGrant = journal.begin(
    { ...intent, commandId: id("fixture:unauthorized-chair") },
    { ...grant, assetBindings: [] },
  );
  if (noGrant.kind !== "Attempt") throw new Error("Expected scoped attempt");
  await expect(journal.prepare(noGrant.attempt, proposal, () => true)).rejects.toMatchObject({
    code: "Unauthorized",
  });
  const attempt = journal.begin(intent, grant);
  if (attempt.kind !== "Attempt") throw new Error("Expected fresh chair work");
  const snapshot = journal.read();

  const verify = vi.fn(async ({ after }: CheckedProposal) => {
    const accepted = after.asset(owner);
    if (accepted === undefined || after.entity(owner)?.status !== "live") return false;
    expect(accepted.pose).toEqual(pose);
    const reconstructed = validatePreparedAsset(accepted.recipe);
    const level = await build(reconstructed, 0);
    const lowest = Math.min(...level.geometry.map((mesh) => measured(mesh).min[1]));
    const evidence = measureStaticPlacement(reconstructed, level, {
      frame: accepted.frame,
      pose: accepted.pose,
      scope: { min: [-3, 0, -3], max: [3, 2, 3] },
      floor: { frame: accepted.frame, height: 0, min: [-3, -3], max: [3, 3] },
    });
    // Half-turn about up preserves heights. Check the actual emitted bottom
    // meets the fixture floor after placement at the accepted height.
    return (
      evidence.kind === "Witness" &&
      evidence.contacts.length === 4 &&
      Math.abs(lowest + accepted.pose.position[1]) <= 1e-7
    );
  });
  // Corrupted native fields preserve the common envelope and package pin but
  // must fail before consulting the trusted joint verifier.
  const badRecipe = { ...prepared, tamperedNativeField: true };
  await expect(
    journal.prepare(
      attempt.attempt,
      {
        ...proposal,
        events: [
          { kind: "Asset.Bind", binding: { ...binding, recipe: badRecipe } },
          ...proposal.events.slice(1),
        ],
      },
      verify,
    ),
  ).rejects.toMatchObject({ code: "InvalidProposal", message: "Asset recipe digest mismatch" });
  expect(verify).not.toHaveBeenCalled();
  const handle = await journal.prepare(attempt.attempt, proposal, verify);
  expect(journal.read()).toBe(snapshot);
  expect(snapshot.entity(owner)).toBeUndefined();
  expect(snapshot.asset(owner)).toBeUndefined();

  journal.commit(handle);
  const accepted = journal.read().asset(owner);
  expect(journal.head()).toMatchObject({ revision: 1, nextSequence: 3, commandCursor: 1 });
  expect(accepted).toEqual(binding);
  expect(Object.isFrozen(accepted?.recipe.construction)).toBe(true);
  expect(journal.begin(intent, grant)).toMatchObject({
    kind: "Duplicate",
    outcome: { bindings: { seat: owner } },
  });
  expect(verify).toHaveBeenCalledOnce();
  expect(checked).toHaveBeenCalledWith("world.asset.check", "ok", "Checked", {
    "scenurgy.world.asset_bindings": 1,
    "scenurgy.world.revision": 0,
  });
  const restored = WorldJournal.recover(
    genesis,
    structuredClone({
      head: journal.head(),
      batches: journal.batches(undefined, 10),
      receipts: journal.commandReceipts(undefined, 10),
    }),
  );
  const restoredBinding = restored.read().asset(owner);
  if (restoredBinding === undefined) throw new Error("Historical construction was lost");
  const restoredRecipe = validatePreparedAsset(restoredBinding.recipe);
  expect(restoredBinding).toEqual(accepted);
  // A new registry/provider instance rebuilds from retained native data.
  // Recovery itself never re-runs the command or effect.
  const cold = await fixture();
  expect(await cold.build(restoredRecipe, 1)).toEqual(await build(prepared, 1));
  expect(verify).toHaveBeenCalledOnce();
  const repeat = restored.begin({ ...intent, commandId: id("fixture:replace-chair") }, grant);
  if (repeat.kind !== "Attempt") throw new Error("Expected a new command");
  await expect(
    restored.prepare(
      repeat.attempt,
      {
        ...proposal,
        events: [{ kind: "Asset.Bind", binding }],
      },
      () => true,
    ),
  ).rejects.toMatchObject({ code: "InvalidProposal", message: /unbound live owner/ });
});
