import { expect, it } from "vitest";
import {
  fixture,
  draws,
  extents,
  section,
  axisHit,
  triangleCount,
  geometryDigest,
  budget,
} from "./starship-probes";

it("Invisible Hand silhouette", async () => {
  const { prepare, build } = await fixture("providence");
  const recipe = await prepare({ length: 1000 });
  for (const level of [0, 1, 2]) {
    const surfaces = draws(recipe, await build(recipe, level));
    expect(extents(surfaces, 0)).toEqual([-103, 103]);
    expect(extents(surfaces, 1)).toEqual([-110, 229]);
    expect(extents(surfaces, 2)).toEqual([-500, 500]);
    const edge = (z: number) => section(surfaces, z).at(-1)?.[1] ?? 0;
    expect(edge(475)).toBeLessThan(5);
    expect(edge(218)).toBeCloseTo(71, 0);
    expect(edge(-9)).toBeLessThan(65);
    expect(edge(-175)).toBe(103);
    // Look through the fork between the solid upper ram and the short chin.
    const port = (y: number, z: number) => axisHit(surfaces, y, z, 0, -1);
    expect(port(-6, 465)?.part).toBe("hull");
    expect(port(-15, 465)).toBeUndefined();
    expect(port(-21, 465)?.part).toBe("hull");
    // The raked pylon has to move aft and clear the foredeck as it rises.
    expect(port(98, -329)?.part).toBe("bridge");
    expect(port(172, -329)).toBeUndefined();
    expect(port(172, -370)?.part).toBe("bridge");
    expect(port(201, -394)?.part).toBe("bridge");
    for (const side of [-1, 1] as const) {
      expect(axisHit(surfaces, 11, 355, 0, side)?.appearance).toBe("star-wars:ih-ceramic");
      expect(axisHit(surfaces, 0, 355, 0, side)?.appearance).toBe("star-wars:ih-separatist");
    }
    // Cast from behind the actual cowls to rule out buried or merged exhausts.
    for (const x of [-52, 0, 52]) {
      const disc = axisHit(surfaces, x, x === 0 ? 4.6 : -3.2, 2, -1);
      expect(disc?.appearance).toBe("star-wars:ih-core");
      expect(disc?.height).toBeCloseTo(x === 0 ? -453.8 : -473.4, 0);
    }
    expect(axisHit(surfaces, 27, 1, 2, -1)?.appearance).not.toBe("star-wars:ih-core");
  }
});

it("Invisible Hand hangar", async () => {
  const { prepare, build } = await fixture("providence");
  for (const bayOpening of [0, 37, 100]) {
    const recipe = await prepare({ bayOpening, length: 1000 });
    const boxes = recipe.construction.colliders;
    expect(boxes.filter((c) => c.part.startsWith("hangar."))).toHaveLength(20);
    const blocked = (y: number, z: number) =>
      boxes.some(
        (c) =>
          c.response === "solid" &&
          c.shape.kind === "box" &&
          Math.abs(c.pose.position[1] - y) <= c.shape.size[1] / 2 &&
          Math.abs(c.pose.position[2] - z) <= c.shape.size[2] / 2,
      );
    for (const level of [0, 1, 2]) {
      const mesh = draws(recipe, await build(recipe, level));
      for (const side of [-1, 1] as const) {
        for (const dz of [0, 24, -26, 33, -61, 71, -78, 78]) {
          const z = -172 + dz;
          const open = z > -92 - bayOpening * 1.6;
          const face = axisHit(mesh, 3, z, 0, side);
          expect(blocked(3, z)).toBe(!open);
          if (open) expect(face).toBeUndefined();
          else {
            expect(face?.part).toMatch(/^hangar\.(port|starboard)\.leaf\d+$/);
            expect((face?.height ?? 0) * side).toBeGreaterThan(97);
          }
        }
        for (const y of [-9, 15]) {
          expect(axisHit(mesh, y, -170, 0, side)?.part).toBe(
            side === 1 ? "starboardWing" : "portWing",
          );
          expect(blocked(y, -170)).toBe(true);
        }
        expect(axisHit(mesh, 1, -275, 0, side)?.part).toBe(
          side === 1 ? "starboardWing" : "portWing",
        );
      }
    }
  }
});

it("Invisible Hand construction", async () => {
  const { prepare, build, operation, input, control } = await fixture("providence");
  const recipe = await prepare({ panelDensity: 100, bayOpening: 0 });
  const sizes = [];
  for (const level of [0, 1, 2]) {
    const built = await build(recipe, level);
    const surfaces = draws(recipe, built);
    const triangles = triangleCount(built);
    sizes.push(triangles);
    expect(triangles).toBeLessThan([45000, 14500, 5400][level] ?? 0);
    expect(built.geometry.length).toBeLessThanOrEqual([80, 44, 32][level] ?? 0);
    expect(new Set(surfaces.map((s) => s.part))).toEqual(
      new Set(recipe.construction.parts.map((p) => p.id)),
    );
    const dock = recipe.construction.attachments[0];
    if (!dock) throw Error("Missing keel hardpoint");
    const [x, y, z] = dock.pose.position;
    expect(axisHit(surfaces, x, z, 1, -1)?.height).toBeCloseTo(y, 3);
    expect(axisHit(surfaces, x, z, 1, -1)?.part).toBe("keel");
  }
  expect(sizes[0]).toBeGreaterThan(30000);
  expect(sizes[2]).toBeLessThan((sizes[0] ?? 0) * 0.14);
  for (const resource of ["triangles", "work", "bytes"]) {
    const lease = { ...budget, [resource]: 0 };
    const rejected = { kind: "Unknown", reason: "BudgetExceeded" };
    await expect(operation.prepare({ ...input, budget: lease }, control)).resolves.toMatchObject(
      rejected,
    );
    await expect(
      operation.build({ prepared: recipe, budget: lease, level: 1, token: input.token }, control),
    ).resolves.toMatchObject(rejected);
  }
  await expect(
    operation.build(
      { prepared: recipe, budget, level: 0, token: input.token },
      { signal: AbortSignal.abort() },
    ),
  ).rejects.toMatchObject({ name: "AbortError" });
  for (const params of [
    { length: 799 },
    { length: 1501 },
    { beam: 0 },
    { bridgeHeight: 116 },
    { bayOpening: -1 },
    { livery: "republic" },
    { insignia: null },
    { design: "star-wars:venator-v1" },
    { engineCount: 1 },
  ])
    await expect(prepare(params)).rejects.toMatchObject({ code: "InvalidRequirement" });
});

it("Invisible Hand variations", async () => {
  const { prepare, build } = await fixture("providence");
  const standard = await prepare();
  const original = await build(standard, 0);
  const shape = geometryDigest(original);
  expect(geometryDigest(await build(await prepare(), 0))).toBe(shape);
  expect(geometryDigest(await build(await prepare({}, 911), 0))).not.toBe(shape);
  expect(geometryDigest(await build(await prepare({ insignia: false }), 0))).not.toBe(shape);
  const dark = await prepare({ runningLights: false });
  const unlit = await build(dark, 0);
  expect(geometryDigest(unlit)).toBe(shape);
  expect(draws(dark, unlit).some((s) => s.appearance === "star-wars:ih-glass")).toBe(true);
  expect(draws(dark, unlit).some((s) => s.appearance === "star-wars:ih-window")).toBe(false);
  for (const [length, beam, bridgeHeight, livery, seed] of [
    [800, 110, 85, "graphite", 2603],
    [1500, 90, 115, "blockade", 911],
    [911.32, 99.83, 113.21, "separatist", 1729],
  ] as const) {
    const recipe = await prepare(
      {
        length,
        beam,
        bridgeHeight,
        livery,
        panelDensity: seed === 2603 ? 0 : 100,
        insignia: false,
        bayOpening: 24.33,
      },
      seed,
    );
    for (const level of [0, 1, 2]) {
      const mesh = draws(recipe, await build(recipe, level));
      const [a, b] = extents(mesh, 2);
      expect(b - a).toBeCloseTo(length, 3);
      expect(extents(mesh, 0)[1]).toBeCloseTo((0.103 * length * beam) / 100, 3);
      expect(extents(mesh, 1)[1]).toBeCloseTo(((68 + 1.61 * bridgeHeight) * length) / 1000, 3);
      expect(mesh.some((s) => s.appearance === "star-wars:ih-" + livery)).toBe(true);
    }
  }
});
