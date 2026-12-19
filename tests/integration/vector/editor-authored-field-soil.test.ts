import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  LIMITS, openVectorGeneration, validateMap,
  type Area, type Instance, type Lod, type Page, type PageResult, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

const points = (coords: readonly (readonly [number, number])[]) =>
  coords.map(([x, z]) => ({ x, z }));
function editor(name: string) {
  const entry = russiaWorldExamples.find(e => e.name.endsWith(name));
  if (!entry) throw Error("Missing signed city example: " + name);
  return entry.map;
}
function exported(source: VectorMap) {
  const clean = validateMap(source);
  expect(clean.issues).toEqual([]);
  const restored = validateMap(JSON.parse(JSON.stringify(clean.map)));
  expect(restored).toEqual(clean);
  if (!restored.map) throw Error("An Editor map must survive export and import");
  return restored.map;
}
function field(id: string, ring: readonly XZ[], cover: number | undefined): Area {
  return {
    kind: "area", role: "field", id, points: ring,
    context: { density: 0, cultivation: 0, ...(cover === undefined ? {} : { plantCover: cover }) },
  };
}
async function draw(
  scene: ReturnType<typeof openVectorGeneration>, page: Page, lod: Lod, horizon?: true,
) {
  const address = { page, lod, ...(horizon ? { horizon } : {}) };
  const result = await scene.page(address);
  expect(result.issues).toEqual([]);
  const stamp = { ...address, revision: 17, epoch: 3 };
  const packet = readPacket({ stamp, result, elapsedMs: 0 }, stamp);
  return { result, size: packetBytes(packet) };
}
function terrain(result: PageResult) {
  return result.instances.flatMap(i => i.meshes.filter(m => m.part === "terrain").map(mesh => ({ i, mesh })));
}
function sample(page: PageResult, x: number, z: number) {
  for (const { i, mesh } of terrain(page))
    for (let k = 0; k < mesh.positions.length; k += 3) {
      if (i.at.x + mesh.positions[k]! !== x || i.at.z + mesh.positions[k + 2]! !== z) continue;
      const n = k / 3 * 4;
      if (!mesh.colors) throw Error("Native soil must have linear vertex pigments");
      return [i.at.y + mesh.positions[k + 1]!, mesh.colors[n]!, mesh.colors[n+1]!, mesh.colors[n+2]!] as const;
    }
  throw Error("Missing terrain knot: " + [x,z].join(","));
}
function wholeStock(page: PageResult) {
  const hash = createHash("sha256");
  const add = (v: unknown) => {
    if (ArrayBuffer.isView(v)) hash.update(Buffer.from(v.buffer, v.byteOffset, v.byteLength));
    else if (Array.isArray(v)) { hash.update("["); for (const p of v) add(p); hash.update("]"); }
    else if (v && typeof v === "object") {
      hash.update("{");
      for (const [key, value] of Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) {
        hash.update(key + ":"); add(value);
      }
      hash.update("}");
    } else hash.update(JSON.stringify(v) ?? "?");
  };
  for (const i of page.instances) {
    // The same field control may still be echoed in admitted context metadata.
    const { plantCover: _cover, ...context } = i.context ?? {};
    add({ ...i, context, meshes: i.meshes.map(mesh =>
      mesh.part === "terrain" ? { ...mesh, colors: undefined } : mesh) });
  }
  return hash.digest("hex");
}
function green(tone: ReturnType<typeof sample>) { return tone[2] - tone[3]; }

it("honours a planted Editor field without reopening a zero-density Russian lot", async () => {
  const base = editor("District sports yard");
  const ring = points([[53,-91],[111,-83],[121,-59],[97,-29],[47,-40]]);
  const map = (cover: number | undefined) => exported({
    ...base, features: [...base.features, field("Surveyed-meadow", ring, cover)],
  });
  const page = { x: 0, z: -1 };
  // The authored option is independent of all procedural growth in this plot.
  const bare = await draw(openVectorGeneration(map(0)), page, 2);
  const inherited = await draw(openVectorGeneration(map(undefined)), page, 2);
  const planted = await draw(openVectorGeneration(map(0.75)), page, 2);
  const knots = [[64,-72],[76,-72],[88,-72],[100,-72],[60,-60],[72,-60],[84,-60],
    [96,-60],[108,-60],[60,-48],[72,-48],[84,-48],[96,-48]] as const;
  for (const [x,z] of knots) {
    const untouched = sample(bare.result,x,z), alive = sample(planted.result,x,z);
    expect(sample(inherited.result,x,z)).toEqual(untouched);
    expect(alive[0]).toBe(untouched[0]);
    expect(green(alive) - green(untouched)).toBeGreaterThan(0.025);
  }
  expect(wholeStock(planted.result)).toBe(wholeStock(bare.result));
  expect(wholeStock(inherited.result)).toBe(wholeStock(bare.result));
  expect(planted.size).toBe(bare.size);
  expect(inherited.size).toBe(bare.size);
}, 60000);

function american(cover: number): VectorMap {
  const base = editor("American and Russian districts");
  return exported({
    ...base,
    features: [...base.features,
      field("Rookwood-native-meadow", points([
        [82,-88],[190,-87],[204,-24],[199,96],[140,108],[127,78],[112,84],[81,74],[87,16],[97,-1],
      ]), cover),
      {
        id: "Rookwood-reflecting-lake", kind: "area", role: "lake",
        points: points([[157,-61],[173,-66],[186,-58],[184,-41],[170,-35],[156,-43]]),
      },
      {
        id: "Rookwood-bare-clearing", kind: "area", role: "context",
        points: points([[95,54],[118,54],[118,79],[94,77]]), context: { plantCover: 0 },
      },
      {
        id: "Rookwood-actual-paving", kind: "point", role: "object", at: { x:165,z:72 },
        need: { classId:"public-paving", params: { width:12,depth:10,rise:0.20 } },
      },
    ],
  });
}
function has(page: PageResult, select: (i: Instance) => boolean) {
  return page.instances.some(select);
}
it("feathers a concave American field across signed owners without colouring hard stock, water or a nested clearing", async () => {
  const before = openVectorGeneration(american(0)), after = openVectorGeneration(american(0.80));
  const west = { x: 0,z: 0 }, east = { x: 1,z: 0 }, lake = { x: 1,z: -1 };
  const oldEast = await draw(before,east,2);
  const negativeWest = await draw(before,west,2);
  const oldLake = await draw(before,lake,2);
  // Reverse the adjacent order to exercise the same absolute seams.
  const newLake = await draw(after,lake,2);
  const newWest = await draw(after,west,2);
  const newEast = await draw(after,east,2);
  expect(has(newEast.result,i=>i.id === "pin:Rookwood-actual-paving" &&
    i.classId === "public-paving" && i.meshes.length > 0)).toBe(true);
  expect(has(newWest.result,i=>i.source === "Cross-town" && i.classId==="road" &&
    i.meshes.some(m=>m.material==="routes:road"))).toBe(true);
  expect(has(newLake.result,i=>i.classId==="water" && i.meshes.length>0)).toBe(true);
  for (const [a,b] of [[oldEast,newEast],[negativeWest,newWest],[oldLake,newLake]] as const) {
    expect(wholeStock(a.result)).toBe(wholeStock(b.result));
    expect(a.size).toBe(b.size);
  }
  expect(sample(newWest.result,108,64)).toEqual(sample(negativeWest.result,108,64)); // nested zero
  expect(sample(newWest.result,76,64)).toEqual(sample(negativeWest.result,76,64)); // outside
  expect(sample(newWest.result,128,40)).toEqual(sample(negativeWest.result,128,40)); // carriageway
  expect(sample(newEast.result,164,72)).toEqual(sample(oldEast.result,164,72)); // installed paving
  expect(sample(newLake.result,172,-48)).toEqual(sample(oldLake.result,172,-48));
  for (const [x,z] of [[144,16],[176,80]] as const)
    expect(green(sample(newEast.result,x,z)) - green(sample(oldEast.result,x,z))).toBeGreaterThan(0.03);
  const previousHorizon = await draw(before,west,2,true);
  const horizon = await draw(after,west,2,true);
  // Existing 16m display grid: at most 48 extra vertices per opted-in
  // flat owner; no undeclared sibling cost or new native collision faces.
  const meshOf = (p: PageResult, x: number,z: number) =>
    terrain(p).find(({i})=>i.at.x===x&&i.at.z===z)?.mesh;
  for (const x of [0,128]) {
    const unchanged = meshOf(horizon.result,x,128);
    expect(unchanged).toEqual(meshOf(previousHorizon.result,x,128));
    const current = meshOf(horizon.result,x,0);
    const prev = meshOf(previousHorizon.result,x,0);
    if (!prev || !current) throw Error("Missing complete survey owner");
    expect(current.positions.length / 3 - prev.positions.length / 3).toBeLessThanOrEqual(48);
    expect(current.indices.length / 3 - prev.indices.length / 3).toBeLessThanOrEqual(96);
  }
  expect(horizon.size - previousHorizon.size).toBeLessThanOrEqual(2 * 2_496);
  expect(horizon.size).toBeLessThan(LIMITS.pageBytes);
  for (let z = 0; z <= 128; z += 4) {
    const p = sample(newWest.result,128,z);
    expect(sample(newEast.result,128,z)).toEqual(p);
    expect(sample(horizon.result,128,z)).toEqual(p);
  }
  expect(sample(horizon.result,144,16)).toEqual(sample(newEast.result,144,16));
}, 90000);
