import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawMedovySourceLoop as draw,medovySourceLoopBounds as bounds,medovySourceLoopEvidence as evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/medovy-source-loop";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/medovy-source-loop/ground.generated.json";
function inside(t:number[][],[x,z]:number[]){
 const d=t.map(([a,b],i)=>{const [c,d]=t[(i+1)%3]!;return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);});
 return d.every(x=>x>=-.022)||d.every(x=>x<=.022);
}
describe("the source Medovy road loop",()=>{
 it("ties four original route axes and both ends of the loop to the arterial, with no gaps",()=>{
  const keys=Object.keys(evidence.roads).sort();
  expect(keys).toEqual(["10734610","13016578","19046945","493416"]);
  const road=Object.values(data.cells).flatMap(d=>d.access);
  expect(evidence.streetJoins).toHaveLength(2);
  expect(evidence.streetJoins.every(j=>j.source==="7678982"&&j.lateralM<=.002&&road.some(tri=>inside(tri,j.point)))).toBe(true);
  for(const node of [evidence.roads["10734610"].axis[0],evidence.roads["10734610"].axis[1]])
   expect(evidence.roads["19046945"].axis).toContainEqual(node);
  for(const a of Object.values(evidence.roads))for(let i=1;i<a.axis.length;i++)for(let j=1;j<10;j++){
   const p=a.axis[i-1]!.map((v,k)=>v+(a.axis[i]![k]!-v)*j/10);
   expect(road.some(t=>inside(t,p)),a.id+" "+p).toBe(true);
  }
  expect(evidence.meters.access).toBeGreaterThan(1100);
 });
 it("keeps the parking and grass outline associated with their actual source and streams only their cells",()=>{
  expect(evidence.localSurfaces.pavedLot.id).toBe("209857");
  expect(evidence.localSurfaces.mappedLawn.id).toBe("1884163");
  expect(evidence.walk.id).toBe("10165208");
  expect(evidence.meters.footway).toBeGreaterThan(15);
  expect(evidence.meters.pavedLot).toBeGreaterThan(530);
  const a=new Survey("near");expect(draw(a,"x7-z7")).toBe(0);
  expect(Object.keys(bounds).length).toBeGreaterThan(2);
  const n=draw(a),b=new Survey("far");
  expect(Object.keys(bounds).reduce((s,k)=>s+draw(b,k),0)).toBe(n);
  expect(b.model().meshes.flatMap(m=>m.surfaces??[]).every(v=>v.part.startsWith("kondratovo.medovySourceLoop."))).toBe(true);
 });
});
