import { expect, it } from "vitest";
import { generatePage, openVectorGeneration, type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";
import { readPacket, packetBytes } from "../../../apps/client/generation/packet";

const area = (x: number, z: number, w: number, d: number) => [
  { x, z },
  { x: x + w, z },
  { x: x + w, z: z + d },
  { x, z: z + d },
];
const page = { x: 0, z: 0 };
function reserve(plantCover: number | undefined, role: "forest" | "field" = "forest"): VectorMap {
  return {
    mode: "exterior",
    version: 1,
    seed: 49812,
    context: { density: 0 },
    features: [
      {
        kind: "area",
        role,
        id: "woods",
        points: area(8, 7, 115, 111),
        context: { density: 0, ...(plantCover === undefined ? {} : { plantCover }) },
      },
      {
        kind: "area",
        role: "context",
        id: "glade",
        points: area(92, 1, 42, 133),
        context: { plantCover: 0 },
      },
      {
        kind: "line",
        role: "river",
        id: "channel",
        width: 16,
        points: [
          { x: -220, z: 54 },
          { x: 236, z: 54 },
        ],
      },
    ],
  };
}

it("can plant a no-build forest without spilling over a clearing, river or root owner", async () => {
  const map = reserve(0.44);
  const generator = openVectorGeneration(map);
  const field = surfaceFor(map);
  let near: string[] | undefined;
  for (const lod of [0, 2] as const) {
    const p = await generator.page({ page, lod });
    expect(p.issues).toEqual([]);
    expect(
      p.instances.every((i) =>
        ["terrain", "water", "grass", "shrub", "tree", "flower"].includes(i.classId),
      ),
    ).toBe(true);
    const sites = p.instances.filter((i) => i.classId === "tree");
    expect(sites.length).toBeGreaterThan(12);
    for (const s of sites) {
      expect(field.urbanityAt(s.at)).toBe(0);
      expect(field.wetDistance(s.at)).toBeGreaterThan(2.45);
      expect(s.at.x).toBeGreaterThanOrEqual(8);
      expect(s.at.x).toBeLessThan(92);
      expect(s.at.z).toBeGreaterThanOrEqual(7);
      expect(s.at.z).toBeLessThan(119);
    }
    const ids = sites.map((i) => i.id).sort();
    if (near) expect(ids).toEqual(near);
    else near = ids;
    const stamp = { epoch: 1, revision: 1, page, lod };
    expect(packetBytes(readPacket({ stamp, result: p, elapsedMs: 1 }, stamp))).toBeLessThan(
      4 * 1024 * 1024,
    );
  }
});

it("keeps zero-density legacy clearing, explicit flora zero and positive field cover distinct", async () => {
  for (const plantCover of [undefined, 0, 0.5]) {
    const result = await generatePage({ page, lod: 1, map: reserve(plantCover, "field") });
    expect(result.issues).toEqual([]);
    const plants = result.instances.filter((i) =>
      ["grass", "shrub", "tree", "flower"].includes(i.classId),
    );
    if (plantCover) expect(plants.length).toBeGreaterThan(30);
    else expect(plants).toHaveLength(0);
  }
  const bare = await generatePage({
    map: {
      ...reserve(0),
      context: { density: 0.7 },
      features: [
        {
          kind: "area",
          id: "glade",
          role: "forest",
          context: { plantCover: 0 },
          points: area(-32, -32, 192, 192),
        },
      ],
    },
    page,
    lod: 1,
  });
  expect(bare.issues).toEqual([]);
  expect(bare.instances.some((i) => i.classId === "rock")).toBe(true);
  expect(bare.instances.some((i) => ["grass", "shrub", "tree", "flower"].includes(i.classId))).toBe(
    false,
  );
});

it("keeps the Sierra forest explicitly protected from housing and validates the range", async () => {
  const map = urbanExamples.find((e) => e.map.seed === 51719)?.map;
  const woods = map?.features.find((f) => f.id === "Upper-pines");
  expect(woods?.context).toMatchObject({ density: 0, plantCover: 0.34 });
  if (!map) throw new Error("Sierra missing");
  const field = surfaceFor(map);
  const reservePage = await generatePage({ map, page: { x: -6, z: -10 }, lod: 1 });
  expect(reservePage.issues).toEqual([]);
  const trees = reservePage.instances.filter((i) => i.classId === "tree");
  expect(trees.length).toBeGreaterThan(8);
  expect(trees.every((i) => field.urbanityAt(i.at) === 0)).toBe(true);
  expect(
    reservePage.instances.some((i) =>
      ["house", "apartment", "industrial", "commercial"].includes(i.classId),
    ),
  ).toBe(false);
  const invalid = await generatePage({ map: reserve(1.2), page, lod: 1 });
  expect(invalid.issues.length).toBeGreaterThan(0);
});
