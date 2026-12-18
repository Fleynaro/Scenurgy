import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {westKamskayaContinuationEvidence as road} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-continuation";
import {drawWestKamskayaCrossings,westKamskayaCrossingBounds,westKamskayaCrossingEvidence as ev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-crossings";

const area=(a:number[],b:number[],c:number[])=>((b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!))/2;
const inside=([a,b,c]:number[][],p:number[])=>{
 const total=Math.abs(area(a!,b!,c!)),parts=[area(a!,b!,p),area(b!,c!,p),area(c!,a!,p)];
 return total>1e-8&&(parts.every(n=>n/total>=-.00001)||parts.every(n=>n/total<=.00001));
};
describe("two accurately located zebras on southwest Kamskaya",()=>{
 it("binds two fixed source axes to the existing road and makes exactly 26 alternating bands",()=>{
  expect(ev.sourceTile).toBe("15/21490/9901");
  expect(ev.roadId).toBe(road.paths[0]?.id);
  expect(ev.crossings.map(c=>[c.row,c.id,c.axis])).toEqual([[85,"740555",[[64.754,656.669],[71.736,660.16]]],
   [86,"17414789",[[94.27,595.696],[99.983,598.553]]]]);
  expect(ev.crossings.map(c=>c.publicImages.length)).toEqual([3,2]);
  const all=Object.values(ev.cells).flat(),paint=all.filter(p=>p.kind!=="walk"),prior=Object.values(road.cells).flat();
  expect(new Set(paint.map(p=>p.id)).size).toBe(26);
  expect(new Set(paint.filter(p=>p.kind==="yellow").map(p=>p.id)).size).toBe(12);
  for(const entry of paint)for(const t of entry.triangles){
   expect(t.every(p=>prior.some(old=>inside(old,p)))).toBe(true);
  }
  const areaSum=paint.flatMap(e=>e.triangles).reduce((a,[x,y,z])=>a+Math.abs(area(x!,y!,z!)),0);
  expect(areaSum).toBeCloseTo(43.42,1);
 });
 it("retains a single exact mapped 6.8 m walking approach without paving over the carriageway",()=>{
  const [a,b,c]=ev.approach.paths;
  expect(ev.approach.paths.map(p=>[p.row,p.id])).toEqual([[84,"5975473"],[50,"1389964"],[83,"1756448"]]);
  expect(a?.axis.at(-1)).toEqual(b?.axis[0]);
  expect(b?.axis.at(-1)).toEqual(c?.axis[0]);
  expect(c?.axis.at(-1)).toEqual(ev.crossings[0]?.axis[0]);
  const path=Object.values(ev.cells).flat().filter(p=>p.kind==="walk"),prior=Object.values(road.cells).flat();
  for(const entry of path)for(const t of entry.triangles){
   const centre=[0,1].map(k=>t.reduce((a,p)=>a+p[k]!,0)/3);
   expect(prior.some(old=>inside(old,centre))).toBe(false);
  }
  expect(ev.approach.areaM2).toBeCloseTo(8.774,3);
 });
 it("streams four two-sided signs with exactly one post apiece only in the two relevant client cells",()=>{
  expect(Object.keys(westKamskayaCrossingBounds)).toEqual(["x0-z6","x1-z6"]);
  expect(ev.signs).toHaveLength(4);
  for(const lod of ["near","mid","far"] as const){
   let total=0;
   for(const cell of Object.keys(westKamskayaCrossingBounds)){
    const full=new Survey(lod),direct=new Survey(lod),overview=new Survey(lod);
    drawNorthwestPublicBranches(full,cell);drawNorthwestPublicBranches(overview,cell,true);
    drawWestKamskayaCrossings(direct,cell);
    const observe=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).filter(v=>v.part.includes("west-kamskaya.crossing"));
    const p=observe(full);
    expect(observe(overview)).toHaveLength(0);
    expect(p.map(v=>v.part)).toEqual(observe(direct).map(v=>v.part));
    total+=p.filter(v=>v.part.endsWith(".post")).length;
    expect(p.filter(v=>v.part.endsWith(".plate")).length).toBe(2*p.filter(v=>v.part.endsWith(".post")).length);
   }
   expect(total).toBe(4);
  }
 });
 it("keeps every reverse sign icon outside its physical pole cylinder",()=>{
  const s=new Survey("near");drawWestKamskayaCrossings(s);
  for(const sign of ev.signs){
   const base="kondratovo.west-kamskaya.crossing."+sign.crossing+".pole."+sign.side;
   const yaw=sign.yaw*Math.PI/180,nx=Math.sin(yaw),nz=Math.cos(yaw);
   const coords=(suffix:string)=>s.model().meshes.flatMap(m=>m.surfaces?.filter(r=>r.part===base+suffix).flatMap(r=>
    Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount),i=>nx*m.positions[i*3]!+nz*m.positions[i*3+2]!))??[]);
   const reverse=coords(".reverse.field"),post=coords(".front.post");
   expect(reverse.length).toBeGreaterThan(0);expect(post.length).toBeGreaterThan(0);
   expect(Math.min(...post)-Math.max(...reverse)).toBeGreaterThan(.015);
  }
 });
});
