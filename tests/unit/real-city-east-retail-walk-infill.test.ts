import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastRetailWalkInfill as draw,eastRetailWalkInfillBounds as bounds,eastRetailWalkInfillEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-retail-walk-infill";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-retail-walk-infill/grounds.generated.json";
import street from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/streetfront.generated.json";
import crossing from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/east-through-crossing.generated.json";
import retail from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/north-retail-walk.generated.json";
import court from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-artemyevskaya-inner-court/generated.json";
import neighbors from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-neighborhood/neighborhood.generated.json";
import earlier from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-civic-sidewalk-network/grounds.generated.json";
import inner from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-civic-court-branches/grounds.generated.json";
import south from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-public-footway-infill/generated.json";
import seam from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-artemyevskaya-walk-seam/grounds.generated.json";
import northern from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/../15-21492-9900/northeast-mulyanka-outer/source.json";
import northernSeams from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/../15-21492-9900/northeast-krasavinskaya-network-gaps/source.json";

type T=number[][];
function covered(tris:readonly T[],[x,z]:readonly number[],eps=.003){
 return tris.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-eps)||ds.every(q=>q<=eps);
 });
}
type Existing={cells:Record<string,Record<string,T[]>>};
function existing(source:unknown,keys:readonly string[],scale=1000){
 return Object.values((source as Existing).cells).flatMap(c=>Object.entries(c)
  .flatMap(([k,faces])=>keys.length&&!keys.some(q=>k.startsWith(q))?[]:faces))
  .map(t=>t.map(v=>v.map(q=>q/scale)));
}
describe("eastern retail continuity gaps",()=>{
 it("ties the real eastern court, western housing, and existing crossing approaches without moving source lines",()=>{
  const current=Object.values(g.cells).flat();
  const old=[
   ...existing(street,["road","walk"]),...existing(crossing,["approach","white","yellow"]),
   ...existing(retail,["lane","walk","crossing"]),...existing(court,["lane-","walk-"]),
   ...existing(neighbors,["road","walk"]),...existing(south,[]),
   ...existing(inner,[],1),...Object.values(earlier.cells).flat(),
   ...Object.values(seam.cells).flat(),...existing(northern,["lane","parking","walk"],1),
   ...existing(northernSeams,["drive","walk"],1),
  ];
  expect(e.source.axes.map(r=>r.id)).toEqual(["10008861","10074493"]);
  expect(e.source.fullyCoveredNeighbor.id).toBe("5912672");
  expect(e.source.axes.map(q=>q.index)).toEqual([440,433]);
  expect(e.spans.map(s=>s.id)).toEqual(["10008861","10074493"]);
  expect(e.lengthM).toBeCloseTo(78.238,2);
  expect(e.pavingM2).toBeGreaterThan(115);
  expect(e.pavingM2).toBeLessThan(150);
  for(const s of e.spans){
   expect(s.gapM).toBeGreaterThan(20);
   for(const p of s.at)expect(covered([...old,...current],p)).toBe(true);
  }
  for(const [id,p] of Object.entries(e.axes))for(let i=1;i<p.length;i++){
   const [x,z]=p[i-1]!,[a,b]=p[i]!;
   const steps=Math.ceil(Math.hypot(a!-x!,b!-z!)*10);
   for(let j=0;j<=steps;j++){
    const f=j/steps;
    expect(covered([...old,...current],[x!*(1-f)+a!*f,z!*(1-f)+b!*f]),id+" "+j).toBe(true);
   }
  }
  for(const t of current){
   const x=t.reduce((a,p)=>a+p[0]!/3,0),z=t.reduce((a,p)=>a+p[1]!/3,0);
   expect(covered(old,[x,z],1e-8)).toBe(false);
  }
 });
 it("emits only the mapped paver layer at each LOD without any new owner",()=>{
  expect(Object.keys(bounds)).toEqual(Object.keys(g.cells));
  for(const [id,tris] of Object.entries(g.cells)){
   const [,x,z]=id.match(/^x(-?\d+)-z(-?\d+)$/)!.map(Number);
   for(const [a,b] of tris.flat()){
    expect(a).toBeGreaterThanOrEqual(x!*96-.001);expect(a).toBeLessThanOrEqual((x!+1)*96+.001);
    expect(b).toBeGreaterThanOrEqual(z!*96-.001);expect(b).toBeLessThanOrEqual((z!+1)*96+.001);
   }
  }
  for(const lod of ["near","mid","far"] as const){
   const f=new Survey(lod);
   for(const id of Object.keys(bounds))expect(draw(f,id)).toBe(0);
   expect(f.model().meshes.flatMap(m=>m.surfaces?.map(q=>q.partType)??[]))
    .toContain("real-cities:archiveRetailWalkInfill");
  }
 });
});
