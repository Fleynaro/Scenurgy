import { expect, it } from "vitest";
import {
  openVectorGeneration, owner, pageBounds, type Instance, type Page, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { walkUpContact } from "../../../apps/client/games/drive/walk-up-contact";
// eslint-disable-next-line no-restricted-imports -- read the owner's physical survey chart.
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";

const layout = (seed: number, detail = .85): VectorMap => ({
  version: 1, mode: "exterior", seed, features: [], context: {
    region: "russia", era: "modern", density: .71, cost: .42, urbanDetail: detail, warmth: .46,
  },
});
const role = ":screened-court:";
const site = (x: number, z: number, turn: string) => address("~auto:0:0:region", "parcel", x, z, turn, 0);
const samples = [
  { seed: 162, page: { x: 0, z: -2 }, parcel: site(2, -1, "s"), play: "sandpit" },
  { seed: 194, page: { x: -1, z: 0 }, parcel: site(-2, -1, "e"), play: "sandpit" },
  { seed: 194, page: { x: 0, z: -1 }, parcel: site(0, -1, "s"), play: "climbing-frame" },
  { seed: 273, page: { x: 0, z: -2 }, parcel: site(1, -1, "e"), play: "climbing-frame" },
] as const;

function finish<T>(job: Generator<unknown, T>): T {
  for (;;) { const r = job.next(); if (r.done) return r.value; }
}

async function get(test: typeof samples[number], lod: 0 | 1 | 2) {
  const world = openVectorGeneration(layout(test.seed));
  const result = await world.page({ page: test.page, lod });
  expect(result.issues).toEqual([]);
  const root = test.parcel + role;
  const parts = result.instances.filter(i => i.id.startsWith(root) && !i.id.endsWith(":quarter-entry-plates"));
  const ids = parts.map(p => p.id.slice(root.length));
  // The main traversal and both buildings are one lease. An existing public
  // apron may keep its own adjoining owner, but is loaded through native demand.
  const pages: Page[] = [test.page];
  if (!ids.includes("street")) for (const page of result.dependencies) {
    const data = await world.page({ page, lod });
    const extra = data.instances.filter(p => p.id === root + "street");
    if (extra.length) { parts.push(...extra); pages.push(page); break; }
  }
  const named = (id: string) => {
    const i = parts.find(p => p.id === root + id);
    if (!i) throw Error("Missing " + root + id);
    return i;
  };
  // The actual street contact sometimes crosses the signed edge before
  // the apron centre does. Request the receiving neighbour as foreground;
  // never extend a synthetic surface or use an out-of-page lookup.
  const street = named("street"), arrival = named("arrival");
  const bank = relative(street.at, street.yaw, arrival.at);
  for (const x of [bank.x - .62, bank.x + .62]) {
    const near = owner(offset(street.at, street.yaw, x, 0));
    if (pages.some(p => p.x === near.x && p.z === near.z)) continue;
    const neighbour = await world.page({page:near,lod});
    expect(neighbour.issues).toEqual([]);
    expect(neighbour.dependencies).toContainEqual(owner(street.at));
    expect(neighbour.instances.some(i => i.id === street.id)).toBe(false);
    pages.push(near);
  }
  return { parts, named, pages };
}

const measure = (i: Instance, field: "width" | "depth") => Number(i.params?.[field]);

it.each(samples)("joins the real street to four inward stair toes and both activities at $seed $parcel", async f => {
  const { named, parts, pages } = await get(f, 1);
  const [street, arrival, transverse, rear, screen] = ["street", "arrival", "transverse", "rear", "screen"].map(named) as [Instance, Instance, Instance, Instance, Instance];
  const entry = [0,1,2,3].map(n => named("entrance" + n));
  const [rest, play, seat, equipment] = ["rest-paving", "play-paving", "rest-stock", "play-stock"].map(named) as [Instance, Instance, Instance, Instance];
  expect(parts).toHaveLength(15);
  expect([rear.classId, screen.classId, rest.params?.use, play.params?.use, seat.classId, equipment.classId])
    .toEqual(["apartment", "apartment", "rest", "play", "bench", f.play]);
  expect(parts.every(i => i.meshes.some(m => m.indices.length))).toBe(true);
  expect(parts.filter(i => i !== street).every(i => JSON.stringify(owner(i.at)) === JSON.stringify(f.page))).toBe(true);
  expect(parts.some(i => ["road", "garage-row", "animal", "vehicle", "automobile", "fence"].includes(i.classId))).toBe(false);
  expect(Math.cos(rear.yaw - screen.yaw)).toBeCloseTo(-1);
  const bounds = pages.map(pageBounds);
  const min = { x: Math.min(...bounds.map(b => b.min.x)), z: Math.min(...bounds.map(b => b.min.z)) };
  const extent = Math.max(...bounds.flatMap(b => [b.max.x - min.x, b.max.z - min.z]));
  const grid = new SurfaceGrid({ min, max: { x: min.x + extent, z: min.z + extent } });
  for (const p of parts.filter(i => i.classId === "public-paving"))
    for (const mesh of p.meshes) finish(grid.add(p, mesh));
  const frame = (i: Instance) => relative(transverse.at, transverse.yaw, i.at);
  const fx = (x: number, z: number) => offset(transverse.at, transverse.yaw, x, z);
  const y = arrival.at.y + .23;
  const props = [seat, equipment].flatMap(i => Array.from(obstacles(i, new WeakMap())));
  let probes = 0;
  function follows(a: XZ, b: XZ, margin = .62) {
    const count = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / .12), xAxis = Math.abs(b.x - a.x) > .01;
    for (let n = 0; n <= count; n++) for (const band of [-margin, 0, margin]) {
      const p = fx(a.x + (b.x - a.x) * n / count + (xAxis ? 0 : band), a.z + (b.z - a.z) * n / count + (xAxis ? band : 0));
      const found = grid.sample(p.x, p.z, y);
      if (found?.kind !== "walk" || Math.abs(found.y - y) > .001)
        throw Error("Broken native estate walk " + JSON.stringify({ seed:f.seed, at:p, chart:[a,b,n,band], found }));
      expect(props.every(prop => {
        if (!prop) return true;
        const q = relative(prop, prop.yaw, p);
        return Math.abs(q.x) > prop.halfWidth + .02 || Math.abs(q.z) > prop.halfLength + .02;
      })).toBe(true);
      probes++;
    }
  }
  const a = frame(arrival), publicZ = frame(street).z;
  follows({ x:a.x, z:publicZ }, { x:a.x, z:0 });
  for (const spur of entry) {
    const q = frame(spur);
    follows({ x:a.x, z:0 }, {x:q.x,z:0});
    // Test the substrate separately from the native porch; a real first
    // step may already reach over the course near its centre.
    follows({x:q.x,z:0}, {x:q.x,z:q.z});
  }
  for (const pad of [rest, play]) {
    const q = frame(pad), sign = Math.sign(q.z), padEdge = q.z - sign * measure(pad,"depth") / 2;
    follows({x:a.x,z:0},{x:q.x,z:0});
    follows({x:q.x,z:0},{x:q.x,z:padEdge+sign*.65});
  }
  let nativeStairs = 0;
  for (const block of [rear, screen]) {
    for (const mesh of block.meshes) finish(grid.add(block, mesh));
    const native = finish(walkUpContact(block));
    if (native?.mode !== "continuous") throw Error("Missing physical apartment stair set " + block.id);
    const members = [...native.byMesh.values()].flat();
    for (const landing of members.filter(i => i.id.endsWith(".landing"))) {
      const stem = landing.id.slice(0, -"landing".length);
      const toe = Math.max(...members.filter(i => i.id.startsWith(stem)).map(i => i.max[2]));
      const x = (landing.min[0] + landing.max[0]) / 2;
      const vestibule = offset(block.at, block.yaw, x, toe + .25);
      expect(grid.sample(vestibule.x, vestibule.z, y)?.y).toBeCloseTo(y, 4);
      expect(entry.some(i => {
        const p = relative(i.at, i.yaw, vestibule);
        return Math.abs(p.x)<measure(i,"width")/2 && Math.abs(p.z)<measure(i,"depth")/2;
      })).toBe(true);
      const treads = members.filter(i => i.id.startsWith(stem) && i !== landing);
      expect(treads.length).toBeGreaterThan(1);
      for (const tread of treads) {
        const p = offset(block.at,block.yaw,(tread.min[0]+tread.max[0])/2,(tread.min[2]+tread.max[2])/2);
        expect(grid.sample(p.x,p.z,block.at.y + tread.max[1])?.y).toBeCloseTo(block.at.y + tread.max[1], 4);
      }
      nativeStairs++;
    }
  }
  expect(nativeStairs).toBe(4);
  expect(probes).toBeGreaterThan(1100);
  console.log("Screened estate physical contacts", JSON.stringify({ seed:f.seed, page:f.page,
    probes, stairs:nativeStairs, centre:transverse.at, arrival:arrival.at, width:measure(play,"width"), depth:measure(play,"depth") }));
}, 35_000);

it("retains the old signed housing when the director refuses detail", async () => {
  const control = samples[2];
  const result = await openVectorGeneration(layout(control.seed, .69)).page({page:control.page,lod:1});
  expect(result.issues).toEqual([]);
  expect(result.instances.some(i => i.id.startsWith(control.parcel + role))).toBe(false);
  expect(result.instances.find(i => i.id === control.parcel)?.classId).toBe("apartment");
}, 35_000);

it("keeps the same screened infrastructure and child anchors across all three tiers", async () => {
  const control = samples[1];
  const witnesses = [];
  for (const lod of [1,2,0] as const) {
    const {parts} = await get(control, lod);
    witnesses.push(parts.map(i => [i.id, i.at, i.yaw, i.providerId]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
  }
  expect(witnesses[1]).toEqual(witnesses[0]);
  expect(witnesses[2]).toEqual(witnesses[0]);
}, 42_000);

it("does not replace the original cramped seed 194 motor court at a different signed owner", async () => {
  const page = { x: -1, z: -1 };
  const id = address("~auto:0:0:region", "parcel", -1, -2, "s", 1);
  const result = await openVectorGeneration(layout(194)).page({page,lod:1});
  expect(result.issues).toEqual([]);
  expect(result.instances.filter(i=>i.id.startsWith(id + role))).toEqual([]);
  const existing = result.instances.filter(i=>i.id.startsWith(id + ":inward-block:"));
  expect(existing.filter(i => i.classId === "apartment")).toHaveLength(3);
  expect(existing.filter(i => i.id.startsWith(id + ":inward-block:spur"))).toHaveLength(4);
  const drive = existing.find(i => i.id === id + ":inward-block:drive");
  expect(drive?.params?.width).toBe(5.6);
  expect(drive?.params?.parkingOpening).toBeUndefined();
  expect(existing.some(i=>/:pocket:|:parking/.test(i.id))).toBe(false);
}, 35_000);

it("declines a screened layout across an explicitly pinned dwelling", async () => {
  const control = samples[0];
  const map: VectorMap = { ...layout(control.seed), features: [{
    kind:"point", role:"object", id:"resident-pinned-in-court", at:{x:120.47,z:-182.41},
    yaw:.38, need:{classId:"apartment",providerId:"russia.khrushchyovka",params:{sections:1,bays:1,bayWidth:3.25,coreWidth:2.85,depth:9.4,floors:4}},
  }] };
  const r = await openVectorGeneration(map).page({page:control.page,lod:1});
  expect(r.issues).toEqual([]);
  expect(r.instances.some(i=>i.id.startsWith(control.parcel + role))).toBe(false);
  expect(r.instances.find(i=>i.source === "resident-pinned-in-court")).toMatchObject({
    classId:"apartment",providerId:"russia.khrushchyovka",at:{x:120.47,z:-182.41},
  });
}, 35_000);

const receivingBanks = [
  { fixture: samples[0], left: 0, right: 1, keep: false },
  { fixture: samples[0], left: 1, right: 0, keep: true },
  { fixture: samples[0], left: 0, right: 0, keep: false },
  { fixture: samples[3], left: 0, right: 1, keep: false },
  // On this road the retained signed profile still has a walking bank
  // under the symmetric request, unlike the quieter outer street above.
  { fixture: samples[3], left: 0, right: 0, keep: true },
] as const;

it.each(receivingBanks)("admits only a true receiving walk on seed $fixture.seed with demands $left/$right", async case_ => {
  const {fixture, left, right, keep} = case_;
  const base = layout(fixture.seed);
  const original = await get(fixture,1);
  const street = original.named("street"), arrival = original.named("arrival");
  const x = relative(street.at, street.yaw, arrival.at).x;
  const mouth = offset(street.at, street.yaw, x, measure(street,"depth")/2 + .55);
  const map:VectorMap = {...base,context:{...base.context,walkLeftDemand:left,walkRightDemand:right}};
  const world = openVectorGeneration(map), r = await world.page({page:fixture.page,lod:1});
  expect(r.issues).toEqual([]);
  expect(r.instances.some(i=>i.id===fixture.parcel+role+"arrival")).toBe(keep);
  const receiving = owner(mouth);
  const rows = [...r.instances];
  if(receiving.x!==fixture.page.x || receiving.z!==fixture.page.z) {
    const side = await world.page({page:receiving,lod:1});
    expect(side.issues).toEqual([]);
    rows.push(...side.instances);
  }
  const grid = new SurfaceGrid(pageBounds(receiving));
  for(const instance of rows.filter(i=>i.classId==="road" || i.classId==="junction"))
    for(const mesh of instance.meshes) finish(grid.add(instance,mesh));
  const reached = grid.sample(mouth.x,mouth.z,5.23);
  // Measure the actual native receiving surface; the editor's slider
  // setting alone does not assert which side the street retained.
  expect(reached?.kind).toBe(keep ? "walk" : "road");
  expect(reached?.y).toBeCloseTo(keep ? 5.23 : 5.08,4);
},45_000);
