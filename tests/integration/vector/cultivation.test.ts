import { expect, it } from "vitest";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { openVectorGeneration, pageBounds, type VectorMap } from "@scenurgy/generation-pack";
import { buildTerrain, surfaceFor, surfaceMeshes } from "@scenurgy/generation-pack/terrain";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

const meadow: VectorMap = {
  version: 1,
  mode: "exterior",
  seed: 77615,
  features: [
    {
      kind: "area",
      id: "ground",
      role: "field",
      points: [
        { x: -460, z: -410 },
        { x: 450, z: -430 },
        { x: 440, z: 380 },
        { x: -400, z: 410 },
      ],
    },
  ],
};
const survey = (x: number, cultivation?: number, snow = 0, far = false, base = meadow) => {
  const map = { ...base, context: { ...(cultivation !== undefined ? { cultivation } : {}), snow } };
  const result = surfaceMeshes(
    pageBounds({ x, z: 0 }),
    surfaceFor(map),
    () => false,
    undefined,
    () => map.context,
    far,
  );
  const m = result.find((i) => i.classId === "terrain")?.meshes[0];
  if (!m?.colors) throw Error("Missing ground");
  return { positions: m.positions, indices: m.indices, colors: m.colors };
};
it("changes only the field pigments, keeps signed edges and obeys season and explicit zero", () => {
  const natural = survey(0),
    zero = survey(0, 0),
    full = survey(0, 1),
    half = survey(0, 0.5);
  expect(natural.colors).toEqual(zero.colors);
  expect(natural.positions).toEqual(full.positions);
  expect(natural.indices).toEqual(full.indices);
  const changed = full.colors.filter((v, k) => Math.abs(v - Number(zero.colors[k])) > 0.04);
  expect(changed.length).toBeGreaterThan(450);
  const bias = (s: typeof full) =>
    s.colors.reduce((v, c, i) => v + Math.abs(c - Number(zero.colors[i])), 0);
  expect(bias(half) / bias(full)).toBeCloseTo(0.5, 4);
  expect(survey(0, 1, 1).colors).toEqual(survey(0, 0, 1).colors);
  const seam = (page: typeof full, x: number) => {
    const edge = new Map<number, number[]>();
    for (let k = 0; k < page.positions.length; k += 3)
      if (page.positions[k] === x)
        edge.set(
          Number(page.positions[k + 2]),
          Array.from(page.colors.slice((k / 3) * 4, (k / 3) * 4 + 3)),
        );
    return edge;
  };
  const edge = seam(full, 0);
  expect(edge.size).toBe(33);
  expect(seam(survey(-1, 1, 0, true), 128)).toEqual(edge);
  const wild = { ...meadow, features: [] };
  expect(survey(0, 1, 0, false, wild).colors).toEqual(survey(0, 0, 0, false, wild).colors);
  expect(validateMap({ ...meadow, context: { cultivation: 1.01 } }).issues[0]?.code).toBe(
    "invalid",
  );
});

it("keeps both independent, road-facing homesteads in the editable valley without building a settlement", async () => {
  const demo = urbanExamples.find((e) => e.map.seed === 51719)?.map;
  if (!demo) throw Error("Missing regional example");
  // Do not isolate the field from neighbouring settlements. Their real
  // fringe/rural transitions are exactly what might leak housing into crops.
  const map = demo;
  const field = surfaceFor(map);
  const g = openVectorGeneration(map);
  const pins = [];
  const paving: { x: number; z: number; y: number }[] = [];
  let hedgerow = 0;
  for (const page of [
    { x: -3, z: 4 },
    { x: -2, z: 4 },
    ...[-3, -2, 4, 5].map((x) => ({ x, z: 5 })),
  ]) {
    const p = await g.page({ page, lod: 2 });
    expect(p.issues).toEqual([]);
    for (const i of p.instances) {
      expect(field.urbanityAt(i.at)).toBe(0);
      if (i.classId === "tree") hedgerow++;
      if (i.classId === "public-paving") {
        for (const m of i.meshes) {
          expect(m.part).toBe("farm-drive");
          for (let k = 0; k < m.positions.length; k += 3) {
            const p = {
              x: i.at.x + Number(m.positions[k]),
              y: i.at.y + Number(m.positions[k + 1]),
              z: i.at.z + Number(m.positions[k + 2]),
            };
            expect(p.y - field.groundAt(p)).toBeCloseTo(0.026, 4);
            paving.push(p);
          }
        }
      }
      if (!i.id.startsWith("pin:")) {
        expect([
          "grass",
          "flower",
          "tree",
          "road",
          "terrain",
          "shrub",
          "rock",
          "public-paving",
          "junction",
        ]).toContain(i.classId);
        continue;
      }
      expect(field.waterAt(i.at)).toBeUndefined();
      expect(i.meshes.length).toBeGreaterThan(0);
      const yard = field.landscape.survey(i.at).road;
      const front = { x: i.at.x + 7 * Math.sin(i.yaw), z: i.at.z + 7 * Math.cos(i.yaw) };
      expect(field.landscape.survey(front).road).toBeLessThan(yard - 6);
      pins.push(i);
    }
  }
  // Cross-page test: the wider entrance crosses x=640. At least one
  // pair of boundary vertices from each side must use the same height.
  const edge = paving.filter((p) => p.x === 640);
  expect(edge.length).toBeGreaterThan(2);
  for (const p of edge)
    expect(edge.filter((q) => q.z === p.z && q.y === p.y).length).toBeGreaterThan(1);
  for (const i of pins) {
    const u = Math.sin(i.yaw),
      v = Math.cos(i.yaw);
    const lane = paving.filter((p) => Math.abs((p.x - i.at.x) * v - (p.z - i.at.z) * u) < 10);
    const front = lane.map((p) => (p.x - i.at.x) * u + (p.z - i.at.z) * v);
    expect(Math.min(...front)).toBeCloseTo(Number(i.params?.depth) * 0.5 - 0.12, 3);
    expect(Math.min(...lane.map((p) => field.landscape.survey(p).road))).toBeCloseTo(-0.21, 3);
  }
  expect(hedgerow).toBeGreaterThan(0);
  expect(pins.map((i) => i.classId).sort()).toEqual(["house", "house", "industrial", "industrial"]);
  expect(pins.some((i) => i.params?.silos === 3)).toBe(true);
  expect(pins.some((i) => i.params?.enclosure === "open")).toBe(true);
}, 45000);

it("cannot paint a driveway through a channel, leased pad, or to a road at the wrong angle", async () => {
  const page = { x: 0, z: 0 };
  const pin = {
    kind: "point",
    role: "object",
    id: "test",
    at: { x: 52, z: 43 },
    need: { classId: "house", params: { width: 10, depth: 10 } },
  } as const;
  const road = {
    kind: "line",
    role: "road",
    id: "lane",
    points: [
      { x: -192, z: 71 },
      { x: 210, z: 71 },
    ],
    width: 8,
  } as const;
  const stream = {
    kind: "line",
    role: "river",
    width: 8,
    id: "canal",
    points: [
      { x: -126, z: 56 },
      { x: 214, z: 56 },
    ],
  } as const;
  const test = async (yaw: number, channel = false, obstacle = false, crossing = false) => {
    const map: VectorMap = {
      ...meadow,
      features: [
        ...meadow.features,
        { ...pin, yaw },
        road,
        ...(channel ? [stream] : []),
        ...(crossing ? [{ ...stream, role: "tram" as const }] : []),
      ],
    };
    const result = await buildTerrain(
      {
        map,
        page,
        bounds: pageBounds(page),
        lod: 1,
        contextAt: () => ({ cultivation: 1, density: 0 }),
        resolve: () => Promise.reject(new Error("No independent stock needed")),
        reservations: [
          { id: "pin:test", bounds: { min: { x: 47, z: 38 }, max: { x: 57, z: 48 } } },
          ...(obstacle
            ? [{ id: "another-pad", bounds: { min: { x: 50, z: 51 }, max: { x: 53, z: 55 } } }]
            : []),
        ],
      },
      surfaceFor(map),
    );
    return result.instances.some((i) => i.classId === "public-paving");
  };
  expect(await test(0)).toBe(true);
  expect(await test(0, true)).toBe(false);
  expect(await test(0.1, false, true)).toBe(false);
  expect(await test(0, false, false, true)).toBe(false);
  expect(await test(Math.PI)).toBe(false);
  expect(await test(Math.PI / 3)).toBe(false);
});
