import { expect, it } from "vitest";
import { createHash } from "node:crypto";
import {
  LIMITS, createResolver, openVectorGeneration, type Instance, type Lod, type Pin, type Values, type VectorMap,
} from "@scenurgy/generation-pack";
// eslint-disable-next-line no-restricted-imports -- move a retained vertex beyond its measured dock.
import { carouselThreshold, dock } from "../../../asset-packs/generation/urban/amusement/dock";
// eslint-disable-next-line no-restricted-imports -- inject a missing stock provider at the compound boundary.
import { resolveSite } from "../../../asset-packs/generation/urban/amusement/court";
// eslint-disable-next-line no-restricted-imports -- use the production public paving and route provider catalog.
import { routeProviders } from "../../../asset-packs/generation/urban/provider";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { amusementCourtExamples } from "../../../apps/client/generation/amusement-court-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";

// A fair is an authored use in level urban land. On seed 717 bare
// coordinates instead reach the generated massif (negative control below).
const town = {
  kind: "area", role: "settlement", id: "garden-district",
  points: [{ x:-152, z:-173 }, { x:332, z:-173 }, { x:332, z:301 }, { x:-152, z:301 }],
} as const;
const at = { x: 124, z: 56 };
const page = { x: 0, z: 0 };
const pin = (params: Values, yaw: number): Pin => ({
  id: "fair", kind: "point", role: "object", at, need: { classId: "amusement-court", params, yaw },
});

function world(seed: number, region: "russia" | "american", params: Values = {}): VectorMap {
  return {
    version: 1, mode: "exterior", seed,
    context: { era: "modern", density: 0, region },
    features: [town, pin(params, region === "russia" ? 0.37 : -0.24)],
  };
}

function local(p: Instance, a: Instance) {
  const dx = a.at.x - p.at.x, dz = a.at.z - p.at.z;
  return {
    x: Math.cos(p.yaw) * dx - Math.sin(p.yaw) * dz,
    z: Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz,
  };
}

/** Actual station contacts, not a nominal promise from the court planner.
 * The page seam falls inside both silhouettes; query the neighbour first. */
async function inspect(map: VectorMap, pier: boolean, lod: Lod) {
  const session = openVectorGeneration(map);
  const adjacent = await session.page({ page: { x: 1, z: 0 }, lod });
  expect(adjacent.issues).toEqual([]);
  const result = await session.page({ page, lod });
  expect(result.issues).toEqual([]);
  expect(adjacent.dependencies).toContainEqual(page);
  expect(adjacent.instances.some((i) => i.source === "fair")).toBe(false);
  const mark = { page, lod, revision: 1, epoch: 1 };
  const bytes = packetBytes(readPacket({ result, stamp: mark, elapsedMs: 0 }, mark));
  expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
  const rides = result.instances.filter((i) => i.source === "fair");
  expect(rides).toHaveLength(pier ? 7 : 9);
  expect(new Set(rides.map((i) => i.id)).size).toBe(rides.length);
  const one = (name: string) => {
    const found = rides.filter((i) => i.classId === name);
    if (!found[0] || found.length !== 1) throw Error("Missing distinct stock " + name);
    return found[0];
  };
  const w = one("observation-wheel"), e = one("ride-entry"), p = one("public-paving");
  const wp = w.params, ep = e.params, path = p.params;
  if (!wp || !ep || !path) throw Error("Missing native child controls");
  expect([w.providerId, e.providerId, p.providerId]).toEqual([
    "public-space.observation-wheel", "public-space.ride-entry", "base.public-paving",
  ]);
  expect(rides.filter((i) => i.classId === "tree")).toHaveLength(pier ? 0 : 2);
  expect(rides.filter((i) => i.classId === "bench")).toHaveLength(2);
  expect(rides.filter((i) => i.classId === "street-light")).toHaveLength(2);
  expect(e.yaw).toBe(w.yaw);
  expect(w.at.x).toBe(at.x);
  expect(w.at.z).toBe(at.z);
  expect(ep.switchback).toBe(pier);
  expect(ep.deck).toBe(wp.deck);
  expect(e.at.y).toBe(w.at.y);
  expect(local(w, e).x).toBeCloseTo(0, 6);
  expect(local(w, e).z).toBeCloseTo(Number(wp.width) * 0.52 + 0.04, 6);
  const foot = (ep.mirror ? -1 : 1) * (ep.switchback ? 2 : 0) * Number(ep.lane);
  const w0 = Number(path.width), d0 = Number(path.depth);
  expect(w0 > d0).toBe(pier);
  expect(local(e, p).z - d0 / 2).toBeCloseTo(Number(ep.length) + Number(ep.steps) * Number(ep.tread), 6);
  const trees = rides.filter((part) => part.classId === "tree");
  const sockets = trees.map((part) => local(w, part));
  for (const [i, tree] of trees.entries()) {
    const socket = sockets[i]!;
    expect(tree.yaw).toBe(w.yaw);
    // The inner tips, not just the trunk, must clear the walk in every
    // projection. Transform along its outward normal for either planted edge.
    let clearance = Infinity;
    for (const m of tree.meshes) for (let j = 0; j < m.positions.length; j += 3) {
      const x = socket.x + Number(m.positions[j]);
      clearance = Math.min(clearance, x * Math.sign(socket.x) - w0 / 2);
    }
    expect(clearance).toBeGreaterThanOrEqual(0.18 - 1e-5);
  }
  const grid = new SurfaceGrid({ min: { x: 32, z: 0 }, max: { x: 192, z: 128 } });
  for (const mesh of p.meshes) Array.from(grid.add(p, mesh));
  // Two independent traversals, one along the public spine and one
  // leading directly to the bottom tread. No pavement under the steps.
  const height = (x: number, z: number) => grid.sample(
    p.at.x + Math.cos(p.yaw) * x + Math.sin(p.yaw) * z,
    p.at.z - Math.sin(p.yaw) * x + Math.cos(p.yaw) * z,
  );
  for (let i = 0; i < 100; i++) {
    const u = (i + 0.5) / 100 - 0.5;
    for (const hit of [height(foot, (d0 - 0.06) * u), height((w0 - 0.06) * u, 0)]) {
      if (!hit || hit.kind !== "walk" || Math.abs(hit.y - p.at.y - Number(path.rise)) > 0.013)
        throw Error("Disconnected native approach: " + JSON.stringify({ hit, u, lod }));
    }
  }
  expect(height(foot, -d0 / 2 - 0.08)).toBeUndefined();
  const hash = createHash("sha256");
  let triangles = 0;
  for (const part of rides) {
    hash.update(JSON.stringify([part.id, part.yaw, part.at, part.params]));
    for (const m of part.meshes) {
      triangles += m.indices.length / 3;
      hash.update(m.positions).update(m.indices);
    }
  }
  console.log("AMUSEMENT", JSON.stringify({ seed: map.seed, pier, lod, bytes, triangles,
    cabins: wp.cabins, radius: wp.radius, length: ep.length, lane: ep.lane, walk: [w0,d0], at: w.at }));
  return { triangles, hash: hash.digest("hex"), radius: wp.radius, cabins: wp.cabins, length: ep.length, sockets };
}

it("links the garden approach to the native boarding datum and existing streetscape at all LODs", async () => {
  const cases = [];
  for (const level of [0,1,2] as const) cases.push((await inspect(world(261,"russia"),false,level)).triangles);
  expect(cases).toEqual([...cases].sort((x,y) => y-x));
}, 20000);

it("serves a folded pier queue from the long side of the public way at three real LODs", async () => {
  for (const level of [0,1,2] as const) await inspect(world(717,"american",{ mirror: true }),true,level);
}, 20000);

it("preserves explicit pin geometry across regions; seed variation stays structural and repeatable", async () => {
  const first = await inspect(world(717,"russia",{layout:"pier"}),true,1);
  expect(await inspect(world(717,"russia",{layout:"pier"}),true,1)).toEqual(first);
  const other = await inspect(world(154,"russia",{layout:"pier"}),true,1);
  expect([other.radius,other.length]).not.toEqual([first.radius,first.length]);
  const plan = { layout: "garden", radius: 17.1, cabins: 15, length: 6.4, mirror: false };
  // This native broad crown previously crossed the path by 149 mm.
  const fixed = await inspect(world(73,"american",plan),false,1);
  for (const lod of [0,2] as const)
    expect((await inspect(world(73,"american",plan),false,lod)).sockets).toEqual(fixed.sockets);
  expect([fixed.radius,fixed.cabins,fixed.length]).toEqual([17.1,15,6.4]);
}, 20000);

it("declines a mismatched platform and an altered cabin intruding into the loading strip", async () => {
  const resolve = createResolver();
  const ride = async (classId: string, deck: number) => {
    const r = await resolve({ id: classId, classId, params: { deck, booth: true }, seed: 221, lod: 1 });
    if (!r.asset) throw Error(r.issue.message);
    return r.asset;
  };
  const wheel = await resolve({ classId: "observation-wheel", id: "wheel", seed: 76, lod: 1, params: {deck:0.42} });
  if (!wheel.asset) throw Error(wheel.issue.message);
  const landing = await ride("ride-entry",0.42);
  expect(dock(wheel.asset, landing)).toBeDefined();
  expect(dock(wheel.asset, await ride("ride-entry",0.49))).toBeUndefined();
  const shifted = wheel.asset.meshes.map((m) => {
    const positions = m.positions.slice();
    for (const r of m.surfaces ?? []) if (r.part === "car0.lower")
      for (let j = r.firstIndex; j < r.firstIndex + r.indexCount; j++)
        positions[Number(m.indices[j]) * 3 + 2] = 2.6;
    return { ...m, positions };
  });
  expect(dock({ ...wheel.asset, meshes: shifted }, landing)).toBeUndefined();
});

it("rejects reserved, wet and protected land, conflicting controls and quotas without partial stock", async () => {
  const good = world(512,"russia");
  const points = [{ x: 80,z: 20 }, { x: 169,z: 20 }, { x: 169,z: 103 }, { x: 80,z: 103 }];
  // The park's pin lies outside the restricted sliver; rotating the complete
  // footprint through it is still forbidden. Check both land-use labels.
  const sliver = [{ x: at.x + 2, z: 8 }, { x: at.x + 5, z: 8 },
    { x: at.x + 5, z: 112 }, { x: at.x + 2, z: 112 }];
  const reserved = { kind: "point", role: "object", id: "prior", at, priority: 1,
    need: { classId: "fountain" } } as const;
  const rejected: readonly (readonly [VectorMap, RegExp?])[] = [
    [{ ...world(717,"american"), features: [pin({mirror:true}, -0.24)] }, /surveyed relief limit/],
    [{ ...good, context: { era: "medieval" } }],
    [{ ...good, context: { landUse: "industrial" } }],
    [{ ...good, features: [pin({ bogus: 123 },0)] }],
    [{ ...good, features: [pin({ cabins: 28 },0)] }],
    [{ ...good, features: [{ kind: "area", role: "lake", id: "basin", points }, ...good.features] }, /pin is in water/],
    [{ ...good, features: [reserved, ...good.features] }, /overlaps reservation pin:prior/],
    ...(["service", "industrial"] as const).map((landUse) => [
      { ...good, features: [...good.features, { id: "restricted-strip", kind: "area", role: "district",
        context: { landUse }, points: sliver }] }, /footprint crosses into service or industrial land/,
    ] as const),
    [{ ...good, features: [{ kind: "area", role: "district", id: "fair", points,
      required: [{ classId: "amusement-court", id: "quota" }] }] }],
  ];
  for (const [map, reason] of rejected) {
    const r = await openVectorGeneration(map).page({ page, lod: 2 });
    const issue = r.issues.find(i => i.source === "fair");
    expect(issue).toBeDefined();
    expect(["conflict", "unsupported"]).toContain(issue?.code);
    if (reason) {
      expect(issue?.code).toBe("conflict");
      expect(issue?.message).toMatch(reason);
    }
    expect(r.instances.some((i) => i.source === "fair")).toBe(false);
  }
  const control = await openVectorGeneration({ ...good, features: [] }).page({ page, lod: 2 });
  expect(control.issues).toEqual([]);
  expect(control.instances.some((i) => i.providerId === "public-space.observation-wheel")).toBe(false);
}, 20000);

it("keeps each complete dry court on the existing footway and refuses a shifted road through the stairs", async () => {
  for (const [seed, region, radius, cabins, length, street] of [
    [261, "russia", 15.8, 14, 6.4, 62.57164],
    [717, "american", 19.6, 16, 8.4, 51.26524],
  ] as const) {
    // Independently surveyed addresses. The point marks the same axis in
    // both plans but the two street mouths are over 11 metres apart.
    const drawing = (z: number, renderCourt: boolean): VectorMap => ({
      version: 1, mode: "exterior", seed, context: {
        region, era:"modern", density: 0, walkLeftDemand: 1, walkRightDemand: 1,
      },
      features: [
        town,
        { id: "avenue", kind: "line", role: "road", width: 10, points: [{x:5,z}, {x:123,z}] },
        ...(renderCourt ? [{ ...pin({ radius, cabins, length, mirror: region === "american" },0),
          at: { x:64,z:30 } }] : []),
      ],
    });
    const show = async (z: number, include: boolean) =>
      openVectorGeneration(drawing(z,include)).page({ page, lod: 0 });
    const [before, after] = [await show(street,false), await show(street,true)];
    expect(before.issues).toEqual([]);
    expect(after.issues).toEqual([]);
    const road = (i: Instance) => i.source === "avenue" && i.classId === "road";
    const copies = before.instances.filter(road);
    expect(copies.length).toBeGreaterThan(0);
    const same = (items: readonly Instance[]) => {
      const hash = createHash("sha256");
      for (const item of items) {
        hash.update(JSON.stringify([item.id,item.at,item.yaw,item.params]));
        for (const m of item.meshes) hash.update(m.positions).update(m.indices);
      }
      return hash.digest("hex");
    };
    expect(same(after.instances.filter(road))).toBe(same(copies));
    const grid = new SurfaceGrid({ min:{x:0,z:0}, max:{x:128,z:128} });
    for (const part of after.instances) if (road(part) || part.classId === "public-paving")
      for (const m of part.meshes) Array.from(grid.add(part,m));
    const pad = after.instances.find((i) => i.source === "fair" && i.classId === "public-paving");
    if (!pad) throw Error("Missing walk on full street map");
    // Keep the authored sub-millimetre inputs. Test the measured outside
    // edge against the ADMITTED road station rather than the raw number.
    const kerb = Math.round(street * 1000) / 1000 - 5;
    expect(pad.at.z + Number(pad.params?.depth) / 2).toBeCloseTo(kerb, 7);
    for (const x of [63,64,65]) {
      for (const dz of [-0.1,0.1]) expect(grid.sample(x,kerb + dz)?.kind).toBe("walk");
      expect(grid.sample(x,street)?.kind).toBe("road");
    }
    const conflict = await show(44,true);
    expect(conflict.issues.some((v) => v.source === "fair" && v.code === "conflict")).toBe(true);
    expect(conflict.instances.some((i) => i.source === "fair")).toBe(false);
    const mark = {page, lod:0 as const, revision:1, epoch:1};
    const bytes = packetBytes(readPacket({result:after,stamp:mark,elapsedMs:0},mark));
    expect(bytes).toBeLessThan(LIMITS.pageBytes);
    console.log("COURT-ROAD", JSON.stringify({ seed, bytes, roadHash: same(copies),
      family: after.instances.filter(i => i.source === "fair").map(i => [
        i.id, i.meshes.reduce((sum,m) => sum + m.indices.length/3,0),
      ]) }));
  }
},20000);

// Streets remain in place; only the outer public edge may grow. Check
// every rendering tier on the actual frontage, not a detached sandbox.
for (const [seed, region, radius, cabins, length, street] of [
  [261, "russia", 15.8, 14, 6.4, 62.57164],
  [717, "american", 19.6, 16, 8.4, 51.26524],
] as const) it("meets the second ride from the existing " + region + " public way", async () => {
  const pier = region === "american";
  const drawing = (extra: Values): VectorMap => ({
    version: 1, mode: "exterior", seed, context: {
      region, era:"modern", density: 0, walkLeftDemand: 1, walkRightDemand: 1,
    },
    features: [town,
      { id: "avenue", kind: "line", role: "road", width: 10, points: [{x:5,z:street}, {x:123,z:street}] },
      { ...pin({radius, cabins, length, mirror: pier, ...extra},0), at:{x:64,z:30} }],
  });
  const dual = openVectorGeneration(drawing({carousel: true}));
  const original = openVectorGeneration(drawing({}));
  const fingerprint = (items: readonly Instance[]) => {
    const hash = createHash("sha256");
    for (const i of items) {
      hash.update(JSON.stringify([i.id,i.at,i.yaw,i.params]));
      for (const m of i.meshes) hash.update(m.positions).update(m.indices);
    }
    return hash.digest("hex");
  };
  for (const lod of [0,1,2] as const) {
    const result = await dual.page({ page, lod });
    expect(result.issues).toEqual([]);
    const mark = { page, lod, epoch: 1, revision: 1 };
    const bytes = packetBytes(readPacket({result,stamp:mark,elapsedMs:0},mark));
    expect(bytes).toBeLessThan(LIMITS.pageBytes);
    const family = result.instances.filter(i => i.source === "fair");
    const one = (key: string) => {
      const i = family.find(p => p.id === "court:" + key + ":pin:fair");
      if (!i) throw Error("Missing component " + key);
      return i;
    };
    const main = one("walk"), branch = one("branch"), ride = one("carousel");
    expect(family).toHaveLength(pier ? 9 : 11);
    expect([ride.providerId,branch.providerId]).toEqual(["public-space.carousel","base.public-paving"]);
    expect(ride.params?.lantern).toBe(!pier);
    expect(ride.params?.flying).toBe(!pier);
    expect(Number(ride.params?.stations) === 10).toBe(pier);
    expect(ride.yaw).toBe(pier ? 0 : Math.PI / 2);
    const before = await original.page({ page, lod });
    expect(before.issues).toEqual([]);
    const keep = (i: Instance) => (i.source === "fair" || i.source === "avenue") && i !== ride && i !== branch;
    expect(fingerprint(result.instances.filter(keep))).toBe(fingerprint(before.instances.filter(keep)));
    const grid = new SurfaceGrid({ min:{x:0,z:0}, max:{x:128,z:128} });
    for (const i of result.instances)
      if (i === main || i === branch || (i.source === "avenue" && i.classId === "road"))
        for (const m of i.meshes) Array.from(grid.add(i,m));
    const reach = Number(ride.params?.radius) + 0.32 * Number(ride.params?.steps);
    const step = { x: ride.at.x + Math.sin(ride.yaw) * reach, z: ride.at.z + Math.cos(ride.yaw) * reach };
    const half = Number(branch.params?.width) / 2;
    const edge = main.at.x + (pier ? 1 : -1) * Number(main.params?.width) / 2;
    expect(branch.at.x + (pier ? -half : half)).toBeCloseTo(edge,6);
    expect(step.x).toBeCloseTo(pier ? branch.at.x : edge - 2 * half,6);
    expect(step.z).toBeCloseTo(branch.at.z - (pier ? Number(branch.params?.depth) / 2 : 0),6);
    expect(Math.abs(branch.at.y - ride.at.y)).toBeLessThan(1e-5);
    const kerb = Math.round(street * 1000) / 1000 - 5;
    const line = [
      [main.at.x, kerb + 0.11], [main.at.x, branch.at.z],
      [step.x, branch.at.z], [step.x, step.z],
    ] as const;
    let samples = 0;
    for (let j=1;j<line.length;++j) {
      const [x,z]=line[j-1]!, [endX,endZ]=line[j]!;
      const dx=endX-x, dz=endZ-z;
      const count=Math.ceil(Math.hypot(dx,dz)/0.09);
      for (let k=0;k<count;++k) for (const side of [-0.44,0,0.44]) {
        const u=(k+0.5)/count, px=x+dx*u+(dz ? side : 0), pz=z+dz*u+(dx ? side : 0);
        const hit=grid.sample(px,pz);
        if (hit?.kind !== "walk") throw Error("Disconnected branch "+JSON.stringify({lod,px,pz,hit}));
        ++samples;
      }
    }
    expect(grid.sample(step.x - Math.sin(ride.yaw)*0.08,step.z - Math.cos(ride.yaw)*0.08)).toBeUndefined();
    console.log("SECOND-RIDE",JSON.stringify({seed,lod,bytes,samples,step,at:ride.at,stations:ride.params?.stations,
      coaches:ride.params?.coaches,triangles:ride.meshes.reduce((s,m)=>s+m.indices.length/3,0)}));
  }
  // A high-priority reservation on only the additional wing must still
  // veto the entire group, not silently erase the second demand.
  const obstacle: Pin = {kind:"point",role:"object",priority:1,id:"occupied",
    at:{x:pier?94:46,z:pier?35:40},need:{classId:"fountain"}};
  const map = drawing({carousel:true});
  const blocked = await openVectorGeneration({...map,features:[obstacle,...map.features]}).page({page,lod:2});
  expect(blocked.instances.some(i=>i.source==="occupied")).toBe(true);
  expect(blocked.instances.some(i=>i.source==="fair")).toBe(false);
  expect(blocked.issues.some(i=>i.source==="fair" && i.code==="conflict")).toBe(true);
},20000);

it("rejects malformed second-ride requests and an actual stair shifted away from its port",async()=>{
  const bad=await openVectorGeneration(world(261,"russia",{carousel:"yes"})).page({page,lod:2});
  expect(bad.issues.some(i=>i.source==="fair" && i.code==="unsupported")).toBe(true);
  expect(bad.instances.some(i=>i.source==="fair")).toBe(false);
  const resolved=await createResolver()({id:"horse",classId:"carousel",seed:21,lod:1,
    params:{steps:3,overhang:0.31}});
  if (!resolved.asset) throw Error(resolved.issue.message);
  expect(carouselThreshold(resolved.asset)).toBeDefined();
  const meshes=resolved.asset.meshes.map(m=>{
    const positions=m.positions.slice();
    for(const range of m.surfaces??[]) if(range.part==="base.step.0")
      for(let i=range.firstIndex;i<range.firstIndex+range.indexCount;++i){
        const k=Number(m.indices[i])*3+2;
        positions[k]=Number(m.positions[k])-0.013;
      }
    return {...m,positions};
  });
  expect(carouselThreshold({...resolved.asset,meshes})).toBeUndefined();
});

/** @param i - Native instance at the current LOD.
 * @returns Indexed horizontal extents in the world (fixture yaw included).
 * Measure real bounds rather than assuming nominal bench settings. */
function pavingExtents(i: Instance) {
  let loX = Infinity, loZ = Infinity, hiX = -Infinity, hiZ = -Infinity;
  const c = Math.cos(i.yaw), s = Math.sin(i.yaw);
  for (const m of i.meshes) for (const index of m.indices) {
    const k = Number(index) * 3, x = Number(m.positions[k]), z = Number(m.positions[k+2]);
    const xx = i.at.x + c*x + s*z, zz = i.at.z + c*z - s*x;
    loX = Math.min(loX, xx); hiX = Math.max(hiX, xx);
    loZ = Math.min(loZ, zz); hiZ = Math.max(hiZ, zz);
  }
  return { loX, loZ, hiX, hiZ };
}

for (const [seed, region, radius, cabins, length, road] of [
  [261, "russia", 15.8, 14, 6.4, 62.57164],
  [717, "american", 19.6, 16, 8.4, 51.26524],
] as const) it("adds a coherent " + region + " rest area without moving the authored rides", async () => {
  const pier = region === "american", open = (extra: Values) => openVectorGeneration({
    version: 1, mode: "exterior", seed, context: {
      region, era:"modern", density: 0, walkLeftDemand: 1, walkRightDemand: 1,
    },
    features: [town,
      { id:"avenue", kind:"line", role:"road", width:10, points:[{x:5,z:road},{x:123,z:road}] },
      { ...pin({radius, cabins, length, mirror:pier, carousel:true, ...extra},0), at:{x:64,z:30} }],
  });
  const m = open({landscape:true}), legacy = open({landscape:false});
  const picks = pier ? ["wait-bed-in","wait-bench-in","wait-bench-out","wait-bed-out"]
                     : ["quiet-apron","quiet-bench","quiet-bed-first","quiet-bed-last"];
  const old = (i: Instance) => (i.source === "fair" || i.source === "avenue") &&
    !picks.some(k => i.id === "court:" + k + ":pin:fair");
  const digest = (items: readonly Instance[]) => {
    const d = createHash("sha256");
    for (const i of items) {
      d.update(JSON.stringify([i.id,i.at,i.yaw,i.params]));
      for (const b of i.meshes) d.update(b.positions).update(b.indices);
    }
    return d.digest("hex");
  };
  let positions: ReadonlyArray<Instance["at"]> | undefined;
  for (const lod of [2,1,0] as const) {
    const actual = await m.page({page,lod}), untouched = await legacy.page({page,lod});
    expect(actual.issues).toEqual([]);
    expect(untouched.issues).toEqual([]);
    expect(digest(actual.instances.filter(old))).toBe(digest(untouched.instances.filter(old)));
    const get = (id: string) => {
      const i = actual.instances.find(p => p.id === "court:" + id + ":pin:fair");
      if (!i) throw Error("Missing landscape child: " + id);
      return i;
    };
    const moved = picks.map(get), walk = get("walk"), w = pavingExtents(walk);
    expect(moved.filter(i => i.providerId === "streetscape.planter")).toHaveLength(2);
    expect(moved.filter(i => i.providerId === "streetscape.waiting-seats")).toHaveLength(pier ? 2 : 1);
    const anchors = moved.map(i => i.at);
    if (positions) for (const [i,a] of anchors.entries()) {
      const b = positions[i];
      if (!b) throw Error("Missing canonical landscape anchor");
      expect(Math.abs(a.x-b.x) + Math.abs(a.y-b.y) + Math.abs(a.z-b.z)).toBeLessThan(1e-4);
    } else positions = anchors;
    const grid = new SurfaceGrid({min:{x:0,z:0},max:{x:128,z:128}});
    for (const i of actual.instances)
      if (i.classId === "public-paving" || (i.source === "avenue" && i.classId === "road"))
        for (const p of i.meshes) Array.from(grid.add(i,p));
    const kerb = Math.round(road * 1000) / 1000 - 5;
    expect(grid.sample(64,kerb + 0.1)?.kind).toBe("walk");
    expect(grid.sample(64,road)?.kind).toBe("road");
    if (!pier) {
      const pad = get("quiet-apron"), bench = get("quiet-bench");
      const p = pavingExtents(pad);
      expect(p.loX).toBeCloseTo(w.hiX,4);
      expect(bench.at.x).toBeGreaterThan(p.hiX);
      expect(bench.yaw).toBe(-Math.PI/2);
      for(let k=0;k<=35;++k) for(const dz of [-0.52,0,0.52])
        expect(grid.sample(p.loX-0.25+(p.hiX-p.loX+0.1)*k/35,pad.at.z+dz)?.kind).toBe("walk");
    } else {
      const inside = pavingExtents(get("wait-bench-in")), outside = pavingExtents(get("wait-bench-out"));
      expect(inside.loX-outside.hiX).toBeGreaterThanOrEqual(0.99);
      for (const child of moved) {
        expect(pavingExtents(child).hiZ).toBeLessThan(w.loZ-0.14);
        expect(grid.sample(child.at.x,w.loZ+0.18)?.kind).toBe("walk");
      }
    }
    const mark = {page,lod,revision:1,epoch:1};
    expect(packetBytes(readPacket({result:actual,stamp:mark,elapsedMs:0},mark))).toBeLessThan(LIMITS.pageBytes);
  }
}, 20000);

it("rejects non-boolean landscape requests instead of exposing partial furnished stock", async () => {
  const broken = await openVectorGeneration(world(261,"russia",{landscape:"on"})).page({page,lod:2});
  expect(broken.issues.some(i => i.source === "fair" && i.code === "unsupported")).toBe(true);
  expect(broken.instances.some(i => i.source === "fair")).toBe(false);
});

it("keeps the original offer when optional furniture stock is not installed", async () => {
  const close = createResolver(routeProviders, { domain:"exterior" });
  const offer = {
    id:"garden-test", classId:"amusement-court", lod:2 as const, seed:261,
    context:{era:"modern",region:"russia"} as const,
    params:{layout:"garden",radius:15.8,cabins:14,length:6.4,mirror:false} as Values,
  };
  let rejected = 0;
  const withoutPlanters: Parameters<typeof resolveSite>[1] = (r) => {
    if (r.classId !== "planter") return close(r);
    ++rejected;
    return Promise.resolve({issue:{source:r.id,code:"unsupported",message:"No planter in this catalog."}});
  };
  const original = await resolveSite(offer, withoutPlanters);
  if (!original.asset) throw Error(original.issue.message);
  expect(original.asset.classId).toBe("amusement-court");
  expect(rejected).toBe(0);
  const furnished = await resolveSite({...offer,params:{...offer.params,landscape:true}}, withoutPlanters);
  expect(furnished.issue?.code).toBe("conflict");
  expect(furnished.asset).toBeUndefined();
  expect(rejected).toBeGreaterThan(0);
});

/** @param map - The actual editable map from the Editor.
 * @param options - Extra park demands used alone or with previous additions.
 * @returns The same authored terrain and street controls, no fixture-only placement code. */
function withPicnic(map: VectorMap, options: Values) {
  const features = map.features.map(f => f.kind === "point" && f.need?.classId === "amusement-court"
    ? { ...f, need: { ...f.need, params: { ...f.need.params, ...options } } } : f);
  return { ...map, features };
}

for (const { name, map } of amusementCourtExamples) it("connects the picnic layout of " + name, async () => {
  const pier = map.context?.region === "american";
  const common = { carousel: true, landscape: true }, old = openVectorGeneration(withPicnic(map, common));
  const next = openVectorGeneration(withPicnic(map, { ...common, picnic: true }));
  const prefix = "court:picnic-";
  const digest = (items: readonly Instance[]) => {
    const d = createHash("sha256");
    for (const i of items) {
      d.update(JSON.stringify([i.id,i.at,i.yaw,i.params]));
      for (const b of i.meshes) d.update(b.positions).update(b.indices);
    }
    return d.digest("hex");
  };
  let reference: readonly {id: string; at: Instance["at"]}[] | undefined;
  for (const lod of [2,1,0] as const) {
    const a = await next.page({page,lod}), b = await old.page({page,lod});
    expect(a.issues).toEqual([]);
    expect(b.issues).toEqual([]);
    const unchanged = (i: Instance) => (i.source === "fair" || i.source === "avenue") && !i.id.startsWith(prefix);
    expect(digest(a.instances.filter(unchanged))).toBe(digest(b.instances.filter(unchanged)));
    const newParts = a.instances.filter(i=>i.id.startsWith(prefix));
    expect(newParts).toHaveLength(3);
    const get = (key: string) => {
      const i = a.instances.find(p=>p.id === "court:" + key + ":pin:fair");
      if (!i) throw Error("Missing picnic surface: " + key);
      return i;
    };
    const tables = newParts.filter(i=>i.classId==="park-table");
    expect(tables).toHaveLength(pier ? 2 : 1);
    expect(tables.some(i=>i.params?.shade === true)).toBe(true);
    const positions = newParts.map(({ id, at }) => ({ id, at }));
    if (reference) expect(positions).toEqual(reference);
    else reference = positions;
    const pad = get("picnic-pad"), walk = get("walk"), w = pavingExtents(walk), p = pavingExtents(pad);
    const grid = new SurfaceGrid({min:{x:0,z:0},max:{x:128,z:128}});
    for (const i of a.instances)
      if (i.classId==="public-paving" || (i.source==="avenue" && i.classId==="road"))
        for (const m of i.meshes) Array.from(grid.add(i,m));
    const height = pad.at.y + Number(pad.params?.rise);
    const sample = (x: number,z: number) => {
      const hit = grid.sample(x,z);
      expect(hit?.kind, "native route at " + x + " " + z).toBe("walk");
      // Near paving bevels both mating courses by 9 mm. A native
      // continuous strip must keep that shallow seam, not force a flat box.
      expect(Math.abs((hit?.y ?? Infinity) - height)).toBeLessThan(0.0105);
    };
    for (const table of tables) {
      let lowest = Infinity;
      for(const m of table.meshes) for(const j of m.indices)
        lowest = Math.min(lowest, table.at.y + Number(m.positions[3*j+1]));
      expect(lowest).toBeCloseTo(height,5);
      sample(table.at.x,table.at.z);
    }
    // Both real approaches remain connected. The routes below sample
    // a 1.4m-wide strip, not a row of exact coplanar edge vertices.
    const start = pier ? w.loX+0.18 : w.hiX-0.18;
    const end = pier ? p.loX+0.25 : pavingExtents(tables[0]!).loX-0.13;
    const routeZ = pier ? p.hiZ - 0.88 : pad.at.z;
    for (let n=0;n<=96;n++) for (const dz of [-0.69,0,0.69])
      sample(start + (end-start)*n/96,routeZ+dz);
    if(pier) for(const table of tables) expect(pavingExtents(table).hiZ).toBeLessThan(p.hiZ-1.64);
    else {
      const link = get("picnic-link"), l = pavingExtents(link);
      expect(l.loX).toBeCloseTo(w.hiX,5);
      expect(l.hiX).toBeCloseTo(p.loX,5);
      expect(pavingExtents(tables[0]!).loX-p.loX).toBeGreaterThan(1.6);
    }
    const mark = {page,lod,revision:1,epoch:1};
    expect(packetBytes(readPacket({result:a,stamp:mark,elapsedMs:0},mark))).toBeLessThan(LIMITS.pageBytes);
    console.log("PICNIC",JSON.stringify({name,lod,pad:pad.at,bounds:p,tables:tables.map(i=>[i.at,i.params?.seats])}));
  }
}, 24000);

it("does not reserve picnic stock by default and rejects a blocked new terrace intact", async () => {
  const map = amusementCourtExamples.find(e=>e.map.context?.region==="american")?.map;
  if (!map) throw Error("Missing boardwalk control");
  const obstruction: Pin = { id:"new-terrace-occupied", kind:"point", role:"object", priority:1,
    at:{x:34,z:43.9}, need:{classId:"fountain",params:{radius:1.55}} };
  const drawing = {...map,features:[obstruction,...map.features]};
  const run = (options: Values) => openVectorGeneration(withPicnic(drawing,options)).page({page,lod:2});
  const old = await run({}), bad = await run({ picnic: true });
  expect(old.issues).toEqual([]);
  expect(old.instances.some(i=>i.source==="fair")).toBe(true);
  expect(old.instances.some(i=>i.source===obstruction.id)).toBe(true);
  expect(old.instances.some(i=>i.classId==="park-table")).toBe(false);
  expect(bad.issues.some(i=>i.source==="fair" && i.code==="conflict")).toBe(true);
  expect(bad.instances.some(i=>i.source==="fair")).toBe(false);
  expect(bad.instances.some(i=>i.source===obstruction.id)).toBe(true);
  const malformed = await run({picnic:"false"});
  expect(malformed.issues.some(i=>i.source==="fair" && i.code==="unsupported")).toBe(true);
}, 18000);

it("keeps mirrors usable with a surveyed opposite verge and unshaded winter stock", async () => {
  const size: number[][] = [];
  for (const [seed, region] of [[261,"russia"],[280,"russia"],[717,"american"]] as const) {
    const original = amusementCourtExamples.find(e=>e.map.context?.region===region)?.map;
    if (!original) throw Error("Missing park mirroring control");
    const authored = withPicnic({ ...original, seed, context: { ...original.context, winter: 0.9 } },
      { picnic:true, mirror:region==="russia" });
    const result = await openVectorGeneration(authored).page({page,lod:2});
    expect(result.issues).toEqual([]);
    const pad = result.instances.find(i=>i.id==="court:picnic-pad:pin:fair");
    const walk = result.instances.find(i=>i.id==="court:walk:pin:fair");
    if (!pad || !walk) throw Error("Expected mirror side or independently clear fallback");
    expect(pavingExtents(pad).loX).toBeGreaterThanOrEqual(pavingExtents(walk).hiX-1e-4);
    const tables = result.instances.filter(i=>i.source==="fair"&&i.classId==="park-table");
    expect(tables).toHaveLength(region==="russia" ? 1 : 2);
    expect(tables.every(i=>i.params?.shade===false)).toBe(true);
    size.push(tables.map(i=>Number(i.params?.seats)));
  }
  expect(size[0]).not.toEqual(size[1]);
},18000);

it("closes distinct garden loops through the carousel and main routes without moving their stock", async () => {
  const template = amusementCourtExamples.find(e=>e.map.context?.region==="russia")?.map;
  if (!template) throw Error("Missing signed Garden control");
  const prefix = "court:loop-";
  const digest = (items: readonly Instance[]) => {
    const d = createHash("sha256");
    for (const i of items) {
      d.update(JSON.stringify([i.id,i.at,i.yaw,i.params]));
      for (const b of i.meshes) d.update(b.positions).update(b.indices);
    }
    return d.digest("hex");
  };
  const page = { x: 0, z: 0 };
  const get = (instances: readonly Instance[], key: string) => {
    const i = instances.find(p=>p.id === "court:" + key + ":pin:fair");
    if (!i) throw Error("Missing loop surface: " + key);
    return i;
  };
  const lengths:number[]=[];
  for (const [seed, programme] of [
    [261,{ carousel:true, landscape:true, picnic:true }],
    [280,{ carousel:true }],
  ] as const) {
    // Keep the original Garden map for its native road; on the second
    // seed independently survey where its changed main walk meets a street.
    let map = {...template,seed};
    if (seed !== template.seed) {
      const survey = await openVectorGeneration(withPicnic({
        ...map,features:map.features.filter(f=>f.id!=="avenue"),
      },programme)).page({page,lod:2});
      expect(survey.issues).toEqual([]);
      const z = Math.round(pavingExtents(get(survey.instances,"walk")).hiZ*1000)/1000 + 5;
      map = { ...map,features:map.features.map(f=>f.id==="avenue" && f.kind==="line"
        ? { ...f,points:f.points.map(v=>({...v,z})) } : f) };
    }
    const before = openVectorGeneration(withPicnic(map,programme));
    const after = openVectorGeneration(withPicnic(map,{...programme,gardenLoop:true}));
    let canonical: readonly Instance["at"][] | undefined;
    for (const lod of [2,1,0] as const) {
      const original=await before.page({page,lod}), candidate=await after.page({page,lod});
      expect(original.issues).toEqual([]);
      expect(candidate.issues).toEqual([]);
      expect(digest(candidate.instances.filter(i=>!i.id.startsWith(prefix))))
        .toBe(digest(original.instances));
      const newParts = candidate.instances.filter(i=>i.id.startsWith(prefix));
      expect(newParts).toHaveLength(2);
      const points=newParts.map(i=>i.at);
      if (canonical) expect(points).toEqual(canonical);
      else canonical=points;
      const outside=get(candidate.instances,"loop-outside"), back=get(candidate.instances,"loop-return");
      const walk=get(candidate.instances,"walk"), branch=get(candidate.instances,"branch");
      const a=pavingExtents(outside), b=pavingExtents(back), first=pavingExtents(branch), last=pavingExtents(walk);
      expect(a.loZ).toBeCloseTo(first.hiZ,5);
      expect(a.hiZ).toBeCloseTo(b.loZ,5);
      expect(b.hiX).toBeCloseTo(last.loX,5);
      const width = a.hiX-a.loX;
      expect(width).toBeGreaterThanOrEqual(1.6-1e-5);
      const grid=new SurfaceGrid({min:{x:0,z:0},max:{x:128,z:128}});
      for(const i of candidate.instances)
        if(i.classId==="public-paving" || (i.source==="avenue"&&i.classId==="road"))
          for(const m of i.meshes) Array.from(grid.add(i,m));
      const height=outside.at.y+Number(outside.params?.rise);
      const route = [
        [walk.at.x,last.hiZ-0.8], [walk.at.x,branch.at.z], [outside.at.x,branch.at.z],
        [outside.at.x,back.at.z], [walk.at.x,back.at.z], [walk.at.x,last.hiZ-0.8],
      ] as const;
      let sampled=0;
      for(let j=1;j<route.length;++j){
        const [x,z]=route[j-1]!,[xx,zz]=route[j]!, length=Math.hypot(xx-x,zz-z);
        const steps=Math.ceil(length / 0.13);
        for(let i=0;i<=steps;i++)for(const r of [-0.69,0,0.69]){
          const u=i/steps,qx=x+u*(xx-x)+(Math.abs(zz-z)>1e-5?r:0),
            qz=z+u*(zz-z)+(Math.abs(xx-x)>1e-5?r:0);
          const hit=grid.sample(qx,qz);
          if(hit?.kind!=="walk" || Math.abs(hit.y-height)>0.0105)
            throw Error("Garden loop has no continuous bearing at "+JSON.stringify({seed,lod,j,qx,qz,hit}));
          ++sampled;
        }
      }
      // A loop makes a clear central planting island, not another plain
      // rectangle laid over the entire garden.
      expect(grid.sample((a.hiX+last.loX)/2,(a.loZ+a.hiZ)/2)).toBeUndefined();
      if(lod===2) lengths.push(a.hiZ-a.loZ);
      console.log("GARDEN-LOOP",JSON.stringify({ seed,lod,width,length:a.hiZ-a.loZ,sampled,
        outside:outside.at,back:back.at }));
    }
  }
  expect(lengths).toHaveLength(2);
  expect(lengths[0]! - lengths[1]!).toBeGreaterThan(5);
},30000);

it("does not partially soften a constrained Garden loop or add it to the Boardwalk", async () => {
  const garden=amusementCourtExamples.find(e=>e.map.context?.region==="russia")?.map;
  const pier=amusementCourtExamples.find(e=>e.map.context?.region==="american")?.map;
  if(!garden||!pier) throw Error("Missing signed park controls");
  const old=await openVectorGeneration(withPicnic(garden,{carousel:true,mirror:true})).page({page,lod:2});
  expect(old.issues).toEqual([]);
  expect(old.instances.some(i=>i.source==="fair")).toBe(true);
  for (const [base, options, code] of [
    [garden,{carousel:true,mirror:true,gardenLoop:true},"conflict"],
    [garden,{gardenLoop:true},"unsupported"],
    [pier,{carousel:true,gardenLoop:true},"unsupported"],
  ] as const) {
    const r=await openVectorGeneration(withPicnic(base,options)).page({page,lod:2});
    expect(r.issues.some(i=>i.source==="fair"&&i.code===code)).toBe(true);
    expect(r.instances.some(i=>i.source==="fair")).toBe(false);
  }
},16000);
