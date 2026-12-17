import { expect, it } from "vitest";
import {
  openVectorGeneration,
  owner,
  pageBounds,
  type Instance,
  type XZ,
} from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- verify the correct signed physical frame.
import { offset, relative } from "../../../asset-packs/generation/urban/metric";

const page = { x: -2, z: 0 };
const source = russiaWorldExamples.find((i) => i.map.seed === 176);
if (!source) throw Error("Missing Panel Estates World layout");
const map = source.map;
const role = ":corner-court:";
const addon = role + "residents:";
const parts = [
  "walk",
  "cross",
  "head",
  "wing",
  "street",
  "wing-spur.0",
  "wing-spur.1",
  "head-spur",
];
async function corner(detail: number, lod: 0 | 1 | 2) {
  const r = await openVectorGeneration({
    ...map,
    context: { ...map.context, urbanDetail: detail },
  }).page({ page, lod });
  expect(r.issues).toEqual([]);
  const old = r.instances.find((i) => i.id.endsWith(role + "walk"));
  if (!old) throw Error("Missing L court with two inward stair wings");
  const prefix = old.id.slice(0, -(role + "walk").length);
  const get = (name: string) => r.instances.find((i) => i.id === prefix + role + name);
  const house = parts.map(get);
  expect(house.every(Boolean)).toBe(true);
  return { r, prefix, old, house: house as Instance[], get };
}
function at(walk: Instance, p: XZ) {
  return offset(walk.at, walk.yaw, p.x, p.z);
}
function contact(grid: SurfaceGrid, p: XZ, y: number) {
  const q = grid.sample(p.x, p.z, y);
  expect(q?.kind).toBe("walk");
  expect(q?.y).toBeCloseTo(y, 3);
}

it("connects a real back room to the side of an L-shaped court without taking its entrances", async () => {
  const { r, prefix, old, house, get } = await corner(0.85, 1);
  const [branch, terrace, table, garden] = ["branch", "terrace", "table", "garden"].map((n) =>
    get("residents:" + n),
  );
  if (!branch || !terrace || !table || !garden) throw Error("Expected complete residents' terrace");
  expect([branch.classId, terrace.classId, table.classId, garden.classId]).toEqual([
    "public-paving",
    "public-paving",
    "park-table",
    "planter",
  ]);
  expect(
    [branch, terrace, table, garden].every(
      (i) => JSON.stringify(owner(i.at)) === JSON.stringify(page),
    ),
  ).toBe(true);
  expect(r.instances.filter((i) => i.id.startsWith(prefix + addon))).toHaveLength(4);
  expect(
    r.instances.filter((i) => i.id.startsWith(prefix + role)).some((i) => i.classId === "road"),
  ).toBe(false);
  const b = relative(old.at, old.yaw, branch.at),
    end = relative(old.at, old.yaw, terrace.at);
  const hand = Math.sign(b.x);
  const f = relative(old.at, old.yaw, get("cross")!.at);
  const houseEdge = f.z - Number(get("cross")!.params?.depth) / 2;
  expect(end.z + Number(terrace.params?.depth) / 2).toBeLessThan(houseEdge - 0.6);
  const grid = new SurfaceGrid(pageBounds(page));
  for (const stock of [old, branch, terrace, ...house.filter((i) => i.classId === "public-paving")])
    for (const mesh of stock.meshes) Array.from(grid.add(stock, mesh));
  const furniture = [table, garden]
    .flatMap((i) => [...obstacles(i, new WeakMap())])
    .filter((i) => i !== undefined);
  expect(furniture.length).toBeGreaterThan(0);
  const edge = Number(old.params?.width) / 2,
    width = Number(branch.params?.width),
    target = old.at.y + 0.23;
  let samples = 0;
  for (const z of [-0.88, 0, 0.88])
    for (let x = edge - 0.15; x < edge + width + 1.63; x += 0.07) {
      const p = at(old, { x: hand * x, z: b.z + z });
      contact(grid, p, target);
      expect(
        furniture.every((i) => {
          const d = relative(i, i.yaw, p);
          return Math.abs(d.x) > i.halfWidth + 0.02 || Math.abs(d.z) > i.halfLength + 0.02;
        }),
      ).toBe(true);
      samples++;
    }
  expect(samples).toBeGreaterThan(120);
  console.log(
    "CORNER_RESIDENTS",
    JSON.stringify({
      seed: map.seed,
      page,
      samples,
      centre: terrace.at,
      branch: [width, branch.params?.depth],
      terrace: [terrace.params?.width, terrace.params?.depth],
    }),
  );
}, 26000);

it("does not trade original door and street paths for a room where local detail refuses it", async () => {
  const [withRoom, onlyAccess] = await Promise.all([corner(0.85, 1), corner(0.69, 1)]);
  expect(onlyAccess.r.instances.some((i) => i.id.startsWith(onlyAccess.prefix + addon))).toBe(
    false,
  );
  const placements = (rows: Instance[]) => rows.map((i) => [i.id, i.providerId, i.at, i.yaw]);
  expect(placements(onlyAccess.house)).toEqual(placements(withRoom.house));
}, 26000);
