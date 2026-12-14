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

const scale = 34.75 / 1000;

it("Millennium Falcon silhouette", async () => {
  const { prepare, build } = await fixture("falcon");
  const recipe = await prepare();
  for (const level of [0, 1, 2]) {
    const mesh = draws(recipe, await build(recipe, level));
    const [left, right] = extents(mesh, 0);
    expect(left / scale).toBeCloseTo(-374, 2);
    expect(right / scale).toBeCloseTo(367, 2);
    expect(extents(mesh, 2)).toEqual([-17.375, 17.375]);
    const hull = mesh.filter((d) => d.part === "hull");
    // Check the actual radius away from the cut-backs above each dock.
    for (const z of [-330, -215, 8, 129]) {
      const x = (section(hull, z * scale).at(-1)?.[1] ?? 0) / scale;
      expect(Math.hypot(x, z + 114)).toBeCloseTo(371, -1);
    }
    const outline = (z: number) => section(mesh, z * scale);
    const tip = outline(485),
      base = outline(356);
    expect(tip).toHaveLength(2);
    expect(base).toHaveLength(2);
    expect((tip[0]?.[1] ?? 0) / scale).toBeCloseTo(-44, 1);
    expect((tip[1]?.[0] ?? 0) / scale).toBeCloseTo(44, 1);
    expect((tip[1]?.[1] ?? 0) / scale).toBeLessThan(101);
    expect((base[1]?.[1] ?? 0) / scale).toBeGreaterThan(155);
    const fromAbove = (x: number, z: number) => axisHit(mesh, x * scale, z * scale, 1, 1);
    expect(fromAbove(0, 318)?.part).toBe("hull");
    expect(fromAbove(0, 374)).toBeUndefined();
    expect(fromAbove(-327, 189)?.part).toBe("cockpit");
    expect(fromAbove(327, 189)).toBeUndefined();
    expect(fromAbove(-80, 465)?.part).toBe("starboardMandible");
    expect(fromAbove(80, 465)?.part).toBe("portMandible");
    expect(fromAbove(160, 88)?.part).toBe("dish");
    expect(axisHit(mesh, -322 * scale, 26 * scale, 2, 1)?.part).toBe("cockpit");
  }
});

it("Millennium Falcon machinery", async () => {
  const { prepare, build } = await fixture("falcon");
  const recipe = await prepare();
  for (const level of [0, 1, 2]) {
    const mesh = draws(recipe, await build(recipe, level));
    for (const s of [-1, 1] as const) {
      const depth = (x: number, z: number) => {
        const hit = axisHit(mesh, x * scale, z * scale, 1, s);
        if (!hit) throw Error("Missing floor at " + String(x) + "," + String(z));
        return (s * hit.height) / scale;
      };
      for (const x of [220, -222, 285])
        expect(depth(x + 0.1, -125.8) - depth(x + 0.1, -114.1)).toBeGreaterThan(8);
      for (const [x, z] of [
        [154, 251],
        [106, 342],
        [-154, 251],
        [-106, 342],
      ] as const) {
        const floor = depth(x + 0.1, z + 0.07);
        expect(floor).toBeGreaterThan(4);
        expect(depth(x + 0.1, z + 25) - floor).toBeGreaterThan(0.35);
      }
      const recess = axisHit(mesh, 0.01 * scale, -114.1 * scale, 0, s);
      expect(recess?.part).toBe("docks");
      expect((s * (recess?.height ?? 0)) / scale).toBeGreaterThan(354);
      expect((s * (recess?.height ?? 0)) / scale).toBeLessThan(361);
    }
    // Resolve six independent apertures, including their own raised metal rims.
    const height = (x: number, z: number) => {
      const hit = axisHit(mesh, x * scale, z * scale, 1, 1);
      expect(hit?.part).toBe("engines");
      return (hit?.height ?? 0) / scale;
    };
    for (const [x, z] of [
      [-62, -254],
      [0, -268],
      [62, -254],
      [-92, -332],
      [0, -347],
      [92, -332],
    ] as const) {
      expect(height(x + 28, z) - height(x + 12, z + 1)).toBeGreaterThan(3);
      // No pale panel or radial supply line may break through a dark vent floor.
      for (const offset of [-15, -8, 8, 15]) {
        const finish = axisHit(mesh, (x + offset) * scale, (z + 7) * scale, 1, 1)?.appearance;
        expect(["star-wars:mf-carbon", "star-wars:mf-trench"]).toContain(finish);
      }
    }
    const glow = mesh.filter((d) => d.appearance === "star-wars:mf-core");
    expect(extents(glow, 0)[1] / scale).toBeGreaterThan(260);
    for (const x of [-215, -100, 0, 100, 215]) {
      const drive = axisHit(glow, x * scale, 0, 2, -1);
      expect(drive?.part).toBe("engines");
      expect(Math.hypot(x, (drive?.height ?? 0) / scale + 114)).toBeCloseTo(378, -1);
    }
    // Sample across multiple cells. The grille occludes part of the strip
    // at the nearer two levels, and its bars have a different pitch at each.
    const lights = Array.from({ length: 41 }, (_, i) =>
      axisHit(mesh, (i - 20.13) * 10 * scale, 0, 2, -1),
    );
    const visible = lights.filter((hit) => hit?.appearance === "star-wars:mf-core").length;
    expect(visible).toBeGreaterThan(lights.length * 0.5);
    if (level < 2) expect(visible).toBeLessThan(lights.length);
  }
});

it("Millennium Falcon construction", async () => {
  const { prepare, build, operation, input, control } = await fixture("falcon");
  const recipe = await prepare({ panelDensity: 100 });
  const { construction } = recipe;
  expect(construction.attachments).toHaveLength(2);
  const solidAt = (x: number, z: number) =>
    construction.colliders.some(
      (c) =>
        c.response === "solid" &&
        c.shape.kind === "box" &&
        Math.abs(x * scale - c.pose.position[0]) < c.shape.size[0] / 2 &&
        Math.abs(z * scale - c.pose.position[2]) < c.shape.size[2] / 2,
    );
  expect(solidAt(0, 375)).toBe(false);
  for (const x of [-80, 80]) expect(solidAt(x, 375)).toBe(true);
  const counts = [];
  for (const level of [0, 1, 2]) {
    const built = await build(recipe, level);
    const mesh = draws(recipe, built);
    const total = triangleCount(built);
    expect(total).toBeLessThan([46000, 14500, 4700][level] ?? 0);
    expect(built.geometry.length).toBeLessThanOrEqual([76, 41, 31][level] ?? 0);
    counts.push(total);
    expect(new Set(mesh.map((d) => d.part))).toEqual(new Set(construction.parts.map((p) => p.id)));
    const docks = mesh.filter((d) => d.part === "docks");
    for (const port of construction.attachments) {
      const [x, y, z] = port.pose.position;
      expect(port.part).toBe("docks");
      expect(x).toBeCloseTo(extents(docks, 0)[x < 0 ? 0 : 1], 4);
      // The attachment is centred in free space at the seal plane, with a ring around it.
      expect(axisHit(docks, y + 31 * scale, z, 0, x < 0 ? -1 : 1)?.height).toBeCloseTo(x, 3);
    }
  }
  expect(counts[0]).toBeGreaterThan(30000);
  expect(counts[2]).toBeLessThan((counts[0] ?? 0) * 0.14);
  for (const resource of ["triangles", "bytes", "work"]) {
    const lease = { ...budget, [resource]: 0 };
    const stop = { kind: "Unknown", reason: "BudgetExceeded" };
    await expect(operation.prepare({ ...input, budget: lease }, control)).resolves.toMatchObject(
      stop,
    );
    await expect(
      operation.build({ prepared: recipe, budget: lease, level: 0, token: input.token }, control),
    ).resolves.toMatchObject(stop);
  }
  await expect(
    operation.build(
      { prepared: recipe, budget, level: 1, token: input.token },
      { signal: AbortSignal.abort() },
    ),
  ).rejects.toMatchObject({ name: "AbortError" });
  for (const params of [
    { length: 45.01 },
    { beam: 89 },
    { dish: "oval" },
    { dishAngle: 61 },
    { panelDensity: -1 },
    { livery: "republic" },
    { design: "star-wars:venator-v1" },
    { cockpitSide: 1 },
  ]) {
    await expect(prepare(params)).rejects.toMatchObject({ code: "InvalidRequirement" });
  }
});

it("Millennium Falcon variations", async () => {
  const { prepare, build } = await fixture("falcon");
  const standard = await prepare();
  const geometry = geometryDigest(await build(standard, 0));
  expect(geometryDigest(await build(await prepare(), 0))).toBe(geometry);
  expect(geometryDigest(await build(await prepare({}, 911), 0))).not.toBe(geometry);
  const dark = await prepare({
    runningLights: false,
    weathering: 0,
    engineGlow: 0,
    livery: "blue",
  });
  const unlit = await build(dark, 0);
  expect(geometryDigest(unlit)).toBe(geometry);
  expect(draws(dark, unlit).some((d) => d.appearance === "star-wars:mf-window")).toBe(false);
  for (const [length, beam, dish, dishAngle, livery, panelDensity, seed] of [
    [26, 90, "rectangular", 53, "graphite", 0, 2603],
    [45, 110, "round", 60, "blue", 100, 911],
    [35.978, 97.5, "rectangular", 0, "classic", 39, 1729],
  ] as const) {
    const recipe = await prepare({ length, beam, dish, dishAngle, livery, panelDensity }, seed);
    const t = (Math.PI * dishAngle) / 180;
    const h = 90 + (dish === "rectangular" ? 26 : 46) * Math.cos(t) + 25 * Math.sin(t);
    for (const level of [0, 1, 2]) {
      const mesh = draws(recipe, await build(recipe, level));
      const [a, b] = extents(mesh, 2);
      expect(b - a).toBeCloseTo(length, 4);
      expect(extents(mesh, 0)[0]).toBeCloseTo((-0.374 * length * beam) / 100, 4);
      expect(extents(mesh, 1)[1]).toBeCloseTo((h * length) / 1000, 4);
      expect(mesh.some((d) => d.appearance === "star-wars:mf-" + livery)).toBe(true);
      expect(section(mesh, 0.4 * length)).toHaveLength(2);
      expect(axisHit(mesh, 0, 0.39 * length, 1, 1)).toBeUndefined();
    }
  }
});
