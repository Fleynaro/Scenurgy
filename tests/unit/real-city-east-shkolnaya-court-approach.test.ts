import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastShkolnayaCourtApproach as draw,eastShkolnayaCourtApproachBounds as bounds,eastShkolnayaCourtApproachCards as cards,eastShkolnayaCourtApproachOwners as owners,eastShkolnayaCourtApproachEvidence as data} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-shkolnaya-court-approach";
import all from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-shkolnaya-court-approach/grounds.generated.json";
const mesh=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>({name:r.part,
 p:Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)})));
function inside(t:number[][],[x,z]:number[]){
 const d=t.map(([a,b],i)=>{const [c,d]=t[(i+1)%3]!;return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);});
 return d.every(x=>x>=-.022)||d.every(x=>x<=.022);
}
describe("east Shkolnaya court approach",()=>{
 it("owns eight exact low shells once, near and overview, without guessed entrances",()=>{
  expect(new Set(cards.map(t=>t.id)).size).toBe(8);expect(Object.keys(bounds).sort()).toEqual(["x10-z10","x10-z9","x9-z10"]);
  expect(new Set(owners.map(v=>v.ownerCell))).toEqual(new Set(["x10-z9"]));
  for(const detail of [true,false]){
   const s=new Survey(detail?"near":"far");expect(draw(s)).toBe(8);
   for(const t of owners){
    const cap=mesh(s).filter(q=>q.name.startsWith("rough"+t.id+".")&&q.name.endsWith(".cap"));
    expect(cap).toHaveLength(1);expect(cap[0]!.p.every(([,y])=>y===t.sourceM)).toBe(true);
   }
   expect(mesh(s).some(q=>q.name.includes("inferredBay")||q.name.includes("schematic"))).toBe(false);
  }
  expect(draw(new Survey("near"),"x10-z10")).toBe(0);
 });
 it("joins the archival access-and-cross-tie course and does not lose either footway",()=>{
  const geometry=Object.values(all.cells).flatMap(d=>d.sourceAccess);
  const pedi=Object.values(all.cells).flatMap(d=>d.sourceFootway);
  expect(data.axes.filter(p=>p.class==="8").map(p=>p.id).sort()).toEqual(["14815213","2299329"]);
  expect(data.axes.filter(p=>p.class==="10_pedestrian")).toHaveLength(2);
  expect(geometry.some(t=>inside(t,data.branchJoin))).toBe(true);
  expect(geometry.some(t=>inside(t,data.mainStreetJoin))).toBe(true);
  for(const a of data.axes)for(let i=1;i<a.axis.length;i++)for(let j=1;j<10;j++){
   const p=a.axis[i-1]!.map((v,k)=>v+(a.axis[i]![k]!-v)*j/10);
   expect((a.class==="8"?geometry:[...pedi,...geometry]).some(t=>inside(t,p)),a.id+" "+p).toBe(true);
  }
  expect(data.pavingM2.access).toBeGreaterThan(290);expect(data.pavingM2.footway).toBeGreaterThan(28);expect(data.greenM2).toBeGreaterThan(150);
 });
});
