import { expect, it } from "vitest";
import { createResolver, openVectorGeneration, pageBounds, type Instance, type Resolve, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { buildUrban, routeProviders } from "@scenurgy/generation-pack/urban";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
// eslint-disable-next-line no-restricted-imports -- measure exact native parts in the yard frame.
import { address, corners, offset, relative } from "../../../asset-packs/generation/urban/metric";

// eslint-disable-next-line no-restricted-imports -- keep the normally prepared city when isolating one failing request.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const context = {
  era: "modern", region: "russia", density: .71, cost: .42, urbanDetail: .85, warmth: .46,
} as const;
const sites = [
  {
    seed: 162, page: { x: 0, z: -2 }, at: { x: 51.65577796721267, z: -212.54983661495206 },
    yaw: .25921583380322566, plot: address("~auto:0:0:region", "parcel", 1, -2, "n", 0),
    warehouseRoof: "barrel", mirror: -1, lods: [0, 1, 2],
  },
  {
    seed: 194, page: { x: -1, z: -1 }, at: { x: -36.72584459426331, z: -52.51009276065837 },
    yaw: .2463900898400198, plot: address("~auto:0:0:region", "parcel", -1, -2, "n", 0),
    warehouseRoof: "gable", mirror: 1, lods: [1],
  },
] as const;

function drawing(site: (typeof sites)[number], landUse?: "mixed" | "industrial" | "service"): VectorMap {
  return {
    version: 1, mode: "exterior", seed: site.seed, context,
    features: [{
      kind: "area", role: "context", id: "Painted-Workshop-Belt", priority: 9,
      points: corners(site.at, site.yaw, 50, 52),
      context: { industry: 0, ...(landUse && { landUse }) },
    }],
  };
}
function siteParts(instances: readonly Instance[], plot: string) {
  return instances.filter(i => i.id.startsWith(plot + ":workyard:"));
}

/** @param hall - Native built warehouse or workshop. @returns Two distinct
 * jamb bounds in native metres; the center is inside the actual opening. */
function gate(hall: Instance) {
  return ["jambA", "jambB"].map(jamb => {
    const vertices: {x:number;y:number;z:number}[] = [];
    for (const mesh of hall.meshes) for (const face of mesh.surfaces ?? []) {
      // Staff access is a separate shell aperture, never a loading lane.
      if (face.part.includes(".staff.") || !face.part.endsWith("." + jamb)) continue;
      for (let i = face.firstIndex; i < face.firstIndex + face.indexCount; i++) {
        const k = 3 * Number(mesh.indices[i]);
        vertices.push({ x: Number(mesh.positions[k]), y: Number(mesh.positions[k+1]), z: Number(mesh.positions[k+2]) });
      }
    }
    return {
      min: Math.min(...vertices.map(v => v.x)), max: Math.max(...vertices.map(v => v.x)),
      base: Math.min(...vertices.map(v => v.y)), top: Math.max(...vertices.map(v => v.y)),
      front: Math.max(...vertices.map(v => v.z)),
    };
  }).sort((a,b) => a.min - b.min);
}

function publicStock(items: readonly Instance[]) {
  return items.filter(i => i.classId === "road" || i.classId === "junction")
    .map(({id,at,yaw})=>({id,at,yaw}));
}

for (const site of sites) it("makes a through-contact loading court on painted industrial land, seed " + String(site.seed), async () => {
  const baseline = await openVectorGeneration(drawing(site)).page({ page: site.page, lod: 1 });
  expect(baseline.issues).toEqual([]);
  const world = openVectorGeneration(drawing(site,"industrial"));
  for (const lod of site.lods) {
    const result = await world.page({ page: site.page,lod });
    expect(result.issues).toEqual([]);
    const parts = siteParts(result.instances,site.plot);
    const apron = parts.find(i => i.id.endsWith(":approach"));
    const warehouse = parts.find(i => i.params?.purpose === "warehouse");
    const workshop = parts.find(i => i.params?.purpose === "workshop");
    if (!apron || !warehouse || !workshop) throw Error("Missing native stock in " + String(site.seed) + "/" + String(lod));
    expect(parts).toHaveLength(3);
    expect(parts.filter(i => i.classId === "industrial").map(i => i.providerId)).toEqual(["buildings.industrial","buildings.industrial"]);
    expect(publicStock(result.instances)).toEqual(publicStock(baseline.instances));
    expect(warehouse.params?.roof).toBe(site.warehouseRoof);
    expect(workshop.params?.roof).toBe("sawtooth");
    expect(Math.sign(relative(apron.at,apron.yaw,warehouse.at).x)).toBe(site.mirror);
    expect(warehouse.at.y).toBe(apron.at.y+.23);
    expect(workshop.at.y).toBe(apron.at.y+.23);
    expect(parts.every(i => i.context?.landUse === "industrial")).toBe(true);
    const grid = new SurfaceGrid(pageBounds(site.page));
    const roads = result.instances.filter(i=>i.classId==="road"||i.classId==="junction");
    for (const i of [apron, ...roads]) for (const mesh of i.meshes) Array.from(grid.add(i,mesh));
    const end = Number(apron.params?.depth)/2;
    const front = end - Number(apron.params?.apron);
    const branchZ = Number(apron.params?.bankFront) - Number(apron.params?.apron)/2 - 1;
    const mouth = offset(apron.at,apron.yaw,0,end);
    const actualDrop = roads.some(r => r.meshes.some(m => m.surfaces?.some(s => {
      if (!s.part.includes("drive-ramp")) return false;
      for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; j++) {
        const k = Number(m.indices[j])*3;
        const p = offset(r.at,r.yaw,Number(m.positions[k]),Number(m.positions[k+2]));
        if (Math.hypot(p.x-mouth.x,p.z-mouth.z)<1.905 && Math.abs(r.at.y+Number(m.positions[k+1])-5.23)<.002) return true;
      }
      return false;
    })));
    expect(actualDrop).toBe(true);
    const slab = apron;
    function drive(from: XZ, to: XZ, wheel: number) {
      let last: number | undefined, count = 0;
      const n = Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.14));
      for (let step=0; step<=n; step++) {
        const u = step/n;
        const p = offset(slab.at,slab.yaw,from.x+(to.x-from.x)*u+wheel, from.z+(to.z-from.z)*u);
        const ground = grid.sample(p.x,p.z,5.3);
        if (!ground || ground.y < 5.06 || ground.y > 5.25 ||
            (last !== undefined && Math.abs(last-ground.y)>.055))
          throw Error("Disconnected contact " + JSON.stringify({seed:site.seed,lod,from,to,wheel,u,p,ground,last}));
        last=ground.y; count++;
      }
      return count;
    }
    expect(front - branchZ).toBeGreaterThan(4);
    for (const hall of [warehouse,workshop]) {
      const [left,right] = gate(hall);
      if (!left || !right) throw Error("No jamb surfaces");
      expect(left.base).toBeCloseTo(0,3);
      expect(right.base).toBeCloseTo(0,3);
      expect(Math.min(left.top,right.top)).toBeGreaterThan(3.4);
      expect(right.min-left.max).toBeGreaterThan(3.6);
      const local = relative(apron.at,apron.yaw,offset(hall.at,hall.yaw,(right.min+left.max)/2,Math.max(left.front,right.front)));
      expect(branchZ-local.z).toBeGreaterThan(7.1);
      for (const wheel of [-.9,0,.9]) {
        expect(drive({x:0,z:end+3.5},{x:0,z:branchZ},wheel)).toBeGreaterThan(30);
        expect(drive({x:0,z:branchZ},{x:local.x,z:branchZ},wheel)).toBeGreaterThan(25);
        expect(drive({x:local.x,z:branchZ},{x:local.x,z:local.z+.02},wheel)).toBeGreaterThan(30);
      }
    }
  }
},45_000);

it("does not place the precinct on mixed or service land, nor displace an existing authored workshop", async () => {
  const site=sites[0];
  for (const zone of ["mixed","service"] as const) {
    const result=await openVectorGeneration(drawing(site,zone)).page({page:site.page,lod:1});
    expect(result.issues).toEqual([]);
    expect(siteParts(result.instances,site.plot)).toEqual([]);
  }
  const source = drawing(site,"industrial");
  const pinned: VectorMap={...source,features:[...source.features,{
    kind:"point",role:"object",id:"Authored-Workshop",at:site.at,
    need:{classId:"industrial",providerId:"buildings.industrial",params:{purpose:"workshop",width:16,depth:18}},
  }]};
  const result=await openVectorGeneration(pinned).page({page:site.page,lod:1});
  expect(result.issues).toEqual([]);
  expect(result.instances.find(i=>i.source==="Authored-Workshop")?.providerId).toBe("buildings.industrial");
  expect(siteParts(result.instances,site.plot)).toEqual([]);
},30_000);

it("does not publish a private road cut or half a precinct if the second native hall rejects", async () => {
  const site = sites[0];
  let rejected = 0;
  const { prepared, issues } = prepareMap(drawing(site,"industrial"));
  if (!prepared || issues.length) throw Error("Invalid normally prepared city");
  const map = prepared.forPage(site.page), surface = surfaceFor(map);
  const actual = createResolver(routeProviders);
  const resolve: Resolve = async request => {
    if (request.id !== site.plot + ":workyard:workshop") return actual(request);
    rejected++;
    return { issue: { code: "unsupported", source: request.id, message: "Workshop deliberately unavailable." } };
  };
  const plain = await openVectorGeneration(drawing(site)).page({ page:site.page, lod:1 });
  // Unlike replacing the whole map catalog, a failing resolver call here
  // exercises the normal automatic city pipeline even without author roads.
  const result = await buildUrban({
    map, page:site.page, bounds:pageBounds(site.page), lod:1,
    contextAt:prepared.contextAt, resolve, reservations:caveReservations(map,surface),
    ...(prepared.landUseCovers && {landUseCovers:prepared.landUseCovers}),
    ...(prepared.landUseOverlap && {landUseOverlap:prepared.landUseOverlap}),
  },surface);
  expect(rejected).toBe(1);
  expect(result.issues).toEqual([]);
  expect(siteParts(result.instances,site.plot)).toEqual([]);
  const streetOrder = (a: {id:string},b: {id:string}) => a.id.localeCompare(b.id);
  expect(publicStock(result.instances).sort(streetOrder)).toEqual(publicStock(plain.instances).sort(streetOrder));
  const neighbour = address("~auto:0:0:region", "parcel", 1, -1, "s", 1) + ":inward-block:bar0";
  const preceding = plain.instances.find(i => i.id===neighbour);
  expect(preceding?.classId).toBe("apartment");
  expect(result.instances.find(i => i.id===neighbour)?.at).toEqual(preceding?.at);
  const ramps = (items: readonly Instance[]) => items.flatMap(i => i.classId !== "road" ? [] :
    i.meshes.flatMap(m => m.surfaces?.filter(s => s.part.includes("drive-ramp")).map(s => [i.id,s.part]) ?? []));
  // This authored district can remove a residential cut; it must never
  // install its own ramp when either of the two new buildings is absent.
  const old = ramps(plain.instances);
  expect(ramps(result.instances).every(r => old.some(o => o[0]===r[0] && o[1]===r[1]))).toBe(true);
},30_000);
