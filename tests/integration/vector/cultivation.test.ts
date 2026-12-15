import { expect, it } from "vitest";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { openVectorGeneration, pageBounds, type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor, surfaceMeshes } from "@scenurgy/generation-pack/terrain";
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
  let hedgerow = 0;
  for (const x of [-3, -2, 4, 5]) {
    const p = await g.page({ page: { x, z: 5 }, lod: 2 });
    expect(p.issues).toEqual([]);
    for (const i of p.instances) {
      expect(field.urbanityAt(i.at)).toBe(0);
      if (i.classId === "tree") hedgerow++;
      if (!i.id.startsWith("pin:")) {
        expect(["grass", "flower", "tree", "road", "terrain", "shrub", "rock"]).toContain(
          i.classId,
        );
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
  expect(hedgerow).toBeGreaterThan(0);
  expect(pins.map((i) => i.classId).sort()).toEqual(["house", "house", "industrial", "industrial"]);
  expect(pins.some((i) => i.params?.silos === 3)).toBe(true);
  expect(pins.some((i) => i.params?.enclosure === "open")).toBe(true);
}, 45000);
