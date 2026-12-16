import assert from "node:assert/strict";
import { it } from "vitest";
import { openVectorGeneration, owner, pageBounds, type Instance, type Lod, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { offset, relative, heading, distance } from "../../../asset-packs/generation/urban/metric";
import { riverCases } from "./river-scenarios";

const example = russiaWorldExamples.find(e => e.name.endsWith("Tram service yard"));
assert(example);
const map = example.map;
const line = map.features.find(f=>f.id==="Quayside-line");
assert(line?.kind==="line");
const terminal=line.points.at(-1)!;
const yaw=heading(line.points.at(-2)!,terminal);
const ownerBefore=owner(terminal), ownerAfter=owner(offset(terminal,yaw,0,31));
assert.notDeepEqual(ownerBefore,ownerAfter);
const without:VectorMap={...map,features:map.features.map(f=>f.id==="East-service-yard"
  ? {...f,context:{...f.context,landUse:"mixed"}} : f)};
const publicMesh=(m:Instance["meshes"][number])=>["routes:road","routes:verge","routes:walk","routes:kerb"].includes(m.material);
const close=(a:number,b:number,tolerance=.002)=>assert(Math.abs(a-b)<tolerance,JSON.stringify({a,b,tolerance}));

/** Actual vertex section at a socket, including the top flange and gauge. */
function headsAt(i:Instance,point:XZ,zYaw:number,shed=false){
 const out:{x:number;y:number}[]=[];
 for(const m of i.meshes)for(const p of m.surfaces??[]){
  if(shed?!/^road\.(left|right)\.rail\.[+-]?1$/.test(p.part):!p.part.endsWith(".head"))continue;
  const v=[];
  for(let n=p.firstIndex;n<p.firstIndex+p.indexCount;n++){
   const k=3*Number(m.indices[n]);
   const world=offset(i.at,i.yaw,Number(m.positions[k]),Number(m.positions[k+2]));
   const pos=relative(point,zYaw,world);
   if(Math.abs(pos.z)<.002)v.push({x:pos.x,y:i.at.y+Number(m.positions[k+1])});
  }
  if(v.length>=2)out.push({x:(Math.min(...v.map(x=>x.x))+Math.max(...v.map(x=>x.x)))/2,
    y:Math.max(...v.map(x=>x.y))});
 }
 return out.sort((a,b)=>a.x-b.x);
}
function gauge(i:Instance,point:XZ,shed=false){
 const h=headsAt(i,point,yaw,shed);
 assert.equal(h.length,4,JSON.stringify({id:i.id,h,point,shed}));
 for(const [j,rail] of [-2.2575,-.8225,.8225,2.2575].entries()){
   close(h[j]!.x,rail);
   close(h[j]!.y,5.113);
 }
}
const yard=(items:readonly Instance[])=>items.find(i=>i.id.includes("authored-depot")&&i.classId==="tram-depot");
const lead=(items:readonly Instance[])=>items.find(i=>i.id.includes("authored-depot-lead")&&i.classId==="road");
const noPlot=(items:readonly Instance[])=>!yard(items)&&!lead(items);

it("joins all four heads to a rail-only zoned shed across signed owners at three LODs",async()=>{
 const world=openVectorGeneration(map);
 let identity:readonly string[]|undefined;
 for(const lod of [0,1,2] as const satisfies readonly Lod[]){
   // Alternate receipt order across the boundary; no viewer/page builds its neighbour recursively.
   const pair=lod===1
     ? await Promise.all([world.page({page:ownerAfter,lod}),world.page({page:ownerBefore,lod})]).then(([a,b])=>[b,a] as const)
     : await Promise.all([world.page({page:ownerBefore,lod}),world.page({page:ownerAfter,lod})]);
   const [first,last]=pair;
   assert.deepEqual(first.issues,[]); assert.deepEqual(last.issues,[]);
   assert(first.dependencies.some(o=>o.x===ownerAfter.x&&o.z===ownerAfter.z));
   const shed=yard(last.instances),branch=lead(last.instances);
   const publicEnd=first.instances.find(i=>i.source===line.id&&i.classId==="road"&&distance(i.at,terminal)<6);
   assert(shed&&branch&&publicEnd,JSON.stringify({lod,shed:shed?.id,branch:branch?.id,
     before:first.instances.filter(i=>i.source===line.id).map(i=>[i.id,i.at]),
     after:last.instances.filter(i=>i.source===line.id).map(i=>[i.id,i.at])}));
   assert(noPlot(first.instances) && !last.instances.some(i=>i.classId==="apartment"&&distance(i.at,shed.at)<62));
   assert.equal(shed.providerId,"streetscape.tram-depot");
   assert.equal(branch.params?.tramOnly,true);
   assert.equal(branch.params?.tramStops,0);
   assert.equal(branch.params?.tramTurnbacks,1);
   assert(branch.meshes.every(m=>m.material!=="routes:road"));
   const door=offset(terminal,yaw,0,31);
   gauge(publicEnd,terminal); gauge(branch,terminal); gauge(branch,door); gauge(shed,door,true);
   if(identity)assert.deepEqual([shed.id,branch.id],identity);
   else identity=[shed.id,branch.id];
 }
},30000);

it("leaves original vehicle lanes, shoulder support, workshop road and authored bridge byte-identical",async()=>{
 const [a,b]=[openVectorGeneration(without),openVectorGeneration(map)];
 const pages=[ownerBefore,{x:7,z:-2},{x:-1,z:-2}];
 let bridge=0, checked=0;
 for(const page of pages){
   const left=await a.page({page,lod:1}),right=await b.page({page,lod:1});
   assert.deepEqual(left.issues,[]); assert.deepEqual(right.issues,[]); assert(noPlot(left.instances));
   const originals: readonly Instance[] = left.instances;
   for(let n=0;n<originals.length;n++){
     const original: Instance | undefined = originals[n];
     if(!original || ![line.id,"Workshop-access"].includes(original.source??"") ||
        !["road","bridge","junction"].includes(original.classId))continue;
     const revised: Instance | undefined = right.instances.find(x=>x.id===original.id);
     assert(revised&&revised.yaw===original.yaw);
     assert.deepEqual(revised.at,original.at);
     assert.deepEqual(revised.meshes.filter(publicMesh),original.meshes.filter(publicMesh));
     if(original.classId==="bridge"){
       assert.deepEqual(revised.meshes,original.meshes);
       bridge++;
     }
     checked++;
   }
   if(page.x!==ownerBefore.x||page.z!==ownerBefore.z)continue;
   const grids=[left,right].map(r=>{
     const grid=new SurfaceGrid(pageBounds(page));
     for(const i of r.instances)if(i.classId==="road"||i.classId==="junction"||i.classId==="terrain"){
       for(const m of i.meshes)for(const _ of grid.add(i,m)){}
     }
     return grid;
   });
   // Twelve metres minus two 2 m walks yields an exact 8 m driving width.
   // Sample both shoulders, wheel corridors and both traversal directions.
   const across=[-3.9,-3.2,-2.28,-1.26,-.6,.6,1.26,2.28,3.2,3.9];
   let wheelSamples=0;
   for(const x of across)for(const dir of [-1,1]){
     let prev=5.08;
     for(let j=0;j<120;j++){
       const d=1+(dir>0?j:119-j)*.13, q=offset(terminal,yaw,x,-d);
       const old=grids[0]!.sample(q.x,q.z,prev),current=grids[1]!.sample(q.x,q.z,prev);
       assert(old?.kind==="road"&&current?.kind==="road",JSON.stringify({x,d,old,current}));
       assert.deepEqual(current,old);
       prev=current.y;
       wheelSamples++;
     }
   }
   assert.equal(wheelSamples,2400);
 }
 assert(bridge>0&&checked>=3,JSON.stringify({bridge,checked}));
},30000);

it("omits the yard for a residential notch, a real through street, or the original unzoned city",async()=>{
 const mask={kind:"area",role:"context",id:"Keep-small-residential-edge",priority:30,
   context:{landUse:"residential"},points:[{x:902,z:-105},{x:903,z:-105},{x:903,z:-102},{x:902,z:-102}]} as const;
 const samples:VectorMap[]=[
   {...map,features:[...map.features,mask]},
   {...map,features:map.features.filter(f=>f.id!=="Service-ground")
     .map(f=>f.id==="East-service-yard"&&f.kind==="area"?{...f,role:"district"}:f)},
   {...riverCases(1449).river,context:{density:.84,region:"russia",era:"modern",urbanRelief:0}},
 ];
 for(const [index,vision] of samples.entries()){
  const page=index===2?{x:3,z:-3}:ownerAfter;
  const actual=await openVectorGeneration(vision).page({page,lod:1});
  assert.deepEqual(actual.issues,[]);
  assert(actual.instances.every(i=>i.classId!=="tram-depot"&&!i.id.includes("authored-depot-lead")));
  if(index===1){
    assert(actual.instances.some(i=>i.source===line.id&&i.classId==="road"&&
      distance(i.at,terminal)>1&&distance(i.at,terminal)<68&&i.at.x>terminal.x));
  }
 }
},18000);
