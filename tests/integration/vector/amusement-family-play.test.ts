import { strict as check } from "node:assert";
import { it } from "vitest";
import { LIMITS, createResolver, openVectorGeneration, type Instance, type Lod, type Values, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { amusementCourtExamples } from "../../../apps/client/generation/amusement-court-examples";
// eslint-disable-next-line no-restricted-imports -- refuse one real producer at the aggregate boundary.
import { resolveSite } from "../../../asset-packs/generation/urban/amusement/court";
// eslint-disable-next-line no-restricted-imports -- retain the normal pavement and street stock.
import { routeProviders } from "../../../asset-packs/generation/urban/provider";

const page = { x: 0, z: 0 };
const variants = [
  { index: 0, active: "play-slide", layout: "garden", width: 7.45, depth: 9.2, options: { landscape:true,picnic:true } },
  { index: 1, active: "climbing-frame", layout: "pier", width: 8.15, depth: 7.95, options: { carousel:true } },
] as const;

/** @param i - The source object's native yaw and origin.
 * @param p - Any world-space point. @returns Its metre coordinates in i. */
function local(i: Instance, p: XZ): XZ {
  const x = p.x - i.at.x, z = p.z - i.at.z;
  return { x: Math.cos(i.yaw)*x-Math.sin(i.yaw)*z, z: Math.sin(i.yaw)*x+Math.cos(i.yaw)*z };
}

/** @param map - The existing editor example. @param params - Ordinary pin
 * overrides. @param dx - Optional world shift to cross a signed page seam.
 * @returns A real editor drawing, never a private placement adapter. */
function fair(map: VectorMap, params: Values, dx = 0): VectorMap {
  return { ...map, features: map.features.map(f => f.kind === "point"
    ? { ...f, at: { ...f.at, x: f.at.x + dx }, ...(f.need && { need: { ...f.need, params: { ...f.need.params, ...params } } }) }
    : { ...f, points: f.points.map(p => ({ ...p, x: p.x + dx })) }) };
}

const family = (v: Instance) => v.source === "fair" && v.id.startsWith("court:family-");
const legacy = (v: Instance) => (v.source === "fair" || v.source === "avenue") && !family(v);

for (const variant of variants) it("connects a native family play programme to the existing " + variant.layout + " walk", async () => {
  const example = amusementCourtExamples[variant.index]?.map;
  check.ok(example);
  const session = openVectorGeneration(fair(example,{ ...variant.options,familyPlay:true }));
  const original = openVectorGeneration(fair(example,variant.options));
  const anchors: unknown[] = [];
  for (const lod of [2,1,0] as const) {
    const result = await session.page({page,lod});
    const old = await original.page({page,lod});
    check.deepEqual(result.issues,[]);check.deepEqual(old.issues,[]);
    check.deepEqual(result.instances.filter(legacy),old.instances.filter(legacy));
    const added = result.instances.filter(family);
    check.equal(added.length,5);
    const key = (name:string) => added.find(v=>v.id.startsWith("court:family-"+name+":"));
    const pad = key("pad"), link = key("link"), active = key("active"), seat = key("seat"), sand = key("sand");
    const main = result.instances.find(v=>v.id.startsWith("court:walk:"));
    check.ok(main && pad && link && active && seat && sand);
    check.equal(active.classId,variant.active);
    check.ok(Math.abs(Number(link.params?.depth)-2.2)<.0001);
    check.ok(Math.abs(Number(pad.params?.width)-variant.width)<.001);
    check.ok(Math.abs(Number(pad.params?.depth)-variant.depth)<.001);
    check.ok(pad.meshes.some(m=>m.stock==="rubber" && m.indices.length>0));
    check.equal(sand.classId,"sandpit");check.equal(seat.classId,"bench");
    const stamp={page,lod,epoch:1,revision:1};
    check.ok(packetBytes(readPacket({result,stamp,elapsedMs:0},stamp))<LIMITS.pageBytes);
    const grid=new SurfaceGrid(result.bounds);
    for (const p of [main,link,pad]) for (const m of p.meshes) Array.from(grid.add(p,m));
    const { x:cx, z }=local(main,link.at), pc=local(main,pad.at);
    const hand=Math.sign(cx), mouth=hand*Number(main.params?.width)/2;
    const dock=pc.x-hand*Number(pad.params?.width)/2;
    const finish=pc.x+hand*(Number(pad.params?.width)/2-.28);
    const begin=mouth-hand*.55;
    const point=(x:number,zz:number)=>({x:main.at.x+Math.cos(main.yaw)*x+Math.sin(main.yaw)*zz,
      z:main.at.z-Math.sin(main.yaw)*x+Math.cos(main.yaw)*zz});
    const y=main.at.y+.05;
    const sample=(x:number,zz:number)=>{
      const p=point(x,zz), hit=grid.sample(p.x,p.z,y);
      check.ok(hit?.kind==="walk"&&Math.abs(hit.y-y)<.018,JSON.stringify({seed:example.seed,lod,x,zz,hit}));
    };
    for (const offset of [-.9,-.45,0,.45,.9]) {
      for(let n=0;n<=120;n++) sample(begin+(finish-begin)*n/120,z+offset);
      for(const seam of [mouth,dock]) for(const dx of [-.028,-.004,0,.004,.028]) sample(seam+dx,z+offset);
    }
    // Check actual indexed feet and equipment bounds instead of assuming
    // the provider's anchor or controller implies a walkable distance.
    for (const item of [active,sand,seat]) {
      let feet=0;
      for (const m of item.meshes) for (const v of m.indices) {
        const n=3*v, x=Number(m.positions[n]), dz=Number(m.positions[n+2]);
        const p={ x:item.at.x+Math.cos(item.yaw)*x+Math.sin(item.yaw)*dz,
          z:item.at.z-Math.sin(item.yaw)*x+Math.cos(item.yaw)*dz };
        check.ok(Math.abs(local(main,p).z-z) >= 1.1-.001);
        if(Math.abs(item.at.y+Number(m.positions[n+1])-y)<.003) {
          check.ok(Math.abs((grid.sample(p.x,p.z,y)?.y ?? 0)-y)<.018);feet++;
        }
      }
      check.ok(feet>0);
    }
    anchors.push(added.map(v=>[v.id,v.at,v.yaw,Object.entries(v.params ?? {}).filter(([k])=>k!=="lod")]));
  }
  check.deepEqual(anchors[0],anchors[1]);check.deepEqual(anchors[0],anchors[2]);
},35_000);

it("keeps one complete compound across a page seam and refuses a drawn working-land overlap",async()=>{
  const example=amusementCourtExamples[1]?.map;
  check.ok(example);
  const map=fair(example,{familyPlay:true,landscape:true,picnic:true},60);
  const session=openVectorGeneration(map), neighbour={x:1,z:0};
  const b=await session.page({page:neighbour,lod:2}), a=await session.page({page,lod:2});
  check.deepEqual(b.issues,[]);check.deepEqual(a.issues,[]);
  check.ok(b.dependencies.some(p=>p.x===page.x&&p.z===page.z));
  check.ok(!b.instances.some(family));
  const pad=a.instances.find(v=>v.id.startsWith("court:family-pad:"));
  check.ok(pad&&pad.at.x>128);
  const x=pad.at.x,z=pad.at.z;
  const blocked:VectorMap={...map,features:[...map.features,{
    id:"Reserved-family-edge",kind:"area",role:"context",priority:4,context:{landUse:"service"},
    points:[{x:x-.45,z:z-.45},{x:x+.45,z:z-.45},{x:x+.45,z:z+.45},{x:x-.45,z:z+.45}],
  }]};
  const failed=await openVectorGeneration(blocked).page({page,lod:2});
  check.ok(failed.issues.some(e=>e.source==="fair"&&e.message.includes("service or industrial")));
  check.ok(!failed.instances.some(v=>v.source==="fair"));
  const old=await openVectorGeneration(fair(blocked,{familyPlay:false})).page({page,lod:2});
  check.deepEqual(old.issues,[]);check.ok(old.instances.some(v=>v.classId==="observation-wheel"));
},25_000);

it("refuses an unavailable required play fitting or a malformed switch without partial children",async()=>{
  const native=createResolver(routeProviders);
  const request={classId:"amusement-court", id:"native-family-refusal",seed:261,lod:1 as Lod,
    context:{region:"russia" as const,era:"modern" as const},params:{familyPlay:true}};
  let probes=0;
  const missing=await resolveSite(request, async r=>{
    if(r.classId!=="sandpit")return native(r);
    probes++;
    return {issue:{code:"unsupported",source:r.id,message:"Test removes the exact sandpit supplier."}};
  });
  check.equal(probes,1);check.equal(missing.issue?.code,"conflict");check.ok(!("children" in missing));
  const malformed=await resolveSite({...request,params:{familyPlay:0}},native);
  check.equal(malformed.issue?.code,"unsupported");check.ok(!("children" in malformed));
});
