import { strict as assert } from "node:assert";
import { it } from "vitest";
import {
  openVectorGeneration, type Instance, type ProjectedMesh, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { offset } from "../../../asset-packs/generation/urban/metric";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

function example(name: string): VectorMap {
  const map=russiaWorldExamples.find(x=>x.name.endsWith("· "+name))?.map;
  assert.ok(map);
  return map;
}
function soilAt(p: XZ, m: ProjectedMesh): readonly [number,number,number] | undefined {
  const {positions:f,indices:k,colors}=m;
  if(!colors)return;
  for(let v=0;v<k.length;v+=3){
    const a=Number(k[v]), b=Number(k[v+1]), c=Number(k[v+2]);
    const x=Number(f[3*a]),z=Number(f[3*a+2]),dx=p.x-x,dz=p.z-z;
    const bx=Number(f[3*b])-x,bz=Number(f[3*b+2])-z,cx=Number(f[3*c])-x,cz=Number(f[3*c+2])-z;
    const d=bx*cz-cx*bz;
    if(Math.abs(d)<1e-10)continue;
    const u=(dx*cz-cx*dz)/d,w=(bx*dz-dx*bz)/d;
    if(u< -1e-5||w< -1e-5||u+w>1+1e-5)continue;
    const part=(n:number)=>Number(colors[4*a+n])*(1-u-w)+Number(colors[4*b+n])*u+Number(colors[4*c+n])*w;
    return [part(0),part(1),part(2)];
  }
  return undefined;
}
function shadeDelta(a:readonly number[],b:readonly number[]) {
  return Math.hypot(...a.map((x,i)=>x-Number(b[i])));
}
const ground=(i:Instance)=>i.classId==="terrain"&&i.providerId==="generation:relief";
const verge=(i:Instance)=>i.params?.layout==="promenade"&&i.params?.rise===.23;
function lawn(i:Instance) {
  const mesh=i.meshes.find(x=>x.part==="avenue-lawn");
  assert.ok(mesh);
  return mesh;
}
function proof(items: readonly Instance[], snow = false) {
  const terrain=items.find(ground), earth=terrain?.meshes.find(m=>m.part==="terrain");
  assert.ok(terrain&&earth?.surfaceMap&&earth.colors);
  const sites=items.filter(verge);
  let tested=0,tended=0;
  for(const site of sites) {
    assert.ok(site.meshes.some(m=>m.part==="avenue-walk"&&m.material==="paving"&&m.stock==="paving"));
    const m=lawn(site);
    assert.equal(m.material,"garden-soil");
    assert.equal(m.groundProfile,"sod");
    assert.equal(m.surfaceMap?.rgba,earth.surfaceMap.rgba,"reuse the real page atlas, not a lawn-sized decal");
    assert.ok(m.colors&&m.normals);
    const bounds=new Map<number,number>();
    for(let k=0;k<m.positions.length;k+=3){
      const x=Number(m.positions[k]),z=Number(m.positions[k+2]);
      bounds.set(x,Math.min(bounds.get(x)??Infinity,z));
    }
    const y=Array.from(m.positions).filter((_,i)=>i%3===1);
    assert.ok(Math.abs(Math.max(...y)-.23)<1e-6&&Math.min(...y)===0);
    for(let k=0;k<m.positions.length;k+=3) {
      const x=Number(m.positions[k]), z=Number(m.positions[k+2]);
      const p=offset(site.at,site.yaw,x,z);
      const expected=soilAt({x:p.x-terrain.at.x,z:p.z-terrain.at.z},earth);
      if(!expected)continue;
      const rgb=Array.from(m.colors.subarray((k/3)*4,(k/3)*4+3));
      const difference=shadeDelta(expected,rgb);
      if(snow||z-Number(bounds.get(x))<=1.02){
        tested++;
        assert.ok(difference<.00001,"soil and physical bank disagree at the free edge");
      } else if(difference>.017) tended++;
    }
  }
  assert.ok(tested>8);
  if(!snow)assert.ok(tended>2,"sunny tended turf shouldn't all become gray ground");
  return sites;
}

const market=example("Staggered market junctions");
const campus=example("Industrial tram campus");
it("keeps the 'Industrial tram campus' native street cut and blends the ground-backed lawn", async () => {
  let keepsTurn = false;
  for (const page of [{x:0,z:0},{x:0,z:1}]) {
    const p=await openVectorGeneration(campus).page({page,lod:2});
    assert.deepEqual(p.issues,[]);
    const lawns=proof(p.instances);
    assert.ok(lawns.some(i=>i.id.includes("Plant-road")));
    keepsTurn ||= p.instances.some(i=>i.meshes.some(m=>m.surfaces?.some(s=>s.part.includes(".turn-head."))));
  }
  assert.ok(keepsTurn);
},30_000);

it("reuses the soil profile on several continuous market banks in Near, Mid and Far", async () => {
  const page={x:-1,z:-1}, world=openVectorGeneration(market);
  const crop={min:{x:-115,z:-102},max:{x:-39,z:-28}};
  for(const lod of [0,1,2] as const){
    const p=await world.page({page,lod,...(lod===2?{}:{crop})});
    assert.deepEqual(p.issues,[]);
    const sites=proof(p.instances);
    assert.ok(sites.length>2);
    let joins=0;
    for(const a of sites)for(const b of sites)if(a.id!==b.id&&!a.params?.end&&!b.params?.start) {
      const same=(x:Instance)=>x.id.replace(/,\d+\]:width$/,"");
      if(same(a)!==same(b)||Math.abs(Number(a.params?.phase)+1.84-Number(b.params?.phase))>1e-6)continue;
      const ma=lawn(a), mb=lawn(b), wa=Number(a.params?.width)/2, wb=-Number(b.params?.width)/2;
      assert.ok(ma.colors&&mb.colors&&ma.surfaceMap&&mb.surfaceMap);
      for(let i=0;i<ma.positions.length;i+=3)if(Math.abs(Number(ma.positions[i])-wa)<1e-5)
        for(let j=0;j<mb.positions.length;j+=3)if(Math.abs(Number(mb.positions[j])-wb)<1e-5 &&
           Math.abs(Number(ma.positions[i+2])-Number(mb.positions[j+2]))<1e-5){
          const first=Array.from(ma.colors.subarray(i/3*4,i/3*4+3));
          const second=Array.from(mb.colors.subarray(j/3*4,j/3*4+3));
          assert.ok(shadeDelta(first,second)<.00002,"internal joint has changed turf");
          joins++;
        }
    }
    assert.ok(joins>=3,"no adjacent live profiles were actually sampled");
  }
},40_000);

it("does not paint a summer lawn in fully snow-covered soil", async () => {
  const snow:VectorMap={...market,context:{...market.context,snow:1,winter:1}};
  const p=await openVectorGeneration(snow).page({page:{x:-1,z:-1},lod:2});
  assert.deepEqual(p.issues,[]);
  assert.ok(proof(p.instances,true).length>2);
},30_000);
