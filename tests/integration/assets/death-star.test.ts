import { expect, it } from "vitest";
import { rotateVector, sealAssetRecipe } from "@scenurgy/asset-sdk";
import type { BuiltAsset, PreparedAsset, ProviderData } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import {
  deathStarDefaults,
  deathStarDesign,
  decodeDeathStarParameters,
  decodeDeathStarRecipe,
  starWarsManifest,
  starWarsSetting,
} from "@scenurgy/star-wars-pack";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { loadWorkerCatalog } from "../../../apps/client/assets/committed/worker-catalog";
import {
  axisHit,
  budget,
  draws,
  extents,
  geometryDigest,
  triangleCount,
  witness,
} from "./starship-probes";

const levels = [0, 1, 2] as const;
const operationId = "star-wars:deathStarStation";

/** @returns A fresh worker registry, its station operation and bounded requests in metres. */
async function station() {
  const control = { signal: new AbortController().signal };
  const { namespace, version } = starWarsManifest;
  const pin = { namespace, version, digest: await canonicalHash(starWarsManifest) };
  const catalog = await loadWorkerCatalog(
    [{ pin, text: canonicalJson(starWarsManifest) }],
    control.signal,
  );
  const registry = await linkWorkerAssetRegistry(catalog, control.signal);
  const operation = registry.open("battle station", operationId, { setting: starWarsSetting });
  const frame = parseDurableId("fixture:orbit", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("root", ""),
    job: parseLocalId("station", ""),
  };
  const input = {
    frame,
    token,
    budget,
    params: {},
    catalog: catalog.lock,
    seed: parseWorldSeed(1729),
    feature: "orbit/station",
    scope: { min: [-150000, -150000, -150000], max: [150000, 150000, 150000] } as const,
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
  };
  /** @param params - Sparse assignments. @param seed - Surface variation seed. @returns Sealed recipe. */
  async function prepare(params: ProviderData = {}, seed = 1729) {
    return witness(
      await operation.prepare({ ...input, params, seed: parseWorldSeed(seed) }, control),
    );
  }
  /** @param prepared - Detached station recipe. @param level - Requested LOD. @returns SDK-checked meshes. */
  async function build(prepared: PreparedAsset, level: number) {
    return witness(await operation.build({ prepared, level, token, budget }, control));
  }
  return { operation, input, control, prepare, build };
}

/**
 * Rotate a copy of the positions so the existing axial ray oracle can look down an
 * oblique direction. Work in radii to compare signed depths across physical scales.
 * @param recipe - Semantic ownership of the original triangle ranges.
 * @param asset - Actual indexed batches. Their original buffers stay untouched.
 * @param radius - Requested station radius in metres.
 * @param yaw - Azimuth in radians from +Z toward +X.
 * @param pitch - Elevation in radians above the equator.
 * @returns Surface ranges in the probe frame with the observer at positive Z.
 */
function view(recipe: PreparedAsset, asset: BuiltAsset, radius: number, yaw: number, pitch = 0) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  const geometry = asset.geometry.map((mesh) => {
    const positions = mesh.positions.slice();
    for (let i = 0; i < positions.length; i += 3) {
      const x = (positions[i] ?? NaN) / radius;
      const y = (positions[i + 1] ?? NaN) / radius;
      const z = (positions[i + 2] ?? NaN) / radius;
      const horizontal = s * x + c * z;
      positions[i] = c * x - s * z;
      positions[i + 1] = cp * y - sp * horizontal;
      positions[i + 2] = sp * y + cp * horizontal;
    }
    return { ...mesh, positions };
  });
  return draws(recipe, { ...asset, geometry });
}

/**
 * @param recipe - Coarse station contacts in a common local frame.
 * @param point - Station-local test point in metres.
 * @returns Whether any emitted solid actually occupies the point.
 */
function occupied(recipe: PreparedAsset, point: Vec3) {
  return recipe.construction.colliders.some((c) => {
    if (c.response !== "solid") return false;
    const [x, y, z] = c.pose.position;
    const offset: Vec3 = [point[0] - x, point[1] - y, point[2] - z];
    if (c.shape.kind === "sphere") return Math.hypot(...offset) <= c.shape.radius;
    if (c.shape.kind !== "box") throw Error("Unsupported station contact");
    // The stock runs are aligned to the cut, oblique to station X and Z.
    const [a, b, d, w] = c.pose.rotation;
    const local = rotateVector(offset, [-a, -b, -d, w]);
    return c.shape.size.every((size, i) => Math.abs(local[i] ?? Infinity) <= size / 2);
  });
}

it("Death Star scale and detail levels", async () => {
  const { prepare, build } = await station();
  // Cover every whole percentage of each independent slider without building
  // the full mesh for every permutation. 47 is coprime to the 101 settings.
  for (let i = 0; i <= 100; i++) {
    const params = {
      diameter: 80000 + ((i * 12479) % 160001),
      dishHeight: (47 * i) % 101,
      incompleteness: i,
      runningLights: i % 2 === 0,
    };
    expect(decodeDeathStarParameters(params)).toEqual({ ...params, design: deathStarDesign });
  }
  for (const [diameter, incompleteness, dishHeight, seed] of [
    [80000, 0, 0, 1729],
    [132743, 37, 62, 911],
    [240000, 100, 100, 2603],
  ] as const) {
    const recipe = await prepare({ diameter, incompleteness, dishHeight }, seed);
    const parts = new Set(["hull", "trench", "dish"]);
    if (incompleteness) parts.add("framework");
    expect(new Set(recipe.construction.parts.map((p) => p.id))).toEqual(parts);
    expect(recipe.construction.lods.map((lod) => lod.level)).toEqual(levels);
    const dock = recipe.construction.attachments.find((port) => port.id === "dock");
    if (dock?.part !== "trench") throw Error("Missing equatorial dock");
    const [x, y, z] = dock.pose.position;
    // The dock sits on the floor. The remaining approach to the lip must be clear.
    const approach = (0.99 * diameter) / (2 * Math.hypot(x, y, z));
    expect(occupied(recipe, [x * approach, y * approach, z * approach])).toBe(false);
    let previous = Infinity;
    for (const level of levels) {
      const asset = await build(recipe, level);
      const surfaces = draws(recipe, asset);
      const context = JSON.stringify({ diameter, incompleteness, dishHeight, seed, level });
      expect(new Set(surfaces.map((d) => d.part)), context).toEqual(parts);
      // The poles survive the construction cut. Half-metres over this range
      // are exactly representable in Float32, including the odd diameter.
      const [south, north] = extents(
        surfaces.filter((d) => d.part === "hull"),
        1,
      );
      expect([south, north], context).toEqual([-diameter / 2, diameter / 2]);
      const berth = axisHit(surfaces, x, y, 2, 1);
      expect(berth?.part, context).toBe(dock.part);
      expect(Math.abs((berth?.height ?? Infinity) - z), context).toBeLessThanOrEqual(
        dock.tolerance,
      );
      expect(recipe.construction.lods[level]?.ports).toContain(dock.id);
      for (const side of [-1, 1] as const) {
        const hit = axisHit(surfaces, 0.023 * diameter, 0, 2, side);
        const lip = axisHit(surfaces, 0.023 * diameter, 0.012 * diameter, 2, side);
        if (hit?.part !== "trench" || lip?.part !== "trench")
          throw Error("Missing equatorial belt " + context);
        expect(hit.height * side, context).toBeGreaterThan(0.45 * diameter);
        // A dark flat stripe would lack the recessed floor between the two lips.
        expect((lip.height - hit.height) * side, context).toBeGreaterThan(0.005 * diameter);
      }
      const count = triangleCount(asset);
      expect(count, context).toBeLessThanOrEqual(budget.triangles);
      expect(count, context).toBeLessThan(previous);
      previous = count;
      // Count entire transferable allocations once, including unused view capacity.
      const buffers = new Set(
        asset.geometry.flatMap((m) => [
          m.positions.buffer,
          m.normals.buffer,
          m.indices.buffer,
          ...(m.mapping.kind === "uv0" ? [m.mapping.uv.buffer] : []),
        ]),
      );
      const bytes = [...buffers].reduce((sum, buffer) => sum + buffer.byteLength, 0);
      expect(bytes, context).toBeLessThanOrEqual(budget.bytes);
    }
  }
}, 15000);

it("Death Star progressive construction", async () => {
  const { prepare, build } = await station();
  const previous = new Map<number, Set<string>>();
  for (const incompleteness of [0, 1, 40, 75, 100]) {
    const recipe = await prepare({ incompleteness });
    for (const level of levels) {
      const faces = view(recipe, await build(recipe, level), 80000, 2.16);
      const armour = faces.filter((d) => d.part === "hull");
      const missing = new Set<string>();
      let exposed = 0;
      // The central strip on the opposite hemisphere must stay armoured.
      // Sweep towards the limb on the side away from the dish. A negative
      // hit through an opening cannot count as near-side armour.
      for (const y of [-0.64, -0.49, -0.4, -0.17, 0.19, 0.45, 0.58]) {
        const far = axisHit(armour, 0.017, y, 2, -1);
        expect(far?.height).toBeLessThan(-0.65);
        for (let column = 0; column <= 8; column++) {
          const x = Math.sqrt(1 - y * y) * Math.sin(0.04 + 0.15 * column);
          if ((axisHit(armour, x, y, 2, 1)?.height ?? 0) > 0) continue;
          missing.add([x, y].join("/"));
          const hit = axisHit(faces, x, y, 2, 1);
          if (hit?.part === "framework" && hit.height > 0) exposed++;
        }
      }
      const context = JSON.stringify({ level, incompleteness });
      if (incompleteness === 0 || incompleteness === 100) {
        // The coarse stock may approximate individual trusses, but it must
        // not fill the entire lower bay or empty the opposite side.
        for (const side of [-1, 1] as const) {
          const expected = side < 0 || incompleteness === 0;
          const depth = 0.8 * side * 80000;
          const point: Vec3 = [Math.sin(2.16) * depth, -0.32 * 80000, Math.cos(2.16) * depth];
          expect(occupied(recipe, point), context).toBe(expected);
          const hit = axisHit(faces, 0, -0.32, 2, side);
          expect((hit?.height ?? 0) * side > 0.8, context).toBe(expected);
        }
      }
      const earlier = previous.get(level);
      if (!earlier) expect(missing.size, context).toBe(0);
      else {
        expect(missing.size, context).toBeGreaterThan(earlier.size);
        expect(
          [...earlier].filter((site) => !missing.has(site)),
          context,
        ).toEqual([]);
        expect(exposed, context).toBeGreaterThan(0);
      }
      previous.set(level, missing);
    }
  }
}, 15000);

it("Death Star dish travel", async () => {
  const { prepare, build } = await station();
  const diameter = 132743;
  const baseline: number[][] = [];
  for (const [incompleteness, dishHeight] of [
    [0, 0],
    [0, 100],
    [67, 43],
    [100, 0],
    [100, 100],
  ] as const) {
    const recipe = await prepare({ diameter, incompleteness, dishHeight });
    const boss = recipe.construction.colliders.find((c) => c.id === "boss");
    if (boss?.response !== "solid" || boss.shape.kind !== "sphere" || boss.part !== "dish")
      throw Error("Missing central dish contact");
    const front = Math.hypot(...boss.pose.position) + boss.shape.radius;
    if (dishHeight === 0) {
      // Even a correct hub proxy can be buried under unrelated hull stock.
      const distance = (0.95 * diameter) / 2;
      const horizontal = Math.cos(0.57) * distance;
      expect(
        occupied(recipe, [
          Math.sin(0.405) * horizontal,
          Math.sin(0.57) * distance,
          Math.cos(0.405) * horizontal,
        ]),
      ).toBe(false);
    }
    for (const level of levels) {
      const faces = view(recipe, await build(recipe, level), diameter / 2, 0.405, 0.57);
      const context = JSON.stringify({ level, incompleteness, dishHeight });
      const hub = axisHit(faces, 0.004, 0.005, 2, 1);
      expect(hub?.part, context).toBe("dish");
      expect(hub?.height, context).toBeCloseTo(front / (diameter / 2), 5);
      // Probe the actual first hit, including hull triangles that would hide
      // a bowl placed inside an uncut sphere. Avoid radial seams and the hub.
      const depths = [0.075, -0.17, 0.28].map((x) => {
        const hit = axisHit(faces, x, 0.013, 2, 1);
        if (hit?.part !== "dish") throw Error("Occluded dish at " + String(x) + " " + context);
        return hit.height;
      });
      expect((depths[2] ?? 0) - (depths[0] ?? 0), context).toBeGreaterThan(0.03);
      if (dishHeight === 0) expect(depths[0], context).toBeLessThan(0.9);
      if (dishHeight === 100) expect(depths[0], context).toBeGreaterThan(1);
      const seated = (baseline[level] ??= depths);
      for (const [i, depth] of depths.entries()) {
        // Allow 5e-6 radii for Float32 reprojection and ray interpolation.
        expect(depth - (seated[i] ?? NaN), context).toBeCloseTo((0.16 * dishHeight) / 100, 5);
      }
    }
  }
}, 15000);

it("Death Star admission and resource limits", async () => {
  const { operation, input, control, prepare } = await station();
  const prepared = await prepare();
  const request = { prepared, level: 0, token: input.token, budget };
  const invalid: ProviderData[] = [
    null,
    [],
    { diameter: 79999 },
    { diameter: 240001 },
    { diameter: 120000.5 },
    { diameter: "160000" },
    { incompleteness: -1 },
    { incompleteness: 101 },
    { incompleteness: 9.5 },
    { dishHeight: -1 },
    { dishHeight: 101 },
    { dishHeight: 70.25 },
    { runningLights: 0 },
    { runningLights: null },
    { design: "star-wars:venator-v1" },
    { panelDensity: 85 },
  ];
  for (const params of invalid)
    await expect(operation.prepare({ ...input, params }, control)).rejects.toMatchObject({
      code: "InvalidRequirement",
    });
  for (const level of [-1, 0.5, 3])
    await expect(operation.build({ ...request, level }, control)).resolves.toMatchObject({
      kind: "Unknown",
      reason: "Unsupported",
    });
  for (const resource of ["work", "bytes", "triangles"]) {
    const denied = { ...budget, [resource]: 0 };
    const exhausted = { kind: "Unknown", reason: "BudgetExceeded" };
    await expect(operation.prepare({ ...input, budget: denied }, control)).resolves.toMatchObject(
      exhausted,
    );
    await expect(operation.build({ ...request, budget: denied }, control)).resolves.toMatchObject(
      exhausted,
    );
  }
  const cancelled = { signal: AbortSignal.abort() };
  await expect(operation.prepare(input, cancelled)).rejects.toMatchObject({ name: "AbortError" });
  await expect(operation.build(request, cancelled)).rejects.toMatchObject({ name: "AbortError" });
}, 15000);

it("Death Star sealed replay and lighting", async () => {
  const { prepare, build } = await station();
  const defaults = await prepare();
  expect(decodeDeathStarRecipe(defaults).parameters).toEqual({
    design: deathStarDesign,
    diameter: 160000,
    incompleteness: 0,
    dishHeight: 0,
    runningLights: true,
  });
  expect((await prepare({ ...deathStarDefaults, design: deathStarDesign })).digest).toBe(
    defaults.digest,
  );
  const params = { incompleteness: 63, dishHeight: 73 };
  const recipe = await prepare(params);
  const original = await build(recipe, 0);
  const hash = geometryDigest(original);
  const fresh = await station();
  expect(geometryDigest(await fresh.build(structuredClone(recipe), 0))).toBe(hash);
  expect((await fresh.prepare(params)).digest).toBe(recipe.digest);
  expect(geometryDigest(await build(await prepare(params, 911), 0))).not.toBe(hash);

  const dark = await prepare({ ...params, runningLights: false });
  const unlit = await build(dark, 0);
  expect(geometryDigest(unlit)).toBe(hash);
  const after = new Map(draws(dark, unlit).map((d) => [d.range.slot, d.appearance]));
  const lamps = new Set(["star-wars:station-light", "star-wars:station-red"]);
  const found = new Set<string>();
  for (const { range, appearance } of draws(recipe, original)) {
    if (lamps.has(appearance)) found.add(appearance);
    expect(after.get(range.slot)).toBe(
      lamps.has(appearance) ? "star-wars:station-glass" : appearance,
    );
  }
  expect(found).toEqual(lamps);

  // A valid new slider position still invalidates a saved digest. Re-sealing
  // a sparse record must not permit the decoder to invent missing controls.
  const { digest, ...saved } = decodeDeathStarRecipe(recipe);
  const edited = { ...saved, digest, parameters: { ...saved.parameters, dishHeight: 12 } };
  await expect(fresh.build(edited, 0)).rejects.toMatchObject({ code: "InvalidAsset" });
  const sparse = await sealAssetRecipe({ ...saved, parameters: { design: deathStarDesign } });
  await expect(fresh.build(sparse, 0)).rejects.toMatchObject({ code: "InvalidAsset" });
}, 15000);
