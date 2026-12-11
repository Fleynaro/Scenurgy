import { expect, it } from "vitest";
import {
  fixture,
  draws,
  extents,
  section,
  dorsalHit,
  triangleCount,
  geometryDigest,
  budget,
} from "./starship-probes";

it("Venator silhouette", async () => {
  const { prepare, build } = await fixture("venator");
  const recipe = await prepare({ length: 1000 });
  for (const level of [0, 1, 2]) {
    const geometry = await build(recipe, level);
    const surfaces = draws(recipe, geometry);
    expect(extents(surfaces, 0)).toEqual([-241, 241]);
    expect(extents(surfaces, 2)).toEqual([-500, 500]);
    expect(extents(surfaces, 1)).toEqual([-65, 175]);
    // The nose is a single prow. Four changes of slope form the inset side bays.
    expect(section(surfaces, 480)).toHaveLength(1);
    const edge = (z: number) => section(surfaces, z).at(-1)?.[1] ?? 0;
    expect(edge(-295)).toBe(241);
    expect(edge(-120)).toBeCloseTo(119, 2);
    expect(edge(-20)).toBeCloseTo(166, 2);
    expect(edge(450)).toBeLessThan(48);
    const wings = surfaces.filter((x) => x.part.endsWith("Wing"));
    for (const x of [-76, 76]) {
      const emblem = wings.filter((s) => s.range.slot.endsWith(".gold"));
      expect(dorsalHit(emblem, x, 68)?.height).toBeGreaterThan(18);
    }
    // A coarse diagonal across the swept fin can bury the recognition bars.
    // Probe the actual visible surface at several interior points of every bar.
    const bars = wings.filter(
      (s) => s.range.slot.endsWith(".stripe") || s.range.slot.endsWith(".faded"),
    );
    for (const [x, front] of [
      [132, -201],
      [151, -220],
      [170, -239],
      [189, -257],
      [208, -275],
    ] as const) {
      for (const z of [-299, (front - 299) / 2, front]) {
        const paint = dorsalHit(bars, x, z)?.height;
        expect(paint, "missing painted fin").toBeDefined();
        expect(dorsalHit(wings, x, z)?.height, "occluded stripe " + [level, x, z].join("/")).toBe(
          paint,
        );
      }
    }
    // Intersection at the two observation decks should have daylight on the centre line.
    const towers = surfaces.filter((s) => s.part === "bridge");
    const centre = dorsalHit(towers, 0.1, -211)?.height ?? 0;
    for (const x of [-24, 24]) {
      const crown = dorsalHit(towers, x, -211)?.height ?? 0;
      expect(crown).toBeGreaterThan(157);
      expect(crown - centre).toBeGreaterThan(32);
    }
    // Isolate actual glowing exit discs: four staggered pairs share no vertices.
    const cores = surfaces.filter((s) => s.part === "engines" && s.range.slot.endsWith(".core"));
    for (const [end, x] of [
      [-500, 49],
      [-451, 40],
      [-443, 107],
      [-396, 85],
    ] as const) {
      const xs: number[] = [];
      for (const { mesh } of cores)
        for (const idx of mesh.indices) {
          const z = mesh.positions[3 * idx + 2] ?? Infinity;
          if (z >= end && z < end + 6) xs.push(mesh.positions[3 * idx] ?? NaN);
        }
      expect(xs.length).toBeGreaterThan(3);
      const right = xs.filter((v) => v > 0),
        left = xs.filter((v) => v < 0);
      expect(Math.abs((Math.max(...right) + Math.min(...right)) / 2 - x)).toBeLessThan(1.5);
      expect(Math.abs((Math.max(...left) + Math.min(...left)) / 2 + x)).toBeLessThan(1.5);
    }
  }
});

it("Venator hangar", async () => {
  const { prepare, build } = await fixture("venator");
  for (const bayOpening of [0, 37, 100]) {
    const recipe = await prepare({ length: 1000, bayOpening });
    for (const level of [0, 1, 2]) {
      const surfaces = draws(recipe, await build(recipe, level));
      const lids = surfaces.filter((s) => s.part === "hangar");
      const planes = recipe.construction.colliders.filter(
        (c) => c.part === "hangar" && c.response === "solid" && c.pose.position[0] > 0,
      );
      expect(planes.length).toBeGreaterThan(4);
      for (const proxy of planes) {
        if (proxy.response !== "solid" || proxy.shape.kind !== "box")
          throw Error("Expected paired contact stock");
        const [x, , z] = proxy.pose.position;
        const pieces = section(lids, z);
        expect(pieces.length).toBe(bayOpening ? 2 : 1);
        const aperture = x - proxy.shape.size[0] / 2;
        expect(aperture).toBeCloseTo((pieces.at(-1)?.[1] ?? 0) * 0.009 * bayOpening, 3);
        if (bayOpening) expect(pieces.at(-1)?.[0]).toBeCloseTo(aperture, 3);
        const hit = dorsalHit(surfaces, 0.3, z);
        expect(hit?.part).toBe(bayOpening ? "hull" : "hangar");
        if (bayOpening) expect(hit?.height).toBeCloseTo(0, 3);
        else expect(hit?.height).toBeGreaterThan(16);
      }
    }
  }
});

it("Venator construction", async () => {
  const { prepare, build, operation, input, control } = await fixture("venator");
  const recipe = await prepare({ panelDensity: 100, bayOpening: 100 });
  const sizes: number[] = [];
  for (const level of [0, 1, 2]) {
    const output = await build(recipe, level);
    const surfaces = draws(recipe, output);
    const n = triangleCount(output);
    expect(n).toBeLessThan([45000, 15000, 4500][level] ?? 0);
    expect(output.geometry.length).toBeLessThanOrEqual(80);
    sizes.push(n);
    expect(new Set(surfaces.map((s) => s.part))).toEqual(
      new Set(recipe.construction.parts.map((p) => p.id)),
    );
    const dock = recipe.construction.attachments[0];
    expect(dock?.pose.position[1]).toBeCloseTo(extents(surfaces, 1)[0], 3);
  }
  expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
  expect(sizes[2]).toBeLessThan((sizes[0] ?? 0) * 0.14);
  for (const resource of ["triangles", "work", "bytes"]) {
    const denied = { ...budget, [resource]: 0 };
    const expected = { kind: "Unknown", reason: "BudgetExceeded" };
    await expect(operation.prepare({ ...input, budget: denied }, control)).resolves.toMatchObject(
      expected,
    );
    await expect(
      operation.build({ prepared: recipe, budget: denied, token: input.token, level: 0 }, control),
    ).resolves.toMatchObject(expected);
  }
  for (const params of [
    { length: 849 },
    { beam: 115 },
    { bridgeHeight: 80 },
    { panelDensity: 112 },
    { engineGlow: -1 },
    { bayOpening: 101 },
    { design: "star-wars:arclight-v1" },
    { engineCount: 4 },
    { insignia: null },
    { livery: "brown" },
  ]) {
    await expect(prepare(params)).rejects.toMatchObject({ code: "InvalidRequirement" });
  }
  await expect(operation.prepare(input, { signal: AbortSignal.abort() })).rejects.toMatchObject({
    name: "AbortError",
  });
});

it("Venator variations", async () => {
  const { prepare, build } = await fixture("venator");
  const original = await prepare();
  const shape = geometryDigest(await build(original, 0));
  expect(geometryDigest(await build(await prepare(), 0))).toBe(shape);
  expect(geometryDigest(await build(await prepare({}, 911), 0))).not.toBe(shape);
  const refinish = await prepare({ livery: "graphite", runningLights: false });
  const grey = await build(refinish, 0);
  expect(geometryDigest(grey)).toBe(shape);
  expect(draws(refinish, grey).some((s) => s.appearance === "star-wars:vnt-graphite")).toBe(true);
  for (let i = 0; i < 18; i++) {
    const length = i === 0 ? 850 : i === 1 ? 1450 : 877.3 + ((109 * i) % 570);
    const beam = i === 0 ? 110 : 90 + ((i * 11) % 21);
    const bridgeHeight = i === 0 ? 115 : 85 + ((i * 7) % 31);
    const recipe = await prepare(
      {
        length,
        beam,
        bridgeHeight,
        livery: i % 2 ? "scarlet" : "cobalt",
        insignia: false,
        bayOpening: (i * 29) % 101,
        panelDensity: i === 1 ? 0 : (i * 37) % 101,
        engineGlow: i * 5,
      },
      i % 2 ? 2603 : 911,
    );
    const mesh = draws(recipe, await build(recipe, i % 3));
    const [a, b] = extents(mesh, 2);
    expect(b - a).toBeCloseTo(length, 3);
    expect(extents(mesh, 0)[1]).toBeCloseTo((0.241 * length * beam) / 100, 3);
    expect(extents(mesh, 1)[1]).toBeCloseTo(((44 + (131 * bridgeHeight) / 100) * length) / 1000, 3);
    expect(
      dorsalHit(
        mesh.filter((s) => s.part === "portWing" && s.range.slot.endsWith(".gold")),
        (-76 * length * beam) / 100000,
        (68 * length) / 1000,
      ),
    ).toBeUndefined();
  }
});
