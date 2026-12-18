import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSoutheastLeisurePavilions as draw,southeastLeisurePavilionsBounds as bounds,southeastLeisurePavilionsCards as cards,southeastLeisurePavilionsOwners as owners,southeastLeisurePavilionsEvidence as d} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9902/southeast-leisure-pavilions";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9902/southeast-leisure-pavilions/grounds.generated.json";
const mesh=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>({name:r.part,
 p:Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)})));
function inside(t:number[][],[x,z]:number[]){
 const d=t.map(([a,b],i)=>{const [c,d]=t[(i+1)%3]!;return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);});
 return d.every(x=>x>=-.022)||d.every(x=>x<=.022);
}
describe("southeast leisure pavilions",()=>{
 it("owns every measured low group once and preserves the witnessed gable under the original 6 m limit",()=>{
  expect(new Set(cards.map(t=>t.id)).size).toBe(14);
  expect(owners.reduce((n,a)=>n+a.sourceM.length,0)).toBe(16);
  expect(Object.keys(bounds).length).toBeGreaterThan(3);
  const a=new Survey("near");expect(draw(a)).toBe(14);
  const m=mesh(a),p=m.filter(x=>x.name.includes(".4211067023.")&&(/roof|foldedRoof/.test(x.name))).flatMap(x=>x.p);
  expect(Math.max(...p.map(v=>v[1]))).toBe(6);
  expect(m.some(q=>q.name.endsWith(".atticCenterTrim"))).toBe(true);
  for(const g of owners.filter(a=>a.id!=="4211067023")){
   const p=m.filter(q=>q.name.startsWith("rough"+g.id+".")&&q.name.endsWith(".cap"));
   expect(p.map(q=>Math.max(...q.p.map(v=>v[1]))).sort()).toEqual([...g.sourceM].sort());
  }
  expect(Object.keys(bounds).reduce((n,k)=>n+draw(new Survey("far"),k),0)).toBe(14);
 });
 it("keeps a traversable source layout and meets the unshifted path and approach within archived precision",()=>{
  const veh=Object.values(data.cells).flatMap(d=>d.sourceAccess);
  const walk=Object.values(data.cells).flatMap(d=>d.sourceFootway);
  expect(d.approachJoin.lateralM).toBeLessThan(.08); expect(d.roads.filter(a=>a.id==="2266952").map(a=>a.tile)).toEqual(["15/21492/9902","15/21493/9902"]); expect(data.roadTileSeamM).toBeLessThan(.045);
  expect(veh.some(q=>inside(q,d.approachJoin.point))).toBe(true);
  expect([...walk,...veh].some(q=>inside(q,d.spineJoin))).toBe(true);
  for(const a of d.roads)for(let i=1;i<a.axis.length;i++)for(let j=1;j<10;j++){
   const p=a.axis[i-1]!.map((v,k)=>v+(a.axis[i]![k]!-v)*j/10);
   expect((a.class==="8"?veh:[...walk,...veh]).some(t=>inside(t,p)),a.id+" "+p).toBe(true);
  }
  expect(d.greenM2).toBeGreaterThan(100);expect(d.groveCount).toBeGreaterThan(3);
 });
});
