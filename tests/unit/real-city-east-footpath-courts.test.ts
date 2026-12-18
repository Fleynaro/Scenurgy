import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastFootpathCourts as draw,eastFootpathCourtsBounds as bounds,eastFootpathCourtsCards as cards,eastFootpathCourtsFootprints as groups,eastFootpathCourtsEvidence as data} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-footpath-courts";
import all from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-footpath-courts/grounds.generated.json";
const mesh=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>({name:r.part,
 p:Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>[m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!] as const)})));
function inside(t:number[][],[x,z]:number[]){
 const d=t.map(([a,b],i)=>{const [c,d]=t[(i+1)%3]!;return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);});
 return d.every(x=>x>=-.024)||d.every(x=>x<=.024);
}
describe("east footpath courts first pass",()=>{
 it("owns seven unique group identities, all original caps and a single tile seam",()=>{
  expect(new Set(cards.map(t=>t.id)).size).toBe(7);
  expect(groups.reduce((a,t)=>a+t.sourceParts,0)).toBe(8);
  expect(Object.keys(bounds).sort()).toEqual(["x10-z8","x10-z9","x9-z8","x9-z9"]);
  expect(groups.find(g=>g.id==="4414369090")?.ownerCell).toBe("x9-z9"); const s=new Survey("near");expect(draw(s)).toBe(7);
  const a=mesh(s);
  for(const t of groups){
   const cap=a.filter(q=>q.name.startsWith("rough"+t.id+".")&&q.name.endsWith(".cap"));
   expect(cap).toHaveLength(t.sourceParts);
   expect(cap.flatMap(g=>g.p).every(([,y])=>y===3)).toBe(true);
   const one=new Survey("near");draw(one,t.ownerCell);
   expect(mesh(one).filter(q=>q.name.startsWith("rough"+t.id+".")&&q.name.endsWith(".cap")).length).toBe(t.sourceParts);
  }
  expect(a.some(q=>q.name.includes(".sourceTileSeam"))).toBe(true);
  expect(a.some(q=>q.name.includes("inferredBay")||q.name.includes("schematic"))).toBe(false);
 });
 it("draws only documented walking surfaces and leaves the original source paths continuous inside the cut",()=>{
  const geometry=Object.values(all.cells).flatMap(d=>d.sourceFootway??[]);
  expect(data.axes).toHaveLength(6);
  for(const s of data.axes){
   expect(s.class).toBe("10_pedestrian");
   for(let j=1;j<s.axis.length;j++){
    const a=s.axis[j-1]!,b=s.axis[j]!;
    for(let i=1;i<12;i++){
     const x=a[0]!+(b[0]!-a[0]!)*i/12,z=a[1]!+(b[1]!-a[1]!)*i/12;
     if(x<=891||x>=960.6||z<=848.6||z>=906.2)continue;
     expect(geometry.some(t=>inside(t,[x,z])),s.id+" "+x+" "+z).toBe(true);
    }
   }
  }
  expect(data.preparedLawnM2).toBeGreaterThan(35);
  expect(data.preparedPathM2).toBeGreaterThan(90);
 });
 it("keeps all seven volume identities in overview without drawing exterior walls",()=>{
  const s=new Survey("far");expect(draw(s,undefined,true,false)).toBe(7);
  expect(mesh(s).filter(q=>q.name.endsWith(".cap"))).toHaveLength(8);
  expect(mesh(s).some(q=>q.name.endsWith(".wall"))).toBe(false);
 });
});
