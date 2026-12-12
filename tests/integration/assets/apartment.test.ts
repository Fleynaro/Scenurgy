import { expect, it } from "vitest";
import { AssetRegistry, NoProvider } from "@scenurgy/asset-runtime";
import {
  canonicalAssetRecipe,
  decodeAssetRecipeRecord,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import { linkApartment } from "@scenurgy/buildings-pack";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { budget, fixture, scope } from "./apartment-fixture";
import { draws, geometryDigest, triangleCount } from "./starship-probes";

const output = "buildings:ApartmentBuilding";
const provider = "buildings:apartments";

it("replays a mixed occupied tower in a fresh installed worker without any gallery state", async () => {
  const { catalog, registry, pin, prepare, build, input, control } = await fixture();
  const worker = await linkWorkerAssetRegistry(catalog, control.signal);
  for (const host of [registry, worker]) {
    expect(host.discover(output, scope)).toMatchObject([
      { availability: "Linked", symbol: { id: provider, outputs: [output] } },
    ]);
    expect(() => host.open("buildings:House", provider, scope)).toThrow(NoProvider);
  }
  expect(() => linkApartment({ ...pin, version: "1.0.0" })).toThrow();
  expect(
    () => new AssetRegistry(catalog, [linkApartment({ ...pin, digest: "0".repeat(64) })]),
  ).toThrow();
  const pins = {
    floors: 3,
    twist: 27,
    panel: 0.73,
    gothic: 0.69,
    scifi: 0.41,
    abandonment: 0.35,
    roomsPerApartment: 3,
    interior: true,
  };
  const prepared = await prepare(pins);
  expect(prepared).toMatchObject({ provider, packageDigest: pin.digest, parameters: pins });
  expect((await prepare(pins)).digest).toBe(prepared.digest);
  const restored = validatePreparedAsset(
    decodeAssetRecipeRecord(JSON.parse(canonicalAssetRecipe(prepared))),
  );
  const { parts, slots, attachments, colliders } = restored.construction;
  const names = new Map(parts.map((p) => [String(p.id), p.type]));
  for (const type of new Set(names.values()))
    expect(catalog.resolve(type, "type", scope, "").id).toBe(type);
  expect(parts.filter((p) => p.type === "buildings:Room")).toHaveLength(36);
  expect(attachments).toHaveLength(1);
  expect(colliders.length).toBeGreaterThan(100);
  expect(slots.some((s) => s.optical.kind === "transmissive")).toBe(true);
  const op = worker.open(output, provider, scope);
  let previous = Infinity;
  for (const level of [0, 1, 2]) {
    const current = await build(prepared, level);
    const actual = await op.build(
      { prepared: restored, level, budget, token: input.token },
      control,
    );
    if (actual.kind !== "Witness") throw Error("Reconstruction failed " + JSON.stringify(actual));
    expect(geometryDigest(actual.value)).toBe(geometryDigest(current));
    expect(triangleCount(current)).toBeLessThan(previous);
    previous = triangleCount(current);
    const visible = new Set<string | undefined>(
      draws(restored, current).map((s) => names.get(s.part)),
    );
    expect(visible.has("buildings:StairTread")).toBe(level === 0);
    if (!level)
      expect(geometryDigest(await build(await prepare(pins, 6522), 0))).not.toBe(
        geometryDigest(current),
      );
  }
  const tampered = { ...restored, variation: -1 };
  await expect(build(tampered, 0)).rejects.toMatchObject({
    code: "InvalidAsset",
  });
}, 60000);

it("round-trips large residential envelopes and checks geometry for both small and tall plans", async () => {
  const { prepare, build } = await fixture();
  // Exercise real payloads above the ordinary authoring limit. A complete occupied
  // building spends much of its envelope on colliders, a tall shell on facade records.
  for (const pins of [
    { floors: 8, panel: 1, interior: true },
    { floors: 100, interior: false },
  ]) {
    const json = canonicalAssetRecipe(await prepare(pins));
    expect(json.length).toBeGreaterThan(1024 * 1024);
    const recipe = validatePreparedAsset(decodeAssetRecipeRecord(JSON.parse(json)));
    expect(recipe.construction.parts.filter((p) => p.type === "buildings:Storey")).toHaveLength(
      pins.floors,
    );
    expect(recipe.construction.parts.some((p) => p.type === "buildings:Room")).toBe(pins.interior);
    for (const level of [0, 1, 2]) {
      const built = await build(recipe, level);
      expect(triangleCount(built)).toBe(recipe.construction.lods[level]?.maxTriangles);
      expect(built.geometry.length).toBeLessThanOrEqual(19);
    }
  }
}, 60000);

it("separates invalid pins, rejected sites, cancellation and actual resource exhaustion", async () => {
  const { operation, input, control, prepare } = await fixture();
  for (const params of [
    { floors: 0 },
    { interior: 1 },
    { lod: "mid" },
    { cutaway: 2 },
    { taper: 2 },
  ]) {
    await expect(operation.prepare({ ...input, params }, control)).rejects.toMatchObject({
      code: "InvalidAsset",
    });
  }
  await expect(
    operation.prepare({ ...input, scope: { min: [-2, -1, -2], max: [2, 8, 2] } }, control),
  ).resolves.toMatchObject({ kind: "RejectedAssignment" });
  const exhausted = { kind: "Unknown", reason: "BudgetExceeded" };
  await expect(
    operation.prepare({ ...input, params: { floors: 100, interior: true } }, control),
  ).resolves.toMatchObject(exhausted);
  const prepared = await prepare({ floors: 2, interior: false });
  const request = { prepared, level: 0, budget, token: input.token };
  for (const key of ["triangles", "bytes", "work"]) {
    const limited = { ...budget, [key]: 0 };
    await expect(operation.prepare({ ...input, budget: limited }, control)).resolves.toMatchObject(
      exhausted,
    );
    await expect(operation.build({ ...request, budget: limited }, control)).resolves.toMatchObject(
      exhausted,
    );
  }
  await expect(operation.build({ ...request, level: 3 }, control)).resolves.toMatchObject({
    kind: "Unknown",
    reason: "Unsupported",
  });
  const cancelled = { signal: AbortSignal.abort() };
  await expect(operation.prepare(input, cancelled)).rejects.toMatchObject({ name: "AbortError" });
  await expect(operation.build(request, cancelled)).rejects.toMatchObject({ name: "AbortError" });
}, 30000);
