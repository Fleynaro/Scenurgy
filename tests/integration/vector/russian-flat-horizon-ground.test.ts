import { describe, expect, it } from "vitest";
import { openVectorGeneration, type Page, type ProjectedMesh } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";

const SIDE = 128;
const PITCH = 4;
const city = (name: string) => {
  const map = russiaWorldExamples.find(x => x.name.endsWith(` · ${name}`))?.map;
  if (!map) throw new Error(`Unknown native city ${name}`);
  return map;
};

/** @returns The linear material pigment at a planar sample, not a shaded image. */
function surfaceColour(mesh: ProjectedMesh, x: number, z: number) {
  const { indices, positions, colors } = mesh;
  if (!colors) throw new Error("Native terrain has no colour stream");
  for (let i = 0; i < indices.length; i += 3) {
    const a = Number(indices[i]), b = Number(indices[i + 1]), c = Number(indices[i + 2]);
    const lx = Number(positions[a * 3]), lz = Number(positions[a * 3 + 2]);
    const ux = Number(positions[b * 3]) - lx, uz = Number(positions[b * 3 + 2]) - lz;
    const vx = Number(positions[c * 3]) - lx, vz = Number(positions[c * 3 + 2]) - lz;
    const d = uz * vx - ux * vz;
    const u = (vx * (z - lz) - vz * (x - lx)) / d;
    const v = (uz * (x - lx) - ux * (z - lz)) / d;
    if (u < -1e-8 || v < -1e-8 || u + v > 1 + 1e-8) continue;
    return [0,1,2].map(k => Number(colors[4*a+k])*(1-u-v) + Number(colors[4*b+k])*u + Number(colors[4*c+k])*v);
  }
  throw new Error(`Hole in planar ground at ${String(x)},${String(z)}`);
}

/** @returns Exactly the old radial fan's interpolated stock from the live lattice. */
function previousColour(mesh: ProjectedMesh, x: number, z: number, centre: readonly number[]) {
  const mid = SIDE / 2, dx = x - mid, dz = z - mid;
  const d = Math.max(Math.abs(dx), Math.abs(dz)) / mid;
  if (!d) return centre;
  const edge = surfaceColour(mesh, mid + dx / d, mid + dz / d);
  return edge.map((c, i) => (1 - d) * Number(centre[i]) + d * c);
}

/** @returns Signed perimeter tuples, including height, normal and colour. */
function perimeter(m: ProjectedMesh) {
  if (!m.colors || !m.normals) throw new Error("Missing signed seam channels");
  const points = [];
  for (let i = 0; i < m.positions.length; i += 3) {
    const x = Number(m.positions[i]), z = Number(m.positions[i+2]);
    if (x !== 0 && x !== SIDE && z !== 0 && z !== SIDE) continue;
    const j = 4 * i / 3;
    points.push({x,z,value:[Number(m.positions[i+1]),...m.normals.subarray(i,i+3),...m.colors.subarray(j,j+4)]});
  }
  return points.sort((a,b) => a.x - b.x || a.z - b.z);
}

async function sector(gen: ReturnType<typeof openVectorGeneration>, page: Page) {
  const stamp = {page, lod:2, horizon:true, revision:1, epoch:1} as const;
  const result = await gen.page(stamp);
  expect(result.issues).toEqual([]);
  const bytes = packetBytes(readPacket({result,stamp,elapsedMs:0},stamp));
  expect(bytes).toBeLessThan(1.5 * 1024 * 1024);
  return result;
}

const flatCases = [
  { name: "River town", owner: {x:-2,z:-1}, sector: {x:-2,z:-2} },
  { name: "Seeded panel estates", owner: {x:0,z:0}, sector: {x:0,z:0} },
  { name: "Capital avenue", owner: {x:2,z:0}, sector: {x:2,z:0} },
] as const;

describe("Planar city pigment beyond the populated window", () => {
  it.each(flatCases)("retains district surface variation in $name", async ({name,owner,sector: job}) => {
    const map = city(name), gen = openVectorGeneration(map);
    const { instances } = await sector(gen, job);
    const plan = instances.find(a => a.at.x === owner.x * SIDE && a.at.z === owner.z * SIDE);
    const far = plan?.meshes.find(a => a.part === "terrain");
    const native = await gen.page({page:owner,lod:2});
    const near = native.instances.find(a => a.classId === "terrain")?.meshes[0];
    if (!near || !far) throw Error("Missing real native ground");
    expect(native.issues).toEqual([]);
    expect(far.positions.length / 3).toBe(177);
    expect(far.indices.length / 3).toBe(224);
    expect(far.surfaceMap).toBeUndefined();
    expect(perimeter(far)).toHaveLength(128);
    expect(perimeter(far)).toEqual(perimeter(near));
    const actualHeight = Number(near.positions[1]);
    expect(far.positions.every((a,k) => k % 3 !== 1 || a === actualHeight)).toBe(true);
    let area = 0;
    for (let i=0; i<far.indices.length; i+=3) {
      const a=3*Number(far.indices[i]), b=3*Number(far.indices[i+1]), c=3*Number(far.indices[i+2]);
      const dx=Number(far.positions[b])-Number(far.positions[a]), dz=Number(far.positions[b+2])-Number(far.positions[a+2]);
      const vx=Number(far.positions[c])-Number(far.positions[a]), vz=Number(far.positions[c+2])-Number(far.positions[a+2]);
      const n=dz*vx-dx*vz;
      expect(n).toBeGreaterThan(0);
      area+=n/2;
    }
    expect(area).toBe(SIDE**2);
    const centre = surfaceColour(near,SIDE/2,SIDE/2);
    let before=0,after=0,extrema=0;
    for (let z=2*PITCH; z<SIDE; z+=2*PITCH) for (let x=2*PITCH; x<SIDE; x+=2*PITCH) {
      const ref=surfaceColour(near,x,z), candidate=surfaceColour(far,x,z), old=previousColour(near,x,z,centre);
      const distance=(rgb: readonly number[])=>Math.hypot(...ref.map((v,k)=>v-Number(rgb[k])));
      before+=distance(old);
      after+=distance(candidate);
      if (x%16===0 && z%16===0) {
        expect(distance(candidate)).toBeLessThan(1e-7);
        if (distance(old) > .035) extrema++;
      }
    }
    expect(extrema).toBeGreaterThan(5);
    expect(after).toBeLessThan(.8*before);
  }, 30_000);

  it("keeps compact ordinary American and winter survey stock unchanged", async () => {
    const map = city("Capital avenue");
    for (const existing of [
      {...map, context: {...map.context, region: "american"}},
      city("River town in winter"),
    ]) {
      const result = await sector(openVectorGeneration(existing), {x:0,z:0});
      const ground = result.instances.flatMap(a=>a.meshes).filter(a=>a.part==="terrain");
      expect(ground).toHaveLength(4);
      expect(ground.some(a=>a.positions.length/3===129)).toBe(true);
      expect(ground.every(a=>a.positions.length/3!==177)).toBe(true);
    }
  }, 30_000);
});
