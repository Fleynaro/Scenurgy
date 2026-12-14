import { expect, it } from "vitest";
import { AssetRegistry, NoProvider } from "@scenurgy/asset-runtime";
import {
  canonicalAssetRecipe,
  decodeAssetRecipeRecord,
  validatePreparedAsset,
  composePoses,
  type LocalPose,
  type PreparedAsset,
  type ProviderData,
} from "@scenurgy/asset-sdk";
import { canonicalHash, parseWorldSeed } from "@scenurgy/contracts";
import { legacyBuildingsManifest1_1, linkCommercial } from "@scenurgy/buildings-pack";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { fixture as district, budget, scope } from "./apartment-fixture";
import { draws, triangleCount, axisHit, geometryDigest } from "./starship-probes";

const output = "buildings:CommercialBuilding",
  id = "buildings:commercial";
/** @returns A real catalog in an unrelated district. Link the same pin twice to
 * compare a detached worker operation against an explicitly installed registry. */
async function fixture() {
  const { catalog, pin, input: job, control } = await district();
  const host = new AssetRegistry(catalog, [linkCommercial(pin)]);
  const worker = await linkWorkerAssetRegistry(catalog, control.signal);
  const input = { ...job, feature: "district/courts/east" };
  const op = host.open(output, id, scope);
  /** @param params - Untrusted sparse construction pins. @param seed - World seed.
   * @returns Only validated reference recipes. Unexpected fallbacks fail this test. */
  async function prepare(params: ProviderData, seed = 6521) {
    const r = await op.prepare({ ...input, params, seed: parseWorldSeed(seed) }, control);
    if (r.kind !== "Witness") throw Error(JSON.stringify(r));
    return r.value;
  }
  /** @param prepared - Restored reference recipe. @param level - Requested detail.
   * @param registry - Independently linked worker or the preparing registry.
   * @returns SDK validated indexed geometry with all ranges bound. */
  async function build(prepared: PreparedAsset, level: number, registry = worker) {
    const result = await registry
      .open(output, id, scope)
      .build({ prepared, level, budget, token: input.token }, control);
    if (result.kind !== "Witness") throw Error(JSON.stringify(result));
    return result.value;
  }
  return { pin, catalog, host, worker, op, input, control, prepare, build };
}

it("picks commercial storefronts and checks the public threshold at every level", async () => {
  const { catalog, worker, host, prepare, build } = await fixture();
  expect(() => host.open("buildings:House", id, scope)).toThrow(NoProvider);
  expect(worker.discover(output, scope)).toMatchObject([
    { availability: "Linked", symbol: { id } },
  ]);
  const pins = {
    purpose: "mall",
    floors: 3,
    interior: true,
    atrium: true,
    curtainWall: 0.2,
    plan: "paired",
    roof: "flat",
    storefront: 1,
    doorWidth: 2.6,
    abandonment: 0,
  };
  const recipe = await prepare(pins);
  const restored = validatePreparedAsset(
    decodeAssetRecipeRecord(JSON.parse(canonicalAssetRecipe(recipe))),
  );
  expect((await prepare(pins)).digest).toEqual(recipe.digest);
  const c = restored.construction;
  const parts = new Map(c.parts.map((p) => [String(p.id), p]));
  /** @param key - Semantic part key. @returns Site-frame pose resolved without a production layout helper. */
  function at(key: string): LocalPose {
    const part = parts.get(key);
    if (!part) throw Error("Missing commercial part " + key);
    return part.parent ? composePoses(at(part.parent), part.pose) : part.pose;
  }
  for (const type of new Set(c.parts.map((p) => p.type)))
    expect(catalog.resolve(type, "type", scope, "").id).toBe(type);
  const entry = c.attachments[0];
  if (!entry) throw Error("Missing threshold");
  const [x, , z] = entry.pose.position;
  expect(c.supports[0]?.loadNewtons).toBeGreaterThan(0);
  expect(entry.clearance?.min[0]).toBeCloseTo(-1.3);
  const pane = c.parts.find((p) => {
    if (p.type !== "buildings:WindowPane") return false;
    const [px, y, pz] = at(p.id).position;
    return y > 0 && y < 3 && px > x + 4 && pz > z - 0.26;
  });
  if (!pane) throw Error("Missing display pane");
  expect(c.slots.find((s) => s.part === pane.id)?.optical.kind).toBe("transmissive");
  expect(c.colliders.some((s) => s.part === pane.id)).toBe(true);
  const [u, y] = at(pane.id).position;
  let previous = Infinity;
  for (const level of [0, 1, 2]) {
    const built = await build(restored, level),
      view = draws(restored, built);
    const count = triangleCount(built);
    expect(count).toBeLessThan(previous);
    previous = count;
    expect(count).toBe(c.lods[level]?.maxTriangles);
    expect(geometryDigest(built)).toEqual(geometryDigest(await build(recipe, level, host)));
    // Offset from the centre of the selected pane so a primary mullion
    // cannot mask its first hit. Reject a false pass through an empty mesh.
    const hits = [-0.23, 0.17, 0.33].map((dx) => axisHit(view, u + dx, y + 0.21, 2, 1)?.part);
    expect(hits).toContain(pane.id);
    const door = axisHit(view, x + 0.27, 1.43, 2, 1);
    expect(door).toBeDefined();
    expect(door?.height ?? Infinity).toBeLessThan(z - 0.26);
    expect(view.some((s) => parts.get(s.part)?.type === "buildings:StairTread")).toBe(!level);
  }
  const sealed = await prepare({ ...pins, interior: false });
  expect(sealed.construction.attachments).toHaveLength(0);
  const blocker = axisHit(draws(sealed, await build(sealed, 0)), x + 0.27, 1.43, 2, 1);
  expect(sealed.construction.parts.find((p) => p.id === blocker?.part)?.type).toBe(
    "buildings:DoorLeaf",
  );
}, 60000);

it("keeps the 1.1 pin and distinguishes site rejection, job cancellation and exhausted budgets", async () => {
  expect(await canonicalHash(legacyBuildingsManifest1_1)).toBe(
    "4ff81b2d7ba35408672e43bc5f205c693369302228843d09fb1f92c5886c9778",
  );
  const { op, pin, input, control, prepare, build } = await fixture();
  expect(() => linkCommercial({ ...pin, version: "1.1.0" })).toThrow();
  await expect(op.prepare({ ...input, params: { interior: 1 } }, control)).rejects.toMatchObject({
    code: "InvalidAsset",
  });
  await expect(
    op.prepare({ ...input, scope: { min: [-1, -1, -1], max: [1, 1, 1] } }, control),
  ).resolves.toMatchObject({ kind: "RejectedAssignment" });
  await expect(op.prepare(input, { signal: AbortSignal.abort() })).rejects.toMatchObject({
    name: "AbortError",
  });
  const exhausted = { kind: "Unknown", reason: "BudgetExceeded" };
  await expect(
    op.prepare({ ...input, params: { towers: 5, floors: 120 } }, control),
  ).resolves.toMatchObject(exhausted);
  const controls = { floors: 2, interior: false, abandonment: 0.7 };
  const prepared = await prepare(controls);
  const request = { prepared, budget, level: 0, token: input.token };
  await expect(
    op.build({ ...request, budget: { ...budget, bytes: 10 } }, control),
  ).resolves.toMatchObject(exhausted);
  await expect(op.build({ ...request, level: 5 }, control)).resolves.toMatchObject({
    reason: "Unsupported",
  });
  expect(geometryDigest(await build(prepared, 0))).not.toEqual(
    geometryDigest(await build(await prepare(controls, 9821), 0)),
  );
  await expect(build({ ...prepared, variation: -1 } as PreparedAsset, 0)).rejects.toMatchObject({
    code: "InvalidAsset",
  });
}, 60000);
