import { expect, it } from "vitest";
import { LIMITS, openVectorGeneration, owner, pageBounds, type Instance } from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
/* eslint-disable no-restricted-imports -- Inspect the emitting provider, not a second garden layout. */
import { pavingProvider } from "../../../asset-packs/generation/urban/forecourt";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
/* eslint-enable no-restricted-imports */

function mapFor(seed: number) {
  const map = russiaWorldExamples.find(e => e.map.seed === seed)?.map;
  if (!map) throw Error("Missing ordinary Russian city");
  return map;
}

type Mesh = Instance["meshes"][number];
const vertex = (m: Mesh, i: number) => ({
  x: Number(m.positions[i * 3]), y: Number(m.positions[i * 3 + 1]), z: Number(m.positions[i * 3 + 2]),
});

// Recover every interval from the emitted walkable triangles, not from
// the recipe. No open face or doubled quad is permitted at the meander.
function stations(meshes: readonly Mesh[], width: number, depth: number, apron: number) {
  const strips = ["lawn5", "path2", "lawn4", "path3", "lawn6"];
  const rows = new Map<number, [number, number][]>();
  let area = 0;
  for (const m of meshes) {
    const band = strips.indexOf(m.part);
    const lines = new Map<number, number[]>();
    const edges = new Map<string, number>();
    for (let j = 0; j < m.indices.length; j += 3) {
      const a = vertex(m, Number(m.indices[j])), b = vertex(m, Number(m.indices[j + 1]));
      const c = vertex(m, Number(m.indices[j + 2]));
      if (band >= 0) {
        for (const [p, q] of [[a,b], [b,c], [c,a]] as const) {
          const key = [JSON.stringify(p), JSON.stringify(q)].sort().join("|");
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
      }
      if (Math.min(a.y, b.y, c.y) < 0.22999) continue;
      const twice = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      if (!(twice > 0)) throw Error("Inverted top at " + m.part);
      area += twice / 2;
      if (band < 0) continue;
      for (const p of [a,b,c]) lines.set(p.z, [...(lines.get(p.z) ?? []), p.x]);
    }
    if (band < 0) continue;
    expect(new Set(edges.values())).toEqual(new Set([2]));
    expect(lines.size).toBe(13);
    for (const [z, xs] of lines) {
      const slices = rows.get(z) ?? [];
      slices[band] = [Math.min(...xs), Math.max(...xs)];
      rows.set(z, slices);
    }
  }
  expect(area).toBeCloseTo(width * depth, 3);
  const ordered = [...rows.entries()].sort((a,b) => a[0] - b[0]);
  expect(ordered.length).toBe(13);
  expect(ordered[0]?.[0]).toBeCloseTo(-depth / 2 + 5.05, 5);
  expect(ordered.at(-1)?.[0]).toBeCloseTo(depth / 2 - apron, 5);
  let normal = Infinity;
  for (const [j,[z, bands]] of ordered.entries()) {
    expect(bands.length).toBe(5);
    expect(bands[0]?.[0]).toBeCloseTo(-width / 2, 5);
    expect(bands[4]?.[1]).toBeCloseTo(width / 2, 5);
    for (const [i, [a,b]] of bands.entries()) {
      if (!(b > a) || (i && bands[i-1]?.[1] !== a)) throw Error("Split slab joint");
      if (i !== 1 && i !== 3) continue;
      if (j === 0 || j === 12) {
        expect(b - a).toBeCloseTo(2.45, 5);
        expect(Math.min(Math.abs(a), Math.abs(b))).toBeCloseTo(width * 0.14, 5);
      }
      const prev = ordered[j-1];
      if (!prev) continue;
      const edge = i === 1 ? 1 : 0;
      const inner = edge ? b : a;
      const prior = Number(prev[1][i]?.[edge]);
      normal = Math.min(normal, 2.45 / Math.hypot(1, (inner - prior) / (z - prev[0])));
    }
  }
  expect(normal).toBeGreaterThan(2.24);
  return { ordered, normal };
}

for (const seed of [176, 138])
  it("keeps both public mouths, shade, tables and all signed owners, seed " + String(seed), async () => {
    const page = { x: 0, z: 1 }, lod = 1 as const;
    const world = openVectorGeneration(mapFor(seed));
    const gather = async (x: number) => {
      const page = { x, z: 1 };
      const result = await world.page({ page, lod });
      expect(result.issues).toEqual([]);
      const stamp = { page, lod, epoch: 1, revision: 1 };
      const bytes = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
      expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
      return { result, bytes };
    };
    const primary = await gather(0);
    const at = seed === 176 ? { x: 23.526, z: 168.889 } : { x: 9.393, z: 155.063 };
    const site = primary.result.instances.find(i => i.params?.layout === "walk" &&
      Math.hypot(i.at.x - at.x, i.at.z - at.z) < 0.01);
    if (!site?.params || !site.context) throw Error("Missing real loop");
    const p = site.params;
    expect(p.leftBow).toBeGreaterThan(0.7);
    expect(p.rightBow).toBeGreaterThan(0.7);
    expect(p.leftSeat).toBe(0);
    if (seed === 176) expect(p.rightSeat).toBeCloseTo(0.5, 6);
    else expect(p.rightSeat).toBe(0);
    const verify = (meshes: readonly Mesh[]) =>
      stations(meshes, Number(p.width), Number(p.depth), Number(p.apron));
    const { ordered, normal } = verify(site.meshes);
    const owners = [primary];
    if (seed === 138) {
      const west = { x: -1, z: 1 };
      owners.push(await gather(-1));
      expect(primary.result.dependencies).toContainEqual(west);
      expect(owners[1]?.result.dependencies).toContainEqual(page);
      const cropped = await world.page({ page, lod, crop: pageBounds(west) });
      expect(cropped.issues).toEqual([]);
      const reused = cropped.instances.filter(i => i.id === site.id);
      expect(reused.length).toBe(1);
      expect(reused[0]?.meshes).toEqual(site.meshes);
    }
    const root = site.id.replace(/:paving$/, "");
    const members = owners.flatMap(({result}) => result.instances.filter(i => i.id.startsWith(root + ":garden:"))
      .map(i => { expect(owner(i.at)).toEqual(result.page); return i; }));
    expect(new Set(members.map(i => i.id)).size).toBe(members.length);
    const count = (id: string) => members.filter(i => i.classId === id).length;
    expect(count("tree")).toBe(seed === 176 ? 14 : 15);
    expect(count("park-table")).toBe(seed === 176 ? 1 : 0);
    expect(count("bench")).toBe(3);
    let clearance = Infinity;
    for (const i of members) {
      for (const m of i.meshes)
        for (let j = 0; j < m.positions.length / 3; j++) {
          const v = vertex(m, j);
          if (i.at.y + v.y - site.at.y > 2.6) continue;
          const q = relative(site.at, site.yaw, offset(i.at, i.yaw, v.x, v.z));
          const k = ordered.findIndex(([z]) => z >= q.z);
          const a = ordered[k-1], b = ordered[k];
          if (!a || !b) continue;
          for (const side of [1,3]) {
            const l = a[1][side], h = b[1][side];
            if (!l || !h) throw Error("Missing path");
            const t = (q.z - a[0]) / (b[0] - a[0]);
            clearance = Math.min(clearance, Math.max(
              l[0] + t * (h[0] - l[0]) - q.x, q.x - l[1] - t * (h[1] - l[1])));
          }
        }
    }
    expect(clearance).toBeGreaterThan(0.05);
    for (const lod of [0, 2] as const) {
      const replay = await pavingProvider.build({ id: site.id, seed, lod, classId: site.classId,
        params: p, context: { ...site.context, snow: 0.78, winter: 1 } });
      if (!replay.asset) throw Error("Lost winter deck");
      expect(verify(replay.asset.meshes).ordered).toEqual(ordered);
    }
    console.log("CivicLoop", JSON.stringify({ seed, at, normal, clearance, p, tables:count("park-table"),
      trees:count("tree"), bytes:owners.map(o => o.bytes), west:members.filter(i => i.at.x < 0).length }));
  }, 24000);

it("does not bend narrower gardens or replay under an incompatible site", async () => {
  const result = await openVectorGeneration(mapFor(101)).page({page:{x:1,z:1},lod:1});
  expect(result.issues).toEqual([]);
  const small = result.instances.filter(i => i.params?.layout === "walk");
  expect(small.length).toBe(2);
  for (const i of small) expect(i.params?.leftBow).toBeUndefined();
  const base = {width:36,depth:35,apron:4.5,rise:0.23,layout:"walk",
    leftBow:2.5,rightBow:2,leftSeat:0,rightSeat:0.5};
  for (const [context, params] of [
    [{region:"american"},base], [{region:"russia",era:"medieval"},base],
    [{region:"russia",parkPaths:0},base], [{region:"russia",urbanDetail:0},base],
    [{region:"russia",plantCover:0},base], [{region:"russia"},{...base,width:30}],
    [{region:"russia"},{...base,rightBow:5}], [{region:"russia"},{...base,layout:"square"}],
  ] as const) {
    const res = await pavingProvider.build({id:"guard",seed:11,lod:1,classId:"public-paving",context,params});
    expect(res.issue).toBeDefined();
  }
}, 15000);
