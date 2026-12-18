import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { createResolver, openVectorGeneration, pageBounds, type Bounds, type Instance,
  type Resolve, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { buildUrban, routeProviders } from "@scenurgy/generation-pack/urban";
// eslint-disable-next-line no-restricted-imports -- Use independent stock admission against the exact editor drawing.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- Read the existing signed page owner.
import { owner } from "../../../asset-packs/generation/core/geometry";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

const suffix = ":neighbourhood-errands:";
const flat = (x: number, z: number) => ({ x, z });
const lot = (...key: (string | number)[]) => JSON.stringify(["streets", ...key]);
const fixture = [
  { title: "Seeded market town", page: flat(-1, -1), landmark: flat(-117.86, -41.97), role: "retail",
    name: lot("~auto:0:0:region", "parcel", -2, -2, "e", 0) },
  { title: "District sports yard", page: flat(0, 0), landmark: flat(49.57, 99.25), role: "hospitality",
    name: lot("Training-neighbourhood", "parcel", 0, 0, "n", 0) },
] as const;

/** @param title - Existing public scenario suffix. @returns Editor input,
 * not a fabricated frontage module or direct provider debug map. */
function drawing(title: string): VectorMap {
  const example = russiaWorldExamples.find(x => x.name.endsWith(title));
  if (!example) throw Error("Missing editor scenario " + title);
  return example.map;
}

/** @param actor - Native occurrence frame. @param x - Across frontage.
 * @param z - Toward the public street. @returns Projection of a local metre. */
function toWorld(actor: Instance, x: number, z: number) {
  const c = Math.cos(actor.yaw), s = Math.sin(actor.yaw);
  return flat(actor.at.x + c * x + s * z, actor.at.z - s * x + c * z);
}

/** @param actor - Reference frame. @param at - World point.
 * @returns Offset in a body-aligned frame, also for oblique lots. */
function toLocal(actor: Instance, at: XZ) {
  const dx = at.x - actor.at.x, dz = at.z - actor.at.z;
  const c = Math.cos(actor.yaw), s = Math.sin(actor.yaw);
  return flat(dx * c - dz * s, dx * s + dz * c);
}

type Mesh = Instance["meshes"][number];

/** @param a - Actual placed asset. @param m - Indexed mesh. @param i - Vertex index.
 * @returns World vertex including the provider's anchor and yaw. */
function vertex(a: Instance, m: Mesh, i: number) {
  return { ...toWorld(a, Number(m.positions[3*i]), Number(m.positions[3*i+2])),
    y: a.at.y + Number(m.positions[3*i+1]) };
}

/** @param actors - Actual resolved pavement actors. @param p - Independent horizontal probe.
 * @param materials - Eligible upward surfaces. @returns Indexed support height or absence. */
function support(actors: readonly Instance[], p: XZ, materials: RegExp) {
  let top = -Infinity;
  for (const a of actors) for (const m of a.meshes) {
    if (!materials.test(m.material ?? "")) continue;
    for (let k = 0; k < m.indices.length; k += 3) {
      const o = vertex(a, m, Number(m.indices[k]));
      const u = vertex(a, m, Number(m.indices[k+1])), v = vertex(a, m, Number(m.indices[k+2]));
      const dx = u.x-o.x, dz = u.z-o.z, bx = v.x-o.x, bz = v.z-o.z, det = dx*bz-dz*bx;
      if (det >= -1e-8) continue;
      const i = ((p.x-o.x)*bz-(p.z-o.z)*bx)/det, j = (dx*(p.z-o.z)-dz*(p.x-o.x))/det;
      if (i >= -1e-6 && j >= -1e-6 && i+j <= 1.000001) top = Math.max(top, o.y+i*(u.y-o.y)+j*(v.y-o.y));
    }
  }
  return top;
}

/** @param a - Occupied native body, fixture, or road.
 * @returns A byte-exact receipt excluding external worker timings only. */
function receipt(a:Instance) {
  return createHash("sha256").update(JSON.stringify(a,(_,v:unknown)=>ArrayBuffer.isView(v)?
    [v.constructor.name, v.byteLength,
      createHash("sha256").update(new Uint8Array(v.buffer,v.byteOffset,v.byteLength)).digest("hex")] : v)).digest("hex");
}

it("fits signed grocery collection and cafe terraces, including every contact at every LOD", async () => {
  for (const f of fixture) {
    const job = openVectorGeneration(drawing(f.title));
    const { x, z } = f.landmark;
    const crop = { min: flat(x-35,z-35), max: flat(x+35,z+35) };
    let placement: unknown;
    for (const lod of [2,1,0] as const) {
      const p = await job.page({ page: f.page, lod, crop });
      expect(p.issues).toEqual([]);
      const body = p.instances.find(i => i.id === f.name);
      const group = p.instances.filter(i => i.id.startsWith(f.name + suffix));
      if (!body) throw Error("Existing tenant is absent");
      expect(body.params?.groundUse).toBe(f.role);
      const floor = group.filter(i => i.classId === "public-paving");
      const street = floor.find(i => i.id.endsWith("public-edge"));
      if (!street) throw Error("Missing physical street join for " + f.title);
      expect(floor).toHaveLength(5);
      const streetEnd = toLocal(body, street.at).z + Number(street.params?.depth) / 2;
      const doorPoints = body.meshes.flatMap(m => m.surfaces?.flatMap(s => s.part.includes(".entry.frame")
        ? Array.from(m.indices.slice(s.firstIndex, s.firstIndex+s.indexCount), v => vertex(body,m,v))
        : []) ?? []).filter(a=>Math.abs(a.y-body.at.y)<.0015);
      expect(doorPoints.length).toBeGreaterThan(2);
      for (const p of doorPoints) expect(Math.abs(support(floor,p,/^paving$/)-body.at.y)).toBeLessThan(.003);
      const roads = p.instances.filter(i => i.classId === "road");
      for (const x of [-.9,0,.9]) {
        for (let z=Number(body.params?.depth)/2; z<streetEnd-.028; z+=.17)
          expect(Math.abs(support(floor,toWorld(body,x,z),/^paving$/)-body.at.y)).toBeLessThan(.003);
        expect(Math.abs(support(roads,toWorld(body,x,streetEnd+.04),/^routes:(walk|kerb|verge)$/)-body.at.y))
          .toBeLessThan(.012);
        expect(Math.abs(support(roads,toWorld(body,x,streetEnd+.18),/^routes:walk$/)-body.at.y))
          .toBeLessThan(.012);
      }
      const furniture = group.filter(i => i.classId !== "public-paving");
      const envelopes = furniture.map(a => {
        let left=Infinity, right=-Infinity, near=Infinity, far=-Infinity, contacts=0;
        for (const m of a.meshes) for (const n of new Set(m.indices)) {
          const v=vertex(a,m,n), q=toLocal(body,v);
          left=Math.min(left,q.x); right=Math.max(right,q.x); near=Math.min(near,q.z); far=Math.max(far,q.z);
          if(Math.abs(v.y-a.at.y)<.0015){
            expect(Math.abs(support(floor,v,/^paving$/)-v.y)).toBeLessThan(.003);
            ++contacts;
          }
        }
        expect(contacts).toBeGreaterThan(2);
        // Keep all furniture out of the public through strip and door approach.
        expect(left>=1.55 || right<=-1.55).toBe(true);
        expect(far<=streetEnd-1.44).toBe(true);
        return {left,right,near,far};
      });
      for(const [j,a] of envelopes.entries()) for(const b of envelopes.slice(j+1))
        expect(Math.max(a.left,b.left)>=Math.min(a.right,b.right)-.002 ||
          Math.max(a.near,b.near)>=Math.min(a.far,b.far)-.002).toBe(true);
      const use = (kind:string)=>furniture.filter(i=>i.classId===kind).length;
      expect(use("planter")).toBe(2);
      if(f.role==="hospitality"){
        expect(use("park-table")).toBe(2);
        expect(use("litter-bin")).toBe(2);
      }else{
        expect(use("cycle-rack")).toBe(2);
        expect(use("bench")).toBe(2);
      }
      const positions=group.map(i=>[i.id,i.at,i.yaw]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])));
      if (placement) expect(positions).toEqual(placement);
      else placement=positions;
    }
  }
}, 55_000);

it("preserves the original business, paving and roads on partial supplier refusal",async()=>{
  const f=fixture[0], {prepared,issues}=prepareMap(drawing(f.title));
  if(!prepared||issues.length) throw Error("Invalid signed test drawing");
  const source=(bounds:Bounds)=>{
    const map=prepared.featuresFor(bounds), surface=surfaceFor(map);
    return {map,bounds,surface,reservations:caveReservations(map,surface),
      ...(prepared.protectedLand&&{protectedLand:prepared.protectedLand}),
      ...(prepared.landUseOverlap&&{landUseOverlap:prepared.landUseOverlap}),
      ...(prepared.landUseCovers&&{landUseCovers:prepared.landUseCovers}),
      ...(prepared.quietDensityCovers&&{quietDensityCovers:prepared.quietDensityCovers})};
  };
  const page=f.page, p=source(pageBounds(page));
  const resolve=createResolver(routeProviders,{domain:"exterior"});
  const run=(r:Resolve)=>buildUrban({...p,page,lod:1 as const,softDistricts:true,industrialCornerBanks:true,
    contextAt:prepared.contextAt, resolve:r,
    surveyAt:(pt:XZ)=>source(pageBounds(owner(pt))),transitAt:source},p.surface);
  const a=await run(resolve);
  expect(a.issues).toEqual([]);
  expect(a.instances.some(i=>i.id===f.name+suffix+"rack-0")).toBe(true);
  let denied=0;
  const b=await run(async r=>{
    if(r.id===f.name+suffix+"rack-1"&&r.lod===2){
      ++denied;return {issue:{code:"unsupported",source:r.id,message:"This particular Far cycle rack is unavailable."}};
    }
    return resolve(r);
  });
  expect(b.issues).toEqual([]);
  expect(denied).toBe(1);
  expect(b.instances.some(i=>i.id.startsWith(f.name+suffix))).toBe(false);
  expect(b.instances.some(i=>i.id===f.name+":paving")).toBe(true);
  const merchants=(items:readonly Instance[])=>items.filter(i=>i.id===f.name||
    ["road","junction","house","apartment"].includes(i.classId)).sort((a,b)=>a.id.localeCompare(b.id)).map(receipt);
  expect(merchants(b.instances)).toEqual(merchants(a.instances));
}, 43_000);

it("leaves an explicit detail zero in control without changing the authored drawing",async()=>{
  const f=fixture[1], base=drawing(f.title), map:VectorMap={...base,context:{...base.context,urbanDetail:0}};
  const x=f.landmark.x,z=f.landmark.z;
  const p=await openVectorGeneration(map).page({page:f.page,lod:2,
    crop:{min:flat(x-35,z-35),max:flat(x+35,z+35)}});
  expect(p.issues).toEqual([]);
  expect(p.instances.some(i=>i.classId==="road")).toBe(true);
  expect(p.instances.some(i=>i.id.includes(suffix))).toBe(false);
}, 16_000);
