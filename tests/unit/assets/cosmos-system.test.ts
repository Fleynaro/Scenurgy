import { describe, expect, it, vi } from "vitest";
import type { GalleryBuilder, GalleryMesh, GalleryValues } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import gallery from "@scenurgy/cosmos-pack/gallery";
import {
  composeSpaceSystem,
  decodeSpaceLayout,
  makeSystemGallery,
  spaceSystemExamples,
} from "@scenurgy/cosmos-pack/system";
import type { SpaceBody, SpaceLayout } from "@scenurgy/cosmos-pack/system";

const unit: GalleryMesh = {
  part: "core",
  material: "dust",
  color: [0.1, 0.2, 0.3],
  positions: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]),
  normals: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]),
  indices: new Uint16Array([0, 1, 2]),
  surfaces: [
    { part: "face", slot: parseLocalId("deposit", "fixture"), firstIndex: 0, indexCount: 3 },
  ],
};

// This provider does not belong to any known body family. A complete fixture
// carrying an extra toggle, integer seed and non-integral range exercises SDK admission.
function tracer(
  build: GalleryBuilder["build"] = () => ({ meshes: [unit], facts: { primaryRadius: 1 } }),
): GalleryBuilder {
  return {
    id: "probe",
    name: "Research probe",
    category: "Test",
    description: "Synthetic independently injected child",
    tags: [],
    fields: [
      {
        key: "lod",
        kind: "select",
        label: "Detail",
        options: ["near", "mid", "far"].map((value) => ({ value, label: value })),
      },
      { key: "seed", kind: "range", label: "Seed", min: 0, max: 0xffff_ffff, step: 1 },
      { key: "albedo", kind: "range", label: "Albedo", min: 0, max: 1, step: 0.1 },
      { key: "glow", kind: "toggle", label: "Glow" },
    ],
    presets: [0.2, 0.7].map((albedo) => ({
      name: String(albedo),
      description: "Probe",
      values: { lod: "near", seed: 13, albedo, glow: false },
    })),
    build,
  };
}

function point(id: string, x = 0, radiusM = 1): SpaceBody {
  return { id, builder: "probe", atM: [x, 0, 0], radiusM };
}
const layout: SpaceLayout = { metresPerUnit: 1, bodies: [point("A")] };

describe("Space system | injected geometry, scales and constraints", () => {
  it("separates SI truth from projection and rotates normals without scaling or translation", async () => {
    const source = tracer();
    const request: SpaceLayout = {
      metresPerUnit: 2,
      originM: [1e16, 0, 0],
      bodies: [
        { ...point("moon", 6, 2), parent: "primary", rotationDeg: [0, 0, 90] },
        point("primary", 1e16, 4),
      ],
    };
    const result = await composeSpaceSystem([source], request);
    const first = result.model.meshes[0];
    expect(result.placements[0]).toMatchObject({
      id: "moon",
      centerM: [1e16 + 6, 0, 0],
      relativeM: [6, 0, 0],
      displayCenter: [3, 0, 0],
      displayRadius: 1,
    });
    expect(first?.positions.slice(0, 3)).toEqual(new Float32Array([3, 1, 0]));
    expect(first?.normals?.[0]).toBeCloseTo(0);
    expect(first?.normals?.[1]).toBeCloseTo(1);
    expect(first?.surfaces?.[0]).toMatchObject({
      slot: "moon.deposit",
      part: "moon.face",
      firstIndex: 0,
      indexCount: 3,
    });
    expect(result.model.meshes[1]?.surfaces?.[0]?.slot).toBe("primary.deposit");
    expect(unit.positions[0]).toBe(1);
    const atlas = await composeSpaceSystem([source], {
      ...request,
      projection: "atlas",
      atlas: { referenceRadiusM: 2, referenceSize: 0.4, distancePower: 0.5, sizePower: 0.25 },
    });
    expect(atlas.placements[0]?.centerM).toEqual(result.placements[0]?.centerM);
    expect(atlas.placements[0]?.displayCenter[0]).toBeCloseTo(Math.sqrt(3));
    expect(atlas.placements[0]?.displayRadius).toBe(0.4);
  });

  it("rebases before applying sub-ULP offsets far beyond Earth distances", async () => {
    const { placements } = await composeSpaceSystem([tracer()], {
      metresPerUnit: 2,
      minimumGapM: 2,
      originM: [1e22, 0, 0],
      bodies: [point("A", 1e22), { ...point("B", 4), parent: "A" }],
    });
    expect(placements[1]?.offsetM).toEqual([4, 0, 0]);
    expect(placements[1]?.displayCenter).toEqual([2, 0, 0]);
  });

  it("honours forward references and inclined orbits in the Gallery's Y-up frame", async () => {
    const req: SpaceLayout = {
      metresPerUnit: 1,
      bodies: [
        {
          id: "M",
          builder: "probe",
          parent: "P",
          radiusM: 1,
          orbit: { semiMajorAxisM: 10, meanAnomalyDeg: 90, inclinationDeg: 90 },
        },
        point("P", 5),
      ],
    };
    const { placements, model } = await composeSpaceSystem([tracer()], {
      ...req,
      showOrbits: true,
    });
    expect(placements[0]?.centerM[0]).toBeCloseTo(5);
    expect(placements[0]?.centerM[1]).toBeCloseTo(10);
    expect(placements[0]?.centerM[2]).toBeCloseTo(0);
    expect(model.meshes.find((m) => m.part === "M.orbit-guide")?.indices.length).toBe(96 * 6);
    expect((await composeSpaceSystem([tracer()], req)).model.meshes).toHaveLength(2);
  });

  it("preserves complete selected presets, instance overrides and named deterministic seeds", async () => {
    const seen: GalleryValues[] = [];
    const source = tracer((values) => {
      seen.push(values);
      return { meshes: [unit] };
    });
    const bodies: SpaceBody[] = [
      { ...point("b"), preset: 1, values: { glow: true, seed: 15 } },
      { ...point("a"), values: { albedo: 0.3 } },
    ];
    const a = await composeSpaceSystem([source], { ...layout, seed: 773, lod: "far", bodies });
    const b = await composeSpaceSystem([source], {
      ...layout,
      seed: 773,
      lod: "far",
      bodies: [...bodies].reverse(),
    });
    expect(a).toEqual(b);
    expect(seen[1]).toEqual({ glow: true, lod: "far", seed: 15, albedo: 0.7 });
    expect(seen[0]).toMatchObject({ glow: false, lod: "far", albedo: 0.3 });
    expect(seen[0]?.seed).not.toBe(13);
    expect(seen.slice(0, 2)).toEqual(seen.slice(2));
    expect(source.presets[1]?.values).toMatchObject({ glow: false, seed: 13, lod: "near" });
  });

  it("allocates one focal body before construction; declared weight and pins resolve independently", async () => {
    const seen: GalleryValues[] = [];
    const child = tracer((values) => {
      seen.push(values);
      return { meshes: [unit] };
    });
    const bodies = Array.from({ length: 12 }, (_, i) => point("p" + String(10 + i), i, i + 1));
    const result = await composeSpaceSystem([child], {
      ...layout,
      lod: "near",
      bodies: [{ ...point("focus"), detailWeight: 20 }, ...bodies],
    });
    expect(result.model.facts).toMatchObject({ nearBodies: 1, midBodies: 8, farBodies: 4 });
    expect(seen).toHaveLength(13);
    expect(seen[0]?.lod).toBe("near");
    expect(seen[1]?.lod).toBe("far");
    expect(seen[12]?.lod).toBe("mid");
    const pinned = await composeSpaceSystem([child], {
      ...layout,
      lod: "near",
      bodies: [{ ...point("focus"), values: { lod: "near" } }, ...bodies],
    });
    expect(pinned.model.facts?.nearBodies).toBe(1);
    expect(seen[13]?.lod).toBe("near");
  });

  it("enforces the SI gap against measured outlying geometry even in compressed charts", async () => {
    const ring = { ...unit, positions: new Float32Array([3, 0, 0, 0, 1, 0, 0, 0, 1]) };
    const source = tracer(() => ({ meshes: [ring], facts: { primaryRadius: 1 } }));
    const bodies = [point("a"), point("b", 5)];
    await expect(
      composeSpaceSystem([source], { ...layout, bodies, projection: "atlas", minimumGapM: 0 }),
    ).rejects.toThrow(/minimumGapM/);
    expect((await composeSpaceSystem([source], { ...layout, bodies })).placements).toHaveLength(2);
  });

  it("rejects cycles, dependency mismatches, bad late patches and collisions before any child work", async () => {
    const build = vi.fn(() => ({ meshes: [unit] }));
    const source = tracer(build);
    const a = point("A"),
      b = point("B", 1);
    const cases: readonly SpaceLayout[] = [
      { ...layout, bodies: [a, a] },
      {
        ...layout,
        bodies: [
          { ...a, parent: "B" },
          { ...b, parent: "A" },
        ],
      },
      { ...layout, bodies: [a, { ...b, parent: "missing" }] },
      { ...layout, bodies: [a, { ...b, builder: "other" }] },
      { ...layout, bodies: [a, { ...b, preset: 45 }] },
      { ...layout, bodies: [a, { ...b, values: { glow: 1 } }] },
      { ...layout, bodies: [a, { ...b, values: { albedo: 0.25 } }] },
      { ...layout, bodies: [a, { ...b, values: { glowExtra: true } }] },
      { ...layout, bodies: [a, b], minimumGapM: 0 },
      { ...layout, bodies: [point("far", 1e22)] },
      { ...layout, bodies: Array.from({ length: 65 }, (_, i) => point("P" + String(i))) },
      { ...layout, metresPerUnit: Number.NaN },
      { ...layout, sky: { preset: 0 } },
    ];
    for (const bad of cases) await expect(composeSpaceSystem([source], bad)).rejects.toThrow();
    await expect(
      composeSpaceSystem([source], {
        ...layout,
        lod: "near",
        bodies: [
          { ...a, values: { lod: "near" } },
          { ...b, values: { lod: "near" } },
        ],
      }),
    ).rejects.toThrow(/ceiling/);
    expect(build).not.toHaveBeenCalled();
    expect(() => makeSystemGallery([source, source])).toThrow(/duplicate/);
    expect(() => makeSystemGallery([{ ...source, id: "space-system" }])).toThrow(/Recursive/);
  });

  it("rejects malformed or oversized layouts rather than dropping unknown requirements", () => {
    for (const text of [
      '{"metresPerUnit":1,"metresPerUnit":2,"bodies":[]}',
      JSON.stringify({ ...layout, foo: true }),
      JSON.stringify({ ...layout, bodies: [{ ...point("P"), atM: [1, 2] }] }),
      JSON.stringify({
        ...layout,
        bodies: [{ ...point("P"), orbit: { semiMajorAxisM: 1, meanAnomalyDeg: 0 } }],
      }),
      JSON.stringify({
        ...layout,
        bodies: [
          {
            id: "p",
            builder: "probe",
            radiusM: 1,
            orbit: { semiMajorAxisM: 2, meanAnomalyDeg: 0, eccentricity: 1 },
          },
        ],
      }),
      " ".repeat(32768) + JSON.stringify(layout),
    ])
      expect(() => decodeSpaceLayout(text)).toThrow();
  });

  it("refuses malformed child geometry and verifies the final aggregate triangle budget", async () => {
    for (const mesh of [
      { ...unit, positions: new Float32Array([NaN, 0, 1]) },
      { ...unit, indices: new Uint16Array([0, 1, 12]) },
      { ...unit, surfaces: [] },
      { ...unit, background: true },
    ])
      await expect(
        composeSpaceSystem([tracer(() => ({ meshes: [mesh] }))], layout),
      ).rejects.toThrow();
    const repeated = {
      ...unit,
      surfaces: [
        { part: "sample", slot: parseLocalId("sample", ""), firstIndex: 0, indexCount: 600000 },
      ],
      indices: new Uint16Array(600000),
    };
    await expect(
      composeSpaceSystem([tracer(() => ({ meshes: [repeated] }))], {
        ...layout,
        bodies: [point("a"), point("b")],
      }),
    ).rejects.toThrow(/budget/);
  });
});

describe("Space system | installed Cosmos providers", () => {
  const sources = gallery.filter((b) => b.id !== "space-system");
  const system = makeSystemGallery(sources);
  const controls = system.presets[0]?.values;
  if (!controls || typeof controls.layout !== "string")
    throw new Error("Missing Solar System recipe");
  const solar = decodeSpaceLayout(controls.layout);

  it("exports complete editable examples and the Sun plus eight physically distinct planets", async () => {
    expect(system.presets.map((p) => p.name)).toEqual(spaceSystemExamples.map((p) => p.name));
    expect(solar.bodies.map((b) => b.id)).toEqual([
      "Sun",
      "Mercury",
      "Venus",
      "Earth",
      "Mars",
      "Jupiter",
      "Saturn",
      "Uranus",
      "Neptune",
    ]);
    const earth = solar.bodies.find((b) => b.id === "Earth");
    expect(earth).toMatchObject({
      parent: "Sun",
      radiusM: 6_371_000,
      orbit: { semiMajorAxisM: 149_597_870_700 },
    });
    const exact = await composeSpaceSystem(sources, {
      ...solar,
      lod: "far",
      projection: "physical",
    });
    const atlas = await composeSpaceSystem(sources, { ...solar, lod: "far", projection: "atlas" });
    expect(atlas.placements.map((b) => b.centerM)).toEqual(exact.placements.map((b) => b.centerM));
    const physicalEarth = exact.placements.find((b) => b.id === "Earth");
    const chartEarth = atlas.placements.find((b) => b.id === "Earth");
    expect(physicalEarth?.displayRadius).toBeCloseTo(6_371_000 / solar.metresPerUnit, 10);
    expect(chartEarth?.displayRadius).toBeCloseTo(0.24);
    expect(chartEarth?.displayCenter).not.toEqual(physicalEarth?.displayCenter);
  });

  it("builds all named bodies, eight guides and one background layer at three bounded tiers", async () => {
    const triangles: number[] = [];
    for (const lod of ["far", "mid", "near"]) {
      const output = await system.build({ ...controls, lod });
      expect(output.presentation).toBe("space");
      expect(output.facts).toMatchObject({ bodies: 9, guides: 8 });
      const foreground = output.meshes.filter((m) => !m.background);
      const sky = output.meshes.filter((m) => m.background);
      expect(sky.length).toBeGreaterThan(0);
      expect(sky.every((m) => m.unlit && m.part.startsWith("backdrop."))).toBe(true);
      expect(new Set(foreground.map((m) => m.part.split(".")[0]))).toEqual(
        new Set(solar.bodies.map((b) => b.id)),
      );
      for (const b of solar.bodies)
        expect(
          foreground.some((m) => m.part.startsWith(b.id + ".") && m.material !== "orbit-guide"),
        ).toBe(true);
      const count = output.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
      expect(output.facts?.triangles).toEqual(count);
      expect(count).toBeLessThanOrEqual(350_000);
      triangles.push(count);
    }
    const [far = 0, mid = 0, near = 0] = triangles;
    expect(near).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(far);
  }, 15000);

  it("uses an unfamiliar exact layout rather than routing by the selected example name", async () => {
    const custom: SpaceLayout = {
      metresPerUnit: 4000,
      originM: [1e14, -43, 0],
      sky: { preset: 2 },
      seed: 554932,
      bodies: [
        {
          id: "Drift",
          builder: "small-body",
          parent: "Core",
          radiusM: 106,
          values: { seed: 89 },
          orbit: {
            semiMajorAxisM: 6200,
            eccentricity: 0.25,
            meanAnomalyDeg: 0,
            inclinationDeg: 56,
            centralMassKg: 1e13,
          },
        },
        { id: "Core", builder: "small-body", radiusM: 302, atM: [1e14, -43, 0] },
      ],
    };
    const output = await system.build({
      ...controls,
      layout: JSON.stringify(custom),
      projection: "physical",
      lod: "far",
    });
    expect(output.facts).toMatchObject({ bodies: 2, guides: 1 });
    expect(output.meshes.some((m) => m.part === "Drift.orbit-guide")).toBe(true);
    expect(output.meshes.filter((m) => m.background).length).toBeGreaterThan(0);
    const rebuilt = await composeSpaceSystem(sources, { ...custom, lod: "far", starfield: false });
    expect(rebuilt.model.meshes.some((m) => m.background)).toBe(false);
    expect(rebuilt.placements.find((p) => p.id === "Drift")?.relativeM[0]).toBeCloseTo(4650);
    expect(rebuilt.placements.find((p) => p.id === "Core")?.displayCenter).toEqual([0, 0, 0]);
  });
});
