import { expect, it } from "vitest";
import { composePoses } from "@scenurgy/asset-sdk";
import type { BuiltAsset, PreparedAsset } from "@scenurgy/asset-sdk";
import {
  axisHit,
  budget,
  draws,
  extents,
  fixture,
  geometryDigest,
  section,
  triangleCount,
} from "./starship-probes";

const levels = [0, 1, 2] as const;

/** @param recipe - Sealed construction. @param built - Actual indexed output.
 * Recompute visible coverage, including omissions. The SDK checks that every
 * promised part is covered. The converse also catches phantom optional hits.
 */
function coverage(recipe: PreparedAsset, built: BuiltAsset): void {
  const selected = draws(recipe, built);
  const declared = recipe.construction.lods[built.level];
  expect(new Set(selected.map((d) => d.part))).toEqual(new Set(declared?.exactParts));
  const groups = new Map(recipe.construction.parts.map((p) => [String(p.id), p]));
  const lenses = new Set(
    recipe.construction.slots.filter((s) => s.substance === "star-wars:lens").map((s) => s.id),
  );
  for (const part of groups.values()) {
    if (part.id !== "hull" && (!part.parent || !groups.has(part.parent)))
      throw Error("Broken parent of " + part.id);
  }
  expect(recipe.construction.slots.every((s) => s.optical.kind === "opaque")).toBe(true);
  expect(
    selected.filter((s) => s.appearance.endsWith("-core")).every((s) => lenses.has(s.range.slot)),
  ).toBe(true);
  // Selection is more granular than render grouping. Each emitter has its own
  // slot even when all five share one material, one draw and one index buffer.
  const emitters = selected.filter((s) => s.appearance.endsWith("-core"));
  expect(new Set(emitters.map((d) => d.mesh)).size).toBe(1);
  expect(new Set(emitters.map((d) => d.part)).size).toBe(5);
  expect(selected.length).toBeGreaterThan(5 * built.geometry.length);
}

it("Munificent silhouette", async () => {
  const { prepare, build } = await fixture("munificent");
  // A kilometre-long specimen turns the side-elevation stations directly
  // into metres. Use the scene contract for scaling in the other probes.
  const p = await prepare({ length: 1000 });
  for (const l of levels) {
    const m = draws(p, await build(p, l));
    expect(extents(m, 0)).toEqual([-380, 380]);
    expect(extents(m, 1)).toEqual([-137, 142]);
    expect(extents(m, 2)).toEqual([-500, 500]);
    const front = section(m, 461);
    expect(front).toHaveLength(2);
    expect(front[0]?.[1]).toBeLessThan(-28);
    expect(front[1]?.[0]).toBeGreaterThan(28);
    // The open tail must expose the nozzles. Reject a single continuous
    // canopy even if the outer extents match all six silhouette extrema.
    expect(section(m, -450).every(([a, b]) => b < -60 || a > 60)).toBe(true);
    for (const z of [-450, 461]) expect(axisHit(m, 0, z, 1, 1)).toBeUndefined();
    for (const s of [-1, 1] as const) {
      const leaf = s < 0 ? "portShell" : "starboardShell";
      // Straddle every shoulder break that would otherwise vanish on the
      // coarse loft. Keeping a part somewhere in the mesh is insufficient
      // if the same physical point suddenly hits its neighbour at distance.
      const cover = s < 0 ? "hood.port" : "hood.starboard";
      for (const [boundary, owner, first] of [
        [44, leaf, 0],
        [110, leaf, 1],
        [-310, cover, 1],
      ] as const) {
        expect(axisHit(m, s * 90, boundary - 1, 1, 1)?.part).toBe(owner + ".bay" + String(first));
        expect(axisHit(m, s * 90, boundary + 1, 1, 1)?.part).toBe(
          owner + ".bay" + String(first + 1),
        );
      }
      expect(axisHit(m, 50, 210, 0, s)).toMatchObject({
        part: leaf + ".badge",
        appearance: "star-wars:mun-ceramic",
      });
      expect(axisHit(m, 0, -239, 1, s)?.part).toBe(s < 0 ? "fins.lower.crown" : "fins.upper.crown");
    }
    expect(axisHit(m, 0, 325, 1, 1)?.part).toBe("bridge.head.mast325");
  }
  for (const c of p.construction.colliders) {
    if (c.response !== "solid" || c.shape.kind !== "box")
      throw Error("Expected independent box stock");
    const [x, , z] = c.pose.position;
    const [w, , d] = c.shape.size;
    if (z + d / 2 > 425) expect(Math.abs(x) - w / 2).toBeGreaterThan(26);
  }
});

it("Munificent machinery", async () => {
  const { prepare, build } = await fixture("munificent");
  const p = await prepare({ length: 1000 });
  for (const l of levels) {
    const b = await build(p, l);
    coverage(p, b);
    const m = draws(p, b);
    for (const [x, y, drive] of [
      [0, 37, "upper"],
      [-28, 0, "portInner"],
      [28, 0, "starboardInner"],
      [-76, -2, "portOuter"],
      [76, -2, "starboardOuter"],
    ] as const) {
      const part = "engines." + drive + ".nozzle";
      expect(axisHit(m, x, y, 2, -1)).toMatchObject({
        part: part + ".core",
        appearance: "star-wars:mun-core",
      });
      // A distinct opaque ring surrounds the emitter. Its relative
      // position distinguishes a recessed source from a flat decal.
      const rim = axisHit(m, x + (Math.abs(x) === 76 ? 12.8 : 14.6), y, 2, -1);
      expect(rim?.part).toBe(part);
      expect(rim?.height).toBeLessThan(axisHit(m, x, y, 2, -1)?.height ?? -Infinity);
    }
    for (let i = 0; i < 5; i++) {
      const z = -149 + i * 28.4;
      for (const side of [-1, 1] as const)
        expect(axisHit(m, 0, z, 0, side)?.part).toBe(
          "waist.link" + String(i + 1) + (side < 0 ? ".port" : ".starboard"),
        );
      if (i < 4) expect(axisHit(m, 0, z + 14.2, 0, -1)).toBeUndefined();
    }
    const eye = axisHit(m, 0.1, 102.5, 2, 1);
    expect(eye).toMatchObject({
      part: l === 0 ? "bridge.head.visor.pane4-3" : "bridge.head.visor",
      appearance: "star-wars:mun-mint",
    });
    const behind = axisHit(
      m.filter((d) => d.part !== eye?.part),
      0.1,
      102.5,
      2,
      1,
    );
    expect(behind?.height).toBeLessThan(eye?.height ?? -Infinity);
  }
});

it("Munificent construction", async () => {
  const { prepare, build, input, operation, control } = await fixture("munificent");
  const p = await prepare();
  const port = p.construction.attachments[0];
  if (!port) throw Error("Required ventral port is missing");
  let pose = port.pose;
  let owner: string | undefined = port.part;
  // Compose through every parent. Reading the port translation directly would
  // accidentally pass for older assets whose parts all have identity transforms.
  while (owner) {
    const match = p.construction.parts.find((part) => part.id === owner);
    if (!match) throw Error("Cannot resolve port " + owner);
    pose = composePoses(match.pose, pose);
    owner = match.parent;
  }
  expect(pose.position[1]).toBeCloseTo(-49.5, 4);
  expect(pose.position[2]).toBeCloseTo(119.625, 4);
  const request = { token: input.token, prepared: p, level: 0, budget };
  const retry = await prepare();
  expect(retry.digest).toBe(p.digest);
  let previous = Infinity;
  for (const l of levels) {
    const b = await build(p, l);
    const count = triangleCount(b);
    const cpu = b.geometry.reduce(
      (n, g) => n + g.indices.byteLength + g.positions.byteLength + g.normals.byteLength,
      0,
    );
    const vertices = b.geometry.reduce((n, g) => n + g.positions.length / 3, 0);
    expect(count).toBeLessThan(previous * 0.6);
    expect(count).toBeGreaterThan([29000, 11000, 4000][l] ?? 0);
    expect(count).toBeLessThan([40000, 15500, 6000][l] ?? 0);
    expect(cpu).toBeLessThan([2250000, 870000, 340000][l] ?? 0);
    expect(vertices).toBeLessThan(count * 2.2);
    expect(b.geometry.length).toBeLessThan([90, 55, 42][l] ?? 0);
    expect(b.geometry.every((g) => g.indices instanceof Uint16Array)).toBe(true);
    expect(geometryDigest(await build(retry, l))).toBe(geometryDigest(b));
    const hit = axisHit(draws(p, b), pose.position[0], pose.position[2], 1, -1);
    expect(hit?.height).toBeCloseTo(pose.position[1], 4);
    expect(hit?.part).toBe(port.part);
    expect(p.construction.lods[l]?.ports).toContain(port.id);
    previous = count;
  }
  const ceiling = p.construction.lods[0];
  if (!ceiling) throw Error("Missing reference level");
  for (const limit of [
    { work: 17 },
    { bytes: ceiling.maxBytes - 1 },
    { triangles: ceiling.maxTriangles - 1 },
  ]) {
    const allowance = { ...budget, ...limit };
    const over = { kind: "Unknown", reason: "BudgetExceeded" };
    await expect(
      operation.prepare({ ...input, budget: allowance }, control),
    ).resolves.toMatchObject(over);
    await expect(
      operation.build({ ...request, budget: allowance }, control),
    ).resolves.toMatchObject(over);
  }
  await expect(operation.build({ ...request, level: 3 }, control)).resolves.toMatchObject({
    kind: "Unknown",
    reason: "Unsupported",
  });
  await expect(operation.build(request, { signal: AbortSignal.abort() })).rejects.toMatchObject({
    name: "AbortError",
  });
});

it("Munificent variations", async () => {
  const { prepare, build } = await fixture("munificent");
  const standard = await prepare();
  const near = await build(standard, 0);
  const dark = await prepare({ runningLights: false, engineGlow: 0, weathering: 0 });
  expect(geometryDigest(await build(dark, 0))).toBe(geometryDigest(near));
  expect(geometryDigest(await build(await prepare({}, 911), 0))).not.toBe(geometryDigest(near));
  const sparse = await prepare({ panelDensity: 0 });
  expect(triangleCount(await build(sparse, 0))).toBeLessThan(triangleCount(near));
  // None of the gallery presets has this short, broad hull with a clipped
  // span and tall fins. Preserve the geometrical relationships out of sample.
  for (const opts of [
    {
      length: 630,
      beam: 115,
      wingSpan: 70,
      finHeight: 130,
      livery: "graphite",
      insignia: false,
      panelDensity: 0,
    },
    {
      length: 1000,
      beam: 85,
      wingSpan: 125,
      finHeight: 65,
      livery: "banking",
      insignia: true,
      panelDensity: 100,
    },
  ]) {
    const p = await prepare({ ...opts, runningLights: false }, opts.insignia ? 911 : 2603);
    const k = opts.length / 1000;
    const x = (k * opts.beam) / 100;
    expect(p.construction.parts.some((part) => part.id.endsWith(".badge"))).toBe(opts.insignia);
    for (const l of levels) {
      const b = await build(p, l);
      coverage(p, b);
      const m = draws(p, b);
      expect(extents(m, 0)[1]).toBeCloseTo((x * 380 * opts.wingSpan) / 100, 3);
      expect(extents(m, 1)[0]).toBeCloseTo(-k * (54 + (83 * opts.finHeight) / 100), 3);
      expect(extents(m, 1)[1]).toBeCloseTo(k * Math.max(142, 55 + (83 * opts.finHeight) / 100), 3);
      expect(axisHit(m, 0, 461 * k, 1, 1)).toBeUndefined();
      expect(axisHit(m, 0.1 * x, 102.5 * k, 2, 1)?.appearance).toBe("star-wars:mun-glass");
      expect(m.some((d) => d.part.endsWith(".badge"))).toBe(opts.insignia);
      expect(m.some((d) => d.appearance === "star-wars:mun-" + opts.livery)).toBe(true);
      expect(m.some((d) => d.appearance === "star-wars:mun-core")).toBe(true);
    }
  }
  for (const params of [
    { wingSpan: 69.99 },
    { finHeight: 130.01 },
    { design: "star-wars:venator-v1" },
  ])
    await expect(prepare(params)).rejects.toMatchObject({ code: "InvalidRequirement" });
});
