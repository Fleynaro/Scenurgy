import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { it } from "vitest";
import { openVectorGeneration, type Instance, type Lod, type PageResult } from "@scenurgy/generation-pack";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { inlandGround } from "../../../asset-packs/generation/core/inland-ground";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const source=urbanExamples.find(e=>e.name==="Hillside homes")?.map;
assert(source&&source.seed===909);
const hillside=source;
const target={x:-2,z:1};
const adjoining={x:-2,z:0};
const sector={x:-2,z:0};
const apron={x:2,z:1};
const xy=(x:number,z:number)=>x+","+z;
function ground(result:PageResult){
  assert.deepEqual(result.issues,[]);
  const heights=new Map<string,number>();
  for(const i of result.instances)for(const m of i.meshes){
    if(m.part!=="terrain")continue;
    for(let k=0;k<m.positions.length;k+=3){
      const key=xy(i.at.x+m.positions[k]!,i.at.z+m.positions[k+2]!),y=i.at.y+m.positions[k+1]!;
      if(heights.has(key))assert.equal(heights.get(key),y,"Signed zipper repeated uneven height");
      heights.set(key,y);
    }
  }
  assert(heights.size>0);
  return heights;
}
const ambient=(i:Instance)=>i.providerId==="generation:edge-flora"||i.id.startsWith('["plant",');
function built(result:PageResult){
  const out=createHash("sha256");
  let count=0;
  for(const i of result.instances){
    if(i.classId==="terrain"||ambient(i))continue;
    out.update(JSON.stringify([i.id,i.at,i.yaw,i.source,i.providerId,i.contact,i.context,i.params]));
    for(const m of i.meshes) {
      out.update(JSON.stringify([m.part,m.material,m.surfaces,m.stock,m.color]));
      for(const x of [m.positions,m.indices,m.normals,m.colors,m.flow,m.courseWidth,m.entryCourses,m.courseProfile,m.surfaceMap?.rgba])if(x)
        out.update(new Uint8Array(x.buffer,x.byteOffset,x.byteLength));
    }
    count++;
  }
  return {count,sha:out.digest("hex")};
}

const cameraCrop={min:{x:-249,z:193},max:{x:-176,z:251}};
it("retains a physical raised shoulder in the normal page entry point without changing native city layout",async()=>{
 const before=openVectorGeneration(hillside,{inlandShoulder:false});
 const after=openVectorGeneration(hillside);
 const expected=new Map<number,Map<string,number>>();
 let mid:PageResult|undefined;
 for(const lod of [1,0,2] as const satisfies readonly Lod[]){
  const b=await before.page({page:target,lod}),a=await after.page({page:target,lod});
  const old=ground(b),next=ground(a),solid=built(b);
  assert(solid.count>=7,"Hard-data witness empty");
  assert.deepEqual(built(a),solid,"Building/street/yard/route stock changed");
  assert.deepEqual(a.dependencies,b.dependencies,"Hard neighbor list changed");
  assert.equal(old.size,next.size);
  let raised=0,peak=0;
  for(const [key,y] of next){
    const h=old.get(key);
    assert.notEqual(h,undefined);
    const delta=y-h!;
    assert(delta>=-.0005&&delta<3.8);
    if(delta>.1){raised++;peak=Math.max(peak,delta);}
  }
  assert(raised>=30&&peak>.5,"Authored free belt had no usable lift");
  if(lod===1){
    mid=a;
    const grids=[b,a].map(r=>{
      const g=new SurfaceGrid(r.bounds);
      for(const item of r.instances)if(item.classId==="terrain" || item.classId==="road"||item.classId==="junction")
        for(const m of item.meshes)for(const _ of g.add(item,m)){void _;}
      return g;
    });
    const [g0,g1]=grids;
    assert(g0&&g1);
    let stationary=0;
    for(let x=-249;x<-175;x+=2)for(let z=193;z<251;z+=2){
      const u=g0.sample(x,z),v=g1.sample(x,z);
      if(u?.kind==="terrain"&&v?.kind==="terrain"&&v.y-u.y>.08)stationary++;
    }
    assert(stationary>=60,"Visible ground and real stationary contact disagree");
  }
  expected.set(lod,next);
 }
 assert(mid);
 const authored=openVectorGeneration(hillside);
 const distant=await authored.page({page:sector,lod:2,horizon:true});
 const recorded=expected.get(1)!;
 const skyline=ground(distant),tierFar=expected.get(2)!,tierNear=expected.get(0)!;
 let match=0;
 for(const [key,y] of recorded){
   assert.equal(skyline.get(key),y,"Horizon did not sample the same global soil knot");
   assert.equal(tierFar.get(key),y);assert.equal(tierNear.get(key),y);
   match++;
 }
 assert(match>=1089);
 const cropped=await authored.page({page:target,lod:1,crop:cameraCrop});
 assert.deepEqual(ground(cropped),recorded,"Crop requested a different terrain field");
 const neighbor=ground(await authored.page({page:adjoining,lod:1}));
 let zip=0;
 for(let x=-256;x<=-128;x+=4){
   assert.equal(neighbor.get(xy(x,128)),recorded.get(xy(x,128)));
   zip++;
 }
 assert.equal(zip,33);
 const extension=ground(await authored.page({page:apron,lod:2,apron:3}));
 let apronMatch=0;
 for(const [key,y] of recorded)if(extension.has(key)){
   assert.equal(extension.get(key),y,"Apron used a different signed shared sample");
   apronMatch++;
 }
 assert(apronMatch>0,"No actual Apron geometry overlapped the signed fixture");
},30000);

it("does not ask for a first second terrain survey on ordinary, opt-out, or coastal drawings",()=>{
 const maps=[
   russiaWorldExamples.find(e=>e.map.seed===23041&&e.map.context?.winter)?.map,
   russiaWorldExamples.find(e=>e.map.seed===176)?.map,
   urbanExamples.find(e=>e.name==="Island causeway")?.map,
   {...hillside,context:{...hillside.context,urbanRelief:0}},
 ];
 let reads=0;
 for(const map of maps){
   assert(map);
   const {prepared}=prepareMap(map);assert(prepared);
   assert.equal(inlandGround(prepared,()=>{reads++;throw Error("Unexpected alternate site work");}),undefined);
 }
 assert.equal(reads,0);
});

it("keeps an explicit overlaid zero around the known positive source knot",async()=>{
 const map={...hillside,features:[...hillside.features,{
   kind:"area" as const,role:"context" as const,id:"Author-flat-patch",priority:9,
   points:[{x:-214,z:212},{x:-175,z:212},{x:-175,z:246},{x:-214,z:246}],
   context:{urbanRelief:0},
 }]};
 const [old,lifted]=await Promise.all([
   openVectorGeneration(map,{inlandShoulder:false}).page({page:target,lod:2}),
   openVectorGeneration(map).page({page:target,lod:2}),
 ]);
 const a=ground(old),b=ground(lifted);
 for(let x=-208;x<=-180;x+=4)for(let z=216;z<=240;z+=4)
   assert.equal(a.get(xy(x,z)),b.get(xy(x,z)),"Explicitly flat author field changed");
},14000);
