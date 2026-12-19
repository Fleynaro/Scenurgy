import {whiteAttic} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-observed-frontages/white-attic-1580120834";
import {timberAttic} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-observed-frontages/timber-attic-3115225997";
import {northWestKamskayaInfillFrontages} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-observed-frontages/north-west-infill-frontages";
import {southWestKamskayaFrontages} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-observed-frontages/south-west-frontages";
import {olderWestKamskayaFrontages} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-observed-frontages/older-west-frontages";
import {middleWestKamskayaFrontages} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-observed-frontages/middle-west-frontages";
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,drawNorthwestHousingOverview,northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawWestKamskayaObservedFrontage,westKamskayaObservedFrontages as fronts,type WestKamskayaFrontageProfile} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-observed-frontages";

const area=(a:number,b:number,c:number,d:number,e:number,f:number)=>Math.abs((c-a)*(f-b)-(d-b)*(e-a))/2;
const allFronts:readonly WestKamskayaFrontageProfile[]=[...fronts,...middleWestKamskayaFrontages,...olderWestKamskayaFrontages,...southWestKamskayaFrontages,...northWestKamskayaInfillFrontages,whiteAttic,timberAttic];
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);

describe("panorama-confirmed frontages on west Kamskaya",()=>{
 it("binds the catalogue to separate original owners, not neighbouring occluded structures",()=>{
  expect(fronts.map(p=>[p.id,p.row])).toEqual([["1580153544",767],["2101832911",777],["4123503962",778],["1580153674",784]]);
  for(const p of allFronts){
   const h=northwestHousing[p.id]!;
   expect(h.source).toContainEqual(["15/21490/9901",p.row,p.id===whiteAttic.id?"1580153934":p.id,p.peak]);
   expect(new Set(p.stations).size).toBeGreaterThanOrEqual(2);
   expect(northwestHousingCards.filter(v=>v.id.endsWith(p.id))).toHaveLength(1);
  }
  expect(northwestHousing["1580153544"]?.source).toHaveLength(2);
  expect(olderWestKamskayaFrontages.map(p=>[p.id,p.row])).toEqual([["1580153834",895],["2048328230",897],["3115223377",887],["3115223087",878]]);
  expect(middleWestKamskayaFrontages.map(p=>[p.id,p.row])).toEqual([["1580153704",875],["1580153724",864],["1580153754",884],["1580153764",891]]);
  expect(southWestKamskayaFrontages.map(p=>[p.id,p.row])).toEqual([["2048327700",1201],["1580153924",1202],["1580153874",1209]]);
  expect(northWestKamskayaInfillFrontages.map(p=>[p.id,p.row])).toEqual([["1580153634",783],["1580153714",872],["3115222937",889],["3115219367",890]]);
  for(const [p,n] of [[whiteAttic,2],[timberAttic,1]] as const){
   const d=new Survey("near");expect(drawWestKamskayaObservedFrontage(d,p.id,northwestHousing[p.id]!,[0,0])).toBe(true);
   expect(parts(d).filter(q=>/\.window\d+$/.test(q.part))).toHaveLength(n);
   expect(parts(d).some(q=>q.part.includes(".door"))).toBe(false);
  }
  const s=new Survey("near");expect(drawWestKamskayaObservedFrontage(s,"2101831721",northwestHousing["2101831721"]!,[0,0])).toBe(false);
  expect(parts(s)).toHaveLength(0);
 });
 it("folds the roof without changing projected square metres, source height, or source bounds at any LOD",()=>{
  for(const p of allFronts)for(const lod of ["near","mid","far"] as const){
   const g=northwestHousing[p.id]!,s=new Survey(lod),o:[number,number]=[g.bounds[0],g.bounds[1]];
   expect(drawWestKamskayaObservedFrontage(s,p.id,g,o)).toBe(true);
   const pms=parts(s);
   expect(pms.some(e=>e.part.includes(".roof-end"))).toBe(true);
   expect(pms.some(e=>/\.(window|door)\d+$/.test(e.part))).toBe(lod!=="far"&&p.openings.some(v=>v.kind==="window"||v.kind==="door"));
   let projection=0,minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity,maxY=-Infinity,minY=Infinity;
   for(const m of s.model().meshes)for(const r of m.surfaces??[]){
    if(!r.part.endsWith(".roof"))continue;
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
     const x=m.indices[i]!*3,y=m.indices[i+1]!*3,z=m.indices[i+2]!*3,v=m.positions;
     projection+=area(v[x]!,v[x+2]!,v[y]!,v[y+2]!,v[z]!,v[z+2]!);
     for(const a of [x,y,z]){
      minX=Math.min(minX,v[a]!);maxX=Math.max(maxX,v[a]!);
      minZ=Math.min(minZ,v[a+2]!);maxZ=Math.max(maxZ,v[a+2]!);
      minY=Math.min(minY,v[a+1]!);maxY=Math.max(maxY,v[a+1]!);
     }
    }
   }
   expect(projection).toBeCloseTo(g.tops.reduce((s,[,a,b,c,d,e,f])=>s+area(a!,b!,c!,d!,e!,f!),0),3);
   expect(minX).toBeCloseTo(0,4);expect(minZ).toBeCloseTo(0,4);
   expect(maxX).toBeCloseTo(g.bounds[2]-g.bounds[0],4);expect(maxZ).toBeCloseTo(g.bounds[3]-g.bounds[1],4);
   expect(minY).toBeGreaterThanOrEqual(p.eave-.001);expect(maxY).toBe(p.peak);
  }
 });
 it("retains the two distinct pitches of the observed blue gambrel at all detail levels",()=>{
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),id="1580153764";drawWestKamskayaObservedFrontage(s,id,northwestHousing[id]!,[0,0]);
   const normals=new Set<number>();
   for(const m of s.model().meshes)for(const r of m.surfaces??[]){
    if(!r.part.endsWith(".roof")) continue;
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){const j=m.indices[i]!*3+1;normals.add(Math.round(1000*m.normals![j]!));}
   }
   expect(Math.max(...normals)-Math.min(...normals)).toBeGreaterThan(200);
  }
 });
 it("cuts only the observed low front crown and does not add a fake roof edge",()=>{
  const id="1580153924",h=northwestHousing[id]!,p=southWestKamskayaFrontages[1];
  const s=new Survey("near");drawWestKamskayaObservedFrontage(s,id,h,[0,0]);
  const m=s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part.includes("roof-end1")).flatMap(r=>Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount),i=>m.positions[i*3+1]!)));
  expect(Math.max(...m)).toBeCloseTo(p.eave+(p.peak-p.eave)*p.clipGable.rise,5);
  expect(parts(s).filter(q=>/\.window\d+$/.test(q.part))).toHaveLength(4);
  const old=new Survey("near"),oldId="2048327700";drawWestKamskayaObservedFrontage(old,oldId,northwestHousing[oldId]!,[0,0]);
  expect(parts(old).filter(q=>q.part.includes(".band"))).toHaveLength(2);
  const closed=new Survey("near"),closedId="6457487142";expect(drawWestKamskayaObservedFrontage(closed,closedId,northwestHousing[closedId]!,[0,0])).toBe(false);
 });
 it("keeps the weathered sheets on separately observed roof slopes",()=>{
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),id="3115222937";
   drawWestKamskayaObservedFrontage(s,id,northwestHousing[id]!,[0,0]);
   const roof=s.model().meshes.filter(m=>m.surfaces?.some(q=>q.part.endsWith(".roof")));
   expect(roof).toHaveLength(2);
   expect(parts(s).some(q=>q.part.includes(".window"))).toBe(false);
  }
 });
 it("uses the reviewed relief in the detailed scene, leaving the low-cost archive projection intact",()=>{
  const plan=new Survey("far");drawNorthwestHousingOverview(plan);
  for(const p of allFronts){
   const s=new Survey("near");drawNorthwestHousing(s,northwestHousing[p.id]!.owner);
   const near=parts(s).filter(q=>q.part.includes(".b"+p.id+"."));
   expect(near.some(q=>q.part.includes("west-kamskaya.observed."))).toBe(true);
   expect(near.some(q=>q.part.includes("archive.northwest."))).toBe(false);
   const top=parts(plan).filter(q=>q.part.includes(".b"+p.id+"."));
   expect(top.map(q=>q.part)).toEqual(["kondratovo.archive.northwest.b"+p.id+".roof"]);
  }
 });
});
