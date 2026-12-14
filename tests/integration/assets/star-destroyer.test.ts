import { expect, it } from "vitest";
import { BoundingSphere } from "@babylonjs/core/Culling/boundingSphere";
import { Ray } from "@babylonjs/core/Culling/ray.core";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import {
  composePoses,
  decodeAssetRecipeRecord,
  sealAssetRecipe,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import type { AssetConstruction, BuiltAsset, LocalPose } from "@scenurgy/asset-sdk";
import { decodeImperialRecipe, imperialDefaults, imperialDesign } from "@scenurgy/star-wars-pack";
import {
  axisHit,
  budget,
  dorsalHit,
  draws,
  extents,
  fixture,
  geometryDigest,
  section,
  triangleCount,
} from "./starship-probes";

const levels = [0, 1, 2] as const;

/** @param mesh - Built representation with transferable CPU storage.
 * @returns Total backing allocation, counting a shared array only once.
 */
function bytes(mesh: BuiltAsset): number {
  const buffers = new Set(
    mesh.geometry.flatMap(({ positions, indices, normals, mapping }) => [
      positions.buffer,
      indices.buffer,
      normals.buffer,
      ...(mapping.kind === "uv0" ? [mapping.uv.buffer] : []),
    ]),
  );
  return [...buffers].reduce((total, b) => total + b.byteLength, 0);
}

it("Star Destroyer hull and detail levels", async () => {
  const { prepare, build } = await fixture("imperial");
  const plating: number[] = [];
  // The two scale limits and an odd length use independent seeds and
  // plating densities. Empty decorative sites must retain the same owners.
  for (const [length, panelDensity, seed] of [
    [800, 0, 1729],
    [1793, 41, 911],
    [2400, 100, 2603],
  ] as const) {
    const recipe = await prepare({ length, panelDensity }, seed);
    const { parts, lods } = recipe.construction;
    const dock = recipe.construction.attachments.find((port) => port.id === "dock");
    if (dock?.part !== "bayRoof" || !dock.required) throw Error("Missing ventral dock");
    const [x, y, z] = absolute(recipe.construction, dock.part, dock.pose).position;
    const ids = new Set(parts.map((part) => part.id));
    // The authored class has 41 hull, bay and island parts plus seven
    // distinct engine triplets. Losing a whole owner must fail even if
    // both the construction and the emitted ranges omit it together.
    expect(ids.size).toBe(62);
    expect(lods.map((lod) => lod.level)).toEqual(levels);
    let lastTriangles = Infinity,
      lastBytes = Infinity;
    const scale = length / 1600;
    for (const level of levels) {
      const row = JSON.stringify({ length, panelDensity, seed, level });
      const built = await build(recipe, level);
      const surfaces = draws(recipe, built);
      const lod = lods[level];
      if (!lod) throw Error("Missing Imperial representation " + row);
      expect(new Set(lod.exactParts), row).toEqual(ids);
      expect(new Set(surfaces.map((d) => d.part)), row).toEqual(ids);
      if (level === 0)
        plating.push(
          surfaces
            .filter((d) => d.part === "portPlates" || d.part === "starboardPlates")
            .reduce((count, d) => count + d.range.indexCount / 3, 0),
        );
      // The berth is measured from the interior with all suspended
      // machinery present, so a stray crossbeam would occlude its datum.
      expect(lod.ports, row).toContain(dock.id);
      const berth = axisHit(surfaces, x, z, 1, -1, 0);
      expect(berth?.part, row).toBe(dock.part);
      expect(Math.abs((berth?.height ?? Infinity) - y), row).toBeLessThanOrEqual(dock.tolerance);
      expect(extents(surfaces, 2), row).toEqual([-length / 2, length / 2]);
      const [bottom, top] = extents(surfaces, 1);
      expect(bottom / scale, row).toBeCloseTo(-129, 2);
      expect(top / scale, row).toBeCloseTo(340.5, 2);
      // Independent transverse cuts distinguish a tapered wedge from a
      // single tip attached to a slab of the correct length and beam.
      for (const [z, halfWidth] of [
        [-700, 443],
        [400, 122],
        [700, 34],
      ] as const) {
        const slices = section(surfaces, z * scale);
        // Allow 2 m for raised trim and the rounded target measurements.
        expect(Math.abs((slices[0]?.[0] ?? Infinity) / scale + halfWidth), row).toBeLessThan(2);
        expect(Math.abs((slices.at(-1)?.[1] ?? Infinity) / scale - halfWidth), row).toBeLessThan(2);
      }
      expect(axisHit(surfaces, 3 * scale, -388 * scale, 1, -1)?.part, row).toBe("bulb");
      expect(axisHit(surfaces, 4 * scale, 353 * scale, 1, -1)?.part, row).toBe("forwardBay");

      const triangles = triangleCount(built),
        allocation = bytes(built);
      expect(triangles, row).toBeLessThanOrEqual(Math.min(budget.triangles, lod.maxTriangles));
      expect(allocation, row).toBeLessThanOrEqual(Math.min(budget.bytes, lod.maxBytes));
      expect(triangles, row).toBeLessThan(lastTriangles);
      expect(allocation, row).toBeLessThan(lastBytes);
      lastTriangles = triangles;
      lastBytes = allocation;
      for (const mesh of built.geometry) expect(mesh.indices).toBeInstanceOf(Uint16Array);
    }
  }
  // Raising density must add actual indexed details on the two decks.
  expect(plating[0]).toBeLessThan(plating[1] ?? -Infinity);
  expect(plating[1]).toBeLessThan(plating[2] ?? -Infinity);
}, 15000);

/** @param construction - Validated construction with part-local poses.
 * @param part - ID of the owner of a collider or port.
 * @param pose - Transform expressed relative to the owner.
 * @returns Asset-frame pose after composing every ancestor, including the root.
 */
function absolute(construction: AssetConstruction, part: string, pose: LocalPose): LocalPose {
  const owner = construction.parts.find((p) => p.id === part);
  if (!owner) throw Error("Unknown Imperial part " + part);
  const parent = composePoses(owner.pose, pose);
  return owner.parent ? absolute(construction, owner.parent, parent) : parent;
}

/** @param construction - Submitted collision shapes, including unrelated hull stock.
 * @param x - Lateral location through the middle of the main bay, in metres.
 * @returns All solid owners encountered going from the open interior out
 * through the ventral shutter plane. Covering a moving door with an always
 * solid hull would fail even if the named door colliders themselves moved.
 */
function blockers(construction: AssetConstruction, x: number): string[] {
  const ray = new Ray(new Vector3(x, 0, 90), new Vector3(0, -1, 0));
  return construction.colliders.flatMap((c) => {
    if (c.response !== "solid") return [];
    const pose = absolute(construction, c.part, c.pose);
    // Transform the ray into local space. Testing world-space bounding
    // boxes would overstate the width of sloping or rotated shutters.
    const matrix = Matrix.Compose(
      Vector3.One(),
      new Quaternion(...pose.rotation),
      new Vector3(...pose.position),
    );
    const local = Ray.Transform(ray, matrix.invert());
    if (c.shape.kind === "box") {
      const half = new Vector3(...c.shape.size).scale(0.5);
      return local.intersectsBoxMinMax(half.negate(), half, 0) ? [c.part] : [];
    }
    if (c.shape.kind === "sphere") {
      const ball = BoundingSphere.CreateFromCenterAndRadius(Vector3.Zero(), c.shape.radius);
      return local.intersectsSphere(ball, 0) ? [c.part] : [];
    }
    throw Error("Unsupported Imperial contact " + c.shape.kind);
  });
}

it("Star Destroyer hangar travel and contacts", async () => {
  const { prepare, build } = await fixture("imperial");
  // Pairs of probes flank the 37 m half-travel edge. Near the fully
  // retracted position the outer strip must remain attached to its jamb.
  for (const [hangarOpen, edge] of [
    [0, 0],
    [50, 37],
    [100, 74],
  ] as const) {
    const recipe = await prepare({ hangarOpen });
    const { construction } = recipe;
    // A closed shutter blocks entry without moving the protected berth.
    const dock = construction.attachments.find((port) => port.id === "dock");
    if (!dock) throw Error("Missing berth");
    expect(absolute(construction, dock.part, dock.pose).position).toEqual([0, 20, 93.5]);
    for (const level of levels) {
      const surfaces = draws(recipe, await build(recipe, level));
      for (const side of [-1, 1] as const) {
        const door = side < 0 ? "portDoor" : "starboardDoor";
        const row = JSON.stringify({ hangarOpen, level, door });
        const [lo, hi] = extents(
          surfaces.filter((d) => d.part === door),
          0,
        );
        expect(side < 0 ? -hi : lo, row).toBeCloseTo(edge, 3);
        expect(side < 0 ? -lo : hi, row).toBeCloseTo(79, 3);
        for (const offset of [3, 35, 39]) {
          const x = side * offset;
          const first = axisHit(surfaces, x, 90, 1, -1);
          if (offset < edge) {
            expect(first?.part, row).toBe("bayRoof");
            expect(first?.height, row).toBeGreaterThan(0);
            expect(blockers(construction, x), row).toEqual([]);
          } else {
            expect(first?.part, row).toBe(door);
            expect(first?.height, row).toBeLessThan(-40);
            expect(blockers(construction, x), row).toContain(door);
          }
        }
        // Pick the lamp bank nearest the aft side of mid-bay. Suspended
        // equipment is simplified into longer spans at coarser levels.
        const lampStation = ([82, 76, 58] as const)[level];
        const lamp = axisHit(surfaces, side * 62, lampStation, 1, -1);
        if (hangarOpen === 100) {
          expect(lamp, row).toMatchObject({
            part: side < 0 ? "portLamps" : "starboardLamps",
            appearance: "star-wars:imperial-window",
          });
          expect(lamp?.height, row).toBeCloseTo(-32.2, 3);
        } else expect(lamp?.part, row).toBe(door);
      }
    }
  }
}, 15000);

it("Star Destroyer bridge and seven drives", async () => {
  const { prepare, build } = await fixture("imperial");
  const recipe = await prepare();
  const { parts, slots } = recipe.construction;
  // Coordinates read from the rear reference in the standard 1,600 m
  // drawing. Do not import the builder's own layout as a geometric oracle.
  const shafts = [
    ["drive.port", -204, 0],
    ["drive.center", 0, 0],
    ["drive.starboard", 204, 0],
    ["aux.port.upper", -101, 39],
    ["aux.port.lower", -101, -39],
    ["aux.starboard.upper", 101, 39],
    ["aux.starboard.lower", 101, -39],
  ] as const;
  for (const level of levels) {
    const surfaces = draws(recipe, await build(recipe, level));
    for (const [name, x] of [
      ["domePort", -111],
      ["domeStarboard", 111],
    ] as const) {
      const dome = dorsalHit(surfaces, x, -510);
      expect(dome?.part).toBe(name);
      expect(dome?.height).toBeCloseTo(340.5, 2);
    }
    // View from the bow. A second ray falls on the narrow opaque frame
    // around the glass. A flat painted stripe cannot satisfy both depths.
    const lens = axisHit(surfaces, 0, 284, 2, 1, -430);
    expect(lens).toMatchObject({ part: "bridgeWindows", appearance: "star-wars:imperial-window" });
    expect(lens?.height).toBeCloseTo(-446.3, 3);
    const frame = axisHit(surfaces, 14.5, 284, 2, 1, -430);
    expect(frame?.part).toBe("bridgeCore");
    expect(frame?.height).toBeCloseTo(-446.45, 3);
    expect(axisHit(surfaces, 0, 334, 2, 1)?.part).toBe("bridgeAerial");
    expect(axisHit(surfaces, 0, 318, 2, 1)).toBeUndefined();

    for (const [id, x, y] of shafts) {
      const main = y === 0;
      const row = id + " LOD " + String(level);
      const nozzle = id + ".nozzle",
        emitter = id + ".emitter";
      expect(parts.find((p) => p.id === id)?.parent, row).toBe("transom");
      expect(parts.find((p) => p.id === nozzle)?.parent, row).toBe(id);
      expect(parts.find((p) => p.id === emitter)?.parent, row).toBe(id);
      // Offset from the shaft to avoid the fan pole and the radial joins.
      // Cast through all batches. An obstructing bulkhead must win the ray.
      const centre = axisHit(surfaces, x + 1.7, y + 2.2, 2, -1);
      expect(centre, row).toMatchObject({
        part: emitter,
        appearance: main ? "star-wars:imperial-core" : "star-wars:imperial-void",
      });
      expect(centre?.height, row).toBeCloseTo(main ? -770 : -762, 2);
      const liner = axisHit(surfaces, x + 25, y + 5, 2, -1);
      expect(liner?.part, row).toBe(nozzle);
      expect(liner?.height, row).toBeLessThan(centre?.height ?? -Infinity);
      expect(axisHit(surfaces, x + (main ? 50 : 30.5), y + 0.2, 2, -1)?.part, row).toBe(id);
      const [lip] = extents(
        surfaces.filter((d) => d.part === nozzle),
        2,
      );
      expect(lip, row).toBe(main ? -800 : -780);
    }
    // Multiple separately pickable emitters share one finish batch.
    const core = surfaces.filter((d) => d.appearance === "star-wars:imperial-core");
    expect(new Set(core.map((d) => d.part))).toEqual(
      new Set(["drive.port.emitter", "drive.center.emitter", "drive.starboard.emitter"]),
    );
    expect(new Set(core.map((d) => d.mesh)).size).toBe(1);
    for (const { range } of core)
      expect(slots.find((s) => s.id === range.slot)).toMatchObject({
        substance: "star-wars:lens",
        optical: { kind: "opaque" },
      });
  }
}, 15000);

it("Star Destroyer sealed replay and lighting", async () => {
  const { prepare, build } = await fixture("imperial");
  const standard = await prepare();
  expect(decodeImperialRecipe(standard).parameters).toEqual({
    design: imperialDesign,
    length: 1600,
    hangarOpen: 100,
    panelDensity: 85,
    engineGlow: true,
    runningLights: true,
  });
  expect((await prepare({ ...imperialDefaults, design: imperialDesign })).digest).toBe(
    standard.digest,
  );
  // Serialize into detached storage and reopen through a fresh registry.
  // Rebuilding from a second seed must still affect the optional detail.
  const params = { length: 1353, panelDensity: 63, hangarOpen: 42 };
  const recipe = await prepare(params);
  const original = await build(recipe, 0);
  const hash = geometryDigest(original);
  const fresh = await fixture("imperial");
  const stored = decodeAssetRecipeRecord(JSON.parse(JSON.stringify(recipe)));
  const cold = decodeImperialRecipe(validatePreparedAsset(stored));
  expect((await fresh.prepare(params)).digest).toBe(recipe.digest);
  expect(geometryDigest(await fresh.build(cold, 0))).toBe(hash);
  expect(geometryDigest(await build(await prepare(params, 911), 0))).not.toBe(hash);

  // Compare every bound slot across all four independent circuit states.
  // Turning off windows must leave all three drive finishes unchanged and
  // vice versa, including owner names that share one material batch.
  const lit = draws(recipe, original);
  const navigation = ["star-wars:imperial-window", "star-wars:imperial-red"];
  const drive = ["star-wars:imperial-ion", "star-wars:imperial-core", "star-wars:imperial-rim"];
  expect(lit.map((d) => d.appearance)).toEqual(expect.arrayContaining([...navigation, ...drive]));
  for (const [runningLights, engineGlow] of [
    [false, true],
    [true, false],
    [false, false],
  ] as const) {
    const next = await prepare({ ...params, runningLights, engineGlow });
    const mesh = await build(next, 0);
    expect(geometryDigest(mesh)).toBe(hash);
    const after = new Map(draws(next, mesh).map((d) => [d.range.slot, d.appearance]));
    for (const { range, appearance } of lit) {
      const off =
        (!runningLights && navigation.includes(appearance)) ||
        (!engineGlow && drive.includes(appearance));
      expect(after.get(range.slot), range.slot).toBe(off ? "star-wars:imperial-dark" : appearance);
    }
  }

  // A digest mismatch and a validly sealed but incomplete native record
  // exercise distinct trust boundaries on restore.
  const { digest, ...saved } = cold;
  const tampered = { ...saved, digest, parameters: { ...saved.parameters, hangarOpen: 0 } };
  await expect(fresh.build(tampered, 0)).rejects.toMatchObject({ code: "InvalidAsset" });
  const incomplete = await sealAssetRecipe({ ...saved, parameters: { design: imperialDesign } });
  await expect(fresh.build(incomplete, 0)).rejects.toMatchObject({ code: "InvalidAsset" });
}, 15000);

it("Star Destroyer budgets and cancellation", async () => {
  const { operation, input, prepare, control } = await fixture("imperial");
  const prepared = await prepare();
  const request = { prepared, level: 0, token: input.token, budget };
  for (const level of [-1, 0.5, 3]) {
    await expect(operation.build({ ...request, level }, control)).resolves.toMatchObject({
      kind: "Unknown",
      reason: "Unsupported",
    });
  }
  const stop = { kind: "Unknown", reason: "BudgetExceeded" };
  for (const resource of ["bytes", "triangles", "work"]) {
    const denied = { ...budget, [resource]: 0 };
    await expect(operation.prepare({ ...input, budget: denied }, control)).resolves.toMatchObject(
      stop,
    );
    await expect(operation.build({ ...request, budget: denied }, control)).resolves.toMatchObject(
      stop,
    );
  }
  for (const lod of prepared.construction.lods) {
    // One missing triangle or byte must stop that specific representation,
    // even if this seed's actual plating would be cheaper than the reserve.
    for (const allowance of [
      { ...budget, triangles: lod.maxTriangles - 1 },
      { ...budget, bytes: lod.maxBytes - 1 },
    ])
      await expect(
        operation.build({ ...request, level: lod.level, budget: allowance }, control),
      ).resolves.toMatchObject(stop);
  }
  const cancelled = { signal: AbortSignal.abort() };
  await expect(operation.prepare(input, cancelled)).rejects.toMatchObject({ name: "AbortError" });
  await expect(operation.build(request, cancelled)).rejects.toMatchObject({ name: "AbortError" });
}, 15000);
