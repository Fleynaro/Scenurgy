import { expect, it } from "vitest";
import { BoundingSphere } from "@babylonjs/core/Culling/boundingSphere";
import { Ray } from "@babylonjs/core/Culling/ray.core";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { composePoses, decodeAssetRecipeRecord, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type { AssetConstruction, ProviderData } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { measureStaticPlacement } from "@scenurgy/generation";
import { decodeLaatRecipe, laatDesign } from "@scenurgy/star-wars-pack";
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
  witness,
} from "./starship-probes";
import type { Draw } from "./starship-probes";

const levels = [0, 1, 2] as const;
const limits = [50000, 22000, 6500] as const;
const liveries = ["crimson", "cobalt", "ochre", "graphite"] as const;
const seeds = [1729, 911, 2603] as const;
const standardLength = 17.69;

/** @param surfaces - All material ranges with their indexed triangles.
 * @param length - Tip-to-tail length requested in metres.
 * @param wingspan - Percent span relative to the reference hull at the same length.
 * @param row - Reproduction context for a failing assignment.
 */
function checkEnvelope(surfaces: Draw[], length: number, wingspan: number, row: string) {
  const scale = length / standardLength;
  const wingtip = (8.5 * scale * wingspan) / 100;
  const expected = [
    [-wingtip, wingtip],
    [0, 6.94 * scale],
    [-length / 2, length / 2],
  ] as const;
  for (const axis of [0, 1, 2] as const) {
    const measured = extents(surfaces, axis);
    expect(measured[0], row).toBeCloseTo(expected[axis][0], 4);
    expect(measured[1], row).toBeCloseTo(expected[axis][1], 4);
  }
}

it("measures the LAAT/i paired canopies, nacelles, sloping wings and separate flank pods", async () => {
  const { prepare, build } = await fixture("laat");
  const recipe = await prepare();
  for (const level of levels) {
    const mesh = draws(recipe, await build(recipe, level));
    checkEnvelope(mesh, standardLength, 100, "standard at LOD " + String(level));
    const nose = section(mesh, 8.83);
    expect(nose).toHaveLength(2);
    expect(nose[0]?.[1]).toBeLessThan(0);
    expect(nose[1]?.[0]).toBeGreaterThan(0);

    // The dorsal housings are separate from both the cockpit ridge and the wing roots.
    const engineTips = section(
      mesh.filter((draw) => draw.part === "nacelles"),
      2.9,
    );
    expect(engineTips).toHaveLength(2);
    for (const [index, sign] of ([-1, 1] as const).entries()) {
      const tip = engineTips[index];
      if (!tip) throw Error("Missing dorsal housing");
      expect((tip[0] + tip[1]) / 2).toBeCloseTo(sign * 1.69, 1);
      const wing = sign === -1 ? "portWing" : "starboardWing";
      const inboard = dorsalHit(mesh, sign * 3.05, -4.65);
      const outboard = dorsalHit(mesh, sign * 8.15, -3.35);
      expect(inboard?.part).toBe(wing);
      expect(outboard?.part).toBe(wing);
      expect((inboard?.height ?? 0) - (outboard?.height ?? Infinity)).toBeGreaterThan(1.6);
      const globe = mesh.filter(
        (draw) => draw.part === wing && draw.appearance === "star-wars:laat-glass",
      );
      const proxy = recipe.construction.colliders.find(
        (collider) =>
          collider.part === wing &&
          collider.response === "solid" &&
          collider.shape.kind === "sphere",
      );
      if (proxy?.response !== "solid" || proxy.shape.kind !== "sphere")
        throw Error("Missing " + wing + " ball contact");
      // Each sphere must follow the physical centre of its own port/starboard window.
      // A copied +X proxy would pass a whole-ship AABB check and leave the port ball empty.
      for (const axis of [0, 1, 2] as const) {
        const [low, high] = extents(globe, axis);
        expect((low + high) / 2).toBeCloseTo(proxy.pose.position[axis], 2);
        expect(Math.abs((high - low) / 2 - proxy.shape.radius)).toBeLessThan(0.065);
      }
      const flank = axisHit(mesh, 1.55, 2.25, 0, sign);
      expect(flank?.part).toBe("pods");
      expect((flank?.height ?? 0) * sign).toBeGreaterThan(3.5);
    }
    // Trace the visible lenses, clear of the centre-line canopy bar. The aft crew seat
    // is higher on the sloping nose, and each lens must be exposed above the armour.
    const front = dorsalHit(mesh, 0.24, 5.55);
    const rear = dorsalHit(mesh, 0.24, 3.38);
    for (const hit of [front, rear])
      expect(hit).toMatchObject({ part: "canopy", appearance: "star-wars:laat-glass" });
    expect((rear?.height ?? 0) - (front?.height ?? Infinity)).toBeGreaterThan(0.3);
    expect(dorsalHit(mesh, 0.24, 4.45)?.appearance).not.toBe("star-wars:laat-glass");
    for (const [part, appearance] of [
      ["canopy", "glass"],
      ["pods", "clear"],
    ] as const) {
      const window = mesh.find(
        (draw) => draw.part === part && draw.appearance === "star-wars:laat-" + appearance,
      );
      const slot = recipe.construction.slots.find((entry) => entry.id === window?.range.slot);
      expect(slot).toMatchObject({
        substance: "star-wars:lens",
        optical: { kind: "transmissive" },
      });
    }
  }
});

/** @param construction - The complete SDK construction, independent of the render meshes.
 * @param side - Cast from the interior towards port or starboard.
 * @param z - Station through the bay, at 1.5 m above the reference datum.
 * @returns Whether any solid primitive lies on this ray, including an unrelated obstructing part.
 */
function blockedByProxy(construction: AssetConstruction, side: number, z: number): boolean {
  const ray = new Ray(new Vector3(0, 1.5, z), new Vector3(side, 0, 0));
  const parts = new Map(construction.parts.map((part) => [part.id, part]));
  return construction.colliders.some((collider) => {
    if (collider.response !== "solid") return false;
    let pose = collider.pose;
    let owner = parts.get(collider.part);
    while (owner) {
      pose = composePoses(owner.pose, pose);
      owner = owner.parent ? parts.get(owner.parent) : undefined;
    }
    // An axis-aligned envelope around a tilted door would fill empty space at its edge.
    const basis = Matrix.Compose(
      Vector3.One(),
      new Quaternion(...pose.rotation),
      new Vector3(...pose.position),
    );
    const local = Ray.Transform(ray, basis.invert());
    if (collider.shape.kind === "box") {
      const half = new Vector3(...collider.shape.size).scale(0.5);
      return local.intersectsBoxMinMax(half.negate(), half, 0);
    }
    if (collider.shape.kind === "sphere")
      return local.intersectsSphere(
        BoundingSphere.CreateFromCenterAndRadius(Vector3.Zero(), collider.shape.radius),
        0,
      );
    throw Error(
      "Gunship proxy requires a new independent intersection probe: " + collider.shape.kind,
    );
  });
}

it("measures LAAT/i troop bay clearance and boarding surfaces throughout the door travel", async () => {
  const { prepare, build } = await fixture("laat");
  // The two end walls are outside this row. The rays cross the entire ship, including
  // interior stock and the opposite flank, so an oversized hull cannot hide a fake opening.
  const stations = [-2.55, -1.75, -0.95, -0.18, 0.52, 1.08];
  for (const opening of [0, 50, 100]) {
    const recipe = await prepare({ doorOpening: opening, sidePods: false });
    const boarding = recipe.construction.attachments.find((port) => port.id === "boarding");
    expect(boarding).toMatchObject({ part: "cabin", pose: { position: [0, 0.4, 0] } });
    for (const level of levels) {
      const mesh = draws(recipe, await build(recipe, level));
      // Cast from inside the compartment so the roof cannot mask a missing boarding deck.
      const floor = axisHit(mesh, 0, 0, 1, 1, 1.5);
      expect(floor?.part).toBe("cabin");
      expect(floor?.height).toBeCloseTo(0.4, 3);
      expect(recipe.construction.lods[level]?.ports).toContain("boarding");
      const blocked = stations.map((z) => {
        const port = axisHit(mesh, 1.5, z, 0, -1);
        const starboard = axisHit(mesh, 1.5, z, 0, 1);
        expect(port?.part).toBe(starboard?.part);
        for (const sign of [-1, 1])
          expect(
            blockedByProxy(recipe.construction, sign, z),
            "door collider at " + [opening, sign, z].join("/"),
          ).toBe(Boolean(port));
        if (port) {
          expect(port.part).toBe("doors");
          expect(port.height).toBeLessThan(-1);
          expect(starboard?.height).toBeGreaterThan(1);
        }
        return Boolean(port);
      });
      if (opening === 0) expect(blocked).toEqual(stations.map(() => true));
      if (opening === 100) expect(blocked).toEqual(stations.map(() => false));
      if (opening === 50) {
        expect(blocked[0]).toBe(true);
        expect(blocked.at(-1)).toBe(false);
        // The stowed leaves travel aft, clearing a continuous interval from the front.
        expect(blocked).toEqual([...blocked].sort((a, b) => Number(b) - Number(a)));
      }
    }
  }
});

for (const [first, livery] of liveries.entries()) {
  it(
    "measures 25 " + livery + " LAAT/i assignments",
    async () => {
      const { prepare, build } = await fixture("laat");
      for (let i = first; i < 100; i += liveries.length) {
        // Opposite corners exercise both hard limits. Coprime strides scramble the other
        // controls independently and include fractional lengths, wingspans and door travel.
        const length = i === 0 ? 14 : i === 1 ? 22 : 14.003 + ((211 * i) % 791) / 100;
        const wingspan = i === 0 ? 115 : i === 1 ? 85 : 85.17 + ((143 * i) % 2891) / 100;
        const doorOpening = i === 0 ? 0 : i === 1 ? 100 : ((113 * i) % 701) / 7;
        const sidePods = i % 7 < 3;
        const runningLights = i % 5 < 2;
        const weathering = i === 0 ? 100 : i === 1 ? 0 : (i * 67) % 101;
        const seed = seeds[Math.floor(i / 4) % seeds.length] ?? 1729;
        const params = {
          length,
          wingspan,
          doorOpening,
          sidePods,
          runningLights,
          livery,
          weathering,
        };
        const recipe = await prepare(params, seed);
        const selected = levels[i % levels.length] ?? 0;
        for (const level of i < 2 ? levels : [selected]) {
          const built = await build(recipe, level);
          const mesh = draws(recipe, built);
          const row = JSON.stringify({ i, params, level, seed });
          checkEnvelope(mesh, length, wingspan, row);
          const parts = new Set(mesh.map((draw) => draw.part));
          const expected = [
            "hull",
            "portWing",
            "starboardWing",
            "cabin",
            "canopy",
            "doors",
            "nacelles",
          ];
          if (sidePods) expected.push("pods");
          expect(parts, row).toEqual(new Set(expected));
          expect(new Set(recipe.construction.parts.map((part) => part.id)), row).toEqual(parts);
          const finishes = new Set(mesh.map((draw) => draw.appearance));
          expect(finishes.has("star-wars:laat-" + livery), row).toBe(true);
          expect(
            finishes.has("star-wars:laat-window") || finishes.has("star-wars:laat-signal"),
            row,
          ).toBe(runningLights);
          expect(triangleCount(built), row).toBeLessThanOrEqual(limits[level]);
        }
      }
    },
    15000,
  );
}

it("retains LAAT/i geometry and owners across material changes, cold replay and a signed placement", async () => {
  const { prepare, build, input, operation, control } = await fixture("laat");
  const params = {
    length: 14.371,
    wingspan: 88.75,
    doorOpening: 100,
    livery: "ochre",
    sidePods: false,
  };
  const recipe = await prepare(params);
  const original = await build(recipe, 0);
  const hash = geometryDigest(original);
  const retry = witness(
    await operation.prepare(
      {
        ...input,
        params,
        token: { ...input.token, revision: 7, job: parseLocalId("rebuild", "") },
      },
      control,
    ),
  );
  expect(retry.digest).toBe(recipe.digest);
  const stored = decodeAssetRecipeRecord(JSON.parse(JSON.stringify(retry)));
  const cold = decodeLaatRecipe(validatePreparedAsset(stored));
  expect(cold.parameters).toMatchObject({ ...params, design: laatDesign });
  expect(geometryDigest(await build(cold, 0))).toBe(hash);
  expect(geometryDigest(await build(await prepare(params, 911), 0))).not.toBe(hash);
  const dark = await prepare({ ...params, livery: "graphite", runningLights: false });
  const repainted = await build(dark, 0);
  expect(geometryDigest(repainted)).toBe(hash);
  const first = draws(recipe, original),
    last = draws(dark, repainted);
  const scale = params.length / standardLength;
  for (const side of [-1, 1] as const) {
    const flank = axisHit(first, 1.55 * scale, 2.25 * scale, 0, side);
    expect(Math.abs(flank?.height ?? 0)).toBeLessThan(2.75 * scale);
  }
  const bySlot = new Map(last.map((draw) => [draw.range.slot, draw]));
  for (const draw of first) {
    const after = bySlot.get(draw.range.slot);
    expect(after?.part).toBe(draw.part);
    if (draw.appearance === "star-wars:laat-ochre")
      expect(after?.appearance).toBe("star-wars:laat-graphite");
    if (draw.appearance === "star-wars:laat-window" || draw.appearance === "star-wars:laat-signal")
      expect(after?.appearance).toBe("star-wars:laat-carbon");
  }
  // +90 degrees around Y exchanges local X and Z and reverses X's sign. The centre
  // moves into signed world coordinates. The boarding deck remains under its own port.
  const halfSpan = (8.5 * scale * params.wingspan) / 100;
  const placement = {
    frame: input.frame,
    scope: input.scope,
    pose: { position: [-31, 2, 11], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] },
    samples: [{ part: parseLocalId("cabin", ""), point: [-31, 2 + 0.4 * scale, 11] }],
  } as const;
  const measured = measureStaticPlacement(recipe, original, placement);
  if (measured.kind !== "Witness")
    throw Error("Placed geometry failed: " + JSON.stringify(measured));
  expect(measured.sampled).toEqual([true]);
  const expected = {
    min: [-31 - params.length / 2, 2, 11 - halfSpan],
    max: [-31 + params.length / 2, 2 + 6.94 * scale, 11 + halfSpan],
  } as const;
  for (const bound of ["min", "max"] as const)
    for (const axis of [0, 1, 2] as const)
      expect(measured.bounds[bound][axis]).toBeCloseTo(expected[bound][axis], 4);
  expect(
    measureStaticPlacement(recipe, original, {
      ...placement,
      scope: { min: [-33, 0, 2], max: [-23, 9, 20] },
    }),
  ).toMatchObject({ kind: "RejectedAssignment", reason: "OutsideScope" });
});

it("bounds all LAAT/i LODs and rejects invalid assignments, forged recipes and canceled work", async () => {
  const { prepare, operation, input, control } = await fixture("laat");
  const recipe = await prepare({ weathering: 100 });
  const request = { prepared: recipe, budget, level: 0, token: input.token };
  const sizes = [];
  for (const level of levels) {
    const lod = recipe.construction.lods[level];
    if (!lod) throw Error("Missing LAAT/i detail level " + String(level));
    const allowance = { triangles: limits[level], bytes: lod.maxBytes, work: 16 };
    const built = witness(await operation.build({ ...request, level, budget: allowance }, control));
    sizes.push(triangleCount(built));
    expect(triangleCount(built)).toBeLessThanOrEqual(limits[level]);
    for (const mesh of built.geometry) expect(mesh.indices).toBeInstanceOf(Uint16Array);
  }
  expect(sizes[0]).toBeGreaterThan(sizes[1] ?? Infinity);
  expect(sizes[1]).toBeGreaterThan(sizes[2] ?? Infinity);
  const invalid: ProviderData[] = [
    { length: 13.999 },
    { length: 22.001 },
    { length: "17.69" },
    { wingspan: 84.99 },
    { wingspan: 115.01 },
    { doorOpening: -0.01 },
    { doorOpening: 100.01 },
    { sidePods: 1 },
    { runningLights: null },
    { weathering: -1 },
    { weathering: 101 },
    { livery: "republic" },
    { design: "star-wars:venator-v1" },
    { engineCount: 3 },
  ];
  for (const params of invalid)
    await expect(prepare(params)).rejects.toMatchObject({ code: "InvalidRequirement" });
  const unsupported = { kind: "Unknown", reason: "Unsupported" };
  await expect(operation.build({ ...request, level: 3 }, control)).resolves.toMatchObject(
    unsupported,
  );
  const stopped = { kind: "Unknown", reason: "BudgetExceeded" };
  for (const limited of [
    { ...budget, triangles: limits[0] - 1 },
    { ...budget, bytes: (recipe.construction.lods[0]?.maxBytes ?? 1) - 1 },
    { ...budget, work: 15 },
  ]) {
    await expect(operation.prepare({ ...input, budget: limited }, control)).resolves.toMatchObject(
      stopped,
    );
    await expect(operation.build({ ...request, budget: limited }, control)).resolves.toMatchObject(
      stopped,
    );
  }
  const cancelled = { signal: AbortSignal.abort() };
  await expect(operation.prepare(input, cancelled)).rejects.toMatchObject({ name: "AbortError" });
  await expect(operation.build(request, cancelled)).rejects.toMatchObject({ name: "AbortError" });
  const decoded = decodeLaatRecipe(recipe);
  const changed = { ...decoded, parameters: { ...decoded.parameters, doorOpening: 0 } };
  await expect(operation.build({ ...request, prepared: changed }, control)).rejects.toMatchObject({
    code: "InvalidAsset",
  });
});
