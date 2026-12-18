import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import type {GalleryMesh,GalleryModel} from "@scenurgy/asset-sdk";
import {Survey,type LOD,type XZ} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {drawCentralApron} from "../../asset-packs/real-cities/perm/kondratovo/chunks/south-pedestrian-crossings/central-aprons";
import {approachGuards,approachRoad,approachSnapshot} from "../../asset-packs/real-cities/perm/kondratovo/chunks/south-pedestrian-crossings/approach-evidence";
import {approachPoint,drawKamskayaApproaches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/south-pedestrian-crossings/kamskaya-approaches";
import {kamskayaApproachCells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/south-pedestrian-crossings/owners";
import {drawSouthCrossings,southCrossingEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/south-pedestrian-crossings";
type Tri=readonly[XZ,XZ,XZ];
const vertex=(m:GalleryMesh,i:number):XZ=>[m.positions[3*i]!,m.positions[3*i+2]!];
function triangles(m:GalleryMesh,start=0,count=m.indices.length):Tri[]{
 const out:Tri[]=[];
 for(let i=start;i<start+count;i+=3)out.push([vertex(m,m.indices[i]!),vertex(m,m.indices[i+1]!),vertex(m,m.indices[i+2]!)]);
 return out;
}
const centre=([a,b,c]:Tri):XZ=>[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3];
function inside(t:Tri,p:XZ){
 const directed=([x,n]:XZ,[e,z]:XZ)=>
  ((e-x)*(p[1]-n)-(z-n)*(p[0]-x))/Math.hypot(e-x,z-n);
 const s=[directed(t[0],t[1]),directed(t[1],t[2]),directed(t[2],t[0])];
 return s.every(x=>x>=-.004)||s.every(x=>x<=.004);
}
const signature=(m:GalleryModel)=>m.meshes.flatMap(x=>(x.surfaces??[]).filter(s=>s.part.startsWith("kamskaya."))
 .map(s=>JSON.stringify([s.part,x.material,s.indexCount,Array.from(x.indices.slice(s.firstIndex,s.firstIndex+s.indexCount))
  .map(i=>[x.positions[3*i],x.positions[3*i+1],x.positions[3*i+2]])]))).sort();
function distance(p:XZ,a:XZ,b:XZ){
 const e=b[0]-a[0],n=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*e+(p[1]-a[1])*n)/(e*e+n*n)));
 return Math.hypot(p[0]-a[0]-t*e,p[1]-a[1]-t*n);
}

it("retains the archived approach axis and a distinct dated evidence policy",()=>{
 expect(approachSnapshot.date).toBe("2025-09-15");
 expect(approachSnapshot.stations).toHaveLength(5);
 const tile=areaTiles.find(t=>t.key==="15/21491/9903")!;
 const axis=tile.streets.find(f=>f.id==="13565979"&&f.kind==="road")!;
 expect(approachRoad.every(p=>axis.lines!.some(l=>l.some(([e,n])=>e===Math.round(p[0]*100)&&n===Math.round(p[1]*100))))).toBe(true);
 expect(approachPoint(0,0)).toEqual(approachRoad[1]);
 expect(drawKamskayaApproaches(new Survey("near"),[], "x3-z-2")).toEqual({
  kamaLaneStrips:0,kamaStopBars:0,kamaArrowGlyphs:0,kamaGuardPanels:0,kamaGuardPosts:0,
 });
});
it("keeps every selected lane mark and arrow on physical road support",()=>{
 const source=areaTiles.map(t=>({...t,buildings:[],streets:t.streets.filter(f=>f.kind==="road"&&(f.id==="13565979"||f.id==="3495707"))}));
 const route=archiveDistrict(source,new Set(),false);
 const apron=new Survey("near");
 drawCentralApron(apron,"4939183","apron.kama");drawCentralApron(apron,"13248060","apron.central");
 const support=[...route.meshes,...apron.model().meshes].flatMap(m=>triangles(m));
 const d=new Survey("near");const stats=drawKamskayaApproaches(d,areaTiles);
 expect(stats.kamaLaneStrips).toBeGreaterThan(26);
 expect(stats.kamaArrowGlyphs).toBe(3);
 expect(stats.kamaStopBars).toBe(1);
 for(const m of d.model().meshes)for(const s of m.surfaces??[]){
  if(s.partType!=="real-cities:trafficPaint")continue;
  for(const tri of triangles(m,s.firstIndex,s.indexCount)){
   for(const p of [...tri,centre(tri)])expect(support.some(t=>inside(t,p)),s.part+" @ "+p.join(",")).toBe(true);
  }
 }
});
it("uses observed X-panels with actual shared posts and no rail in a crossing",()=>{
 const budgets:Record<LOD,number>={near:0,mid:0,far:0};
 const protectedLines=southCrossingEvidence.filter(c=>c.id==="4939183"||c.id==="13248060").map(c=>c.archiveAxis);
 for(const lod of ["near","mid","far"] as const){
  const d=new Survey(lod),stats=drawKamskayaApproaches(d,areaTiles);
  expect(stats.kamaGuardPanels).toBe(18);expect(stats.kamaGuardPosts).toBe(21);
  let diagonals=0;
  for(const m of d.model().meshes){
   budgets[lod]+=m.indices.length/3;
   for(const s of m.surfaces??[]){
    if(s.partType==="real-cities:guardDiagonal")diagonals++;
    if(!/guard(Post|Rail|Diagonal)$/.test(s.partType??""))continue;
    for(let k=s.firstIndex;k<s.firstIndex+s.indexCount;k++){
     const p=vertex(m,m.indices[k]!);
     expect(protectedLines.every(l=>l.slice(0,-1).every((a,i)=>distance(p,a,l[i+1]!)>.6)),s.part).toBe(true);
    }
   }
  }
  expect(diagonals).toBe(36);
 }
 expect(approachGuards.every(g=>g.joints.length===g.points.length-1)).toBe(true);
 expect(budgets.near).toBeLessThan(2500);expect(budgets.mid).toBeLessThan(budgets.near);expect(budgets.far).toBeLessThan(budgets.mid);
});
it("renders the same styled marks from clipped real 96m data without duplicates in siblings",()=>{
 const full=new Survey("near");drawKamskayaApproaches(full,areaTiles);
 const expected=signature(full.model()),received=[];
 expect(expected.length).toBeGreaterThan(100);
 for(const cell of kamskayaApproachCells){
  const source=JSON.parse(readFileSync("asset-packs/real-cities/perm/kondratovo/stream-data/cells/"+cell+".json","utf8")) as {tiles:AreaTile[]};
  const dd=new Survey("near");drawSouthCrossings(dd,source.tiles,cell);
  received.push(...signature(dd.model()));
 }
 expect(received.sort()).toEqual(expected);
});

it("shares both shelf-edge coordinates at each observed curb bend",()=>{
 const d=new Survey("near");drawKamskayaApproaches(d,areaTiles);
 const m=d.model().meshes.find(m=>m.part==="realcity.courtyardPaver")!;
 const coords=(go:string,i:number)=>{
  const s=m.surfaces?.find(s=>s.part==="kamskaya.guard."+go+".walk."+i)!;
  return new Set(triangles(m,s.firstIndex,s.indexCount).flat().map(p=>p.join(",")));
 };
 for(const g of approachGuards)if(g.behindM>0)for(let i=2;i<g.points.length;i++){
  const a=coords(g.id,i-1),b=coords(g.id,i);
  expect([...a].filter(p=>b.has(p))).toHaveLength(2);
 }
});
