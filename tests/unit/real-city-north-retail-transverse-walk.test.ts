import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthRetailTransverseWalk as draw,northRetailTransverseWalkBounds as bounds,northRetailTransverseWalkEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/north-retail-transverse-walk";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/north-retail-transverse-walk/grounds.generated.json";
import outer from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/source.json";
import first from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/source.json";

type T=number[][];
function covered(tris:readonly T[],[x,z]:readonly number[],eps=1e-8){
 return tris.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-eps)||ds.every(q=>q<=eps);
 });
}
type Existing={cells:Record<string,Record<string,T[]>>};
const pavers=(source:unknown)=>Object.values((source as Existing).cells)
 .flatMap(row=>[...(row.walk??[]),...(row.lane??[]),...(row.parking??[])])
 .filter(q=>Math.abs((q[1]![0]!-q[0]![0]!)*(q[2]![1]!-q[0]![1]!)-(q[2]![0]!-q[0]![0]!)*(q[1]![1]!-q[0]![1]!))>1e-8);
describe("northern retail transverse sidewalk",()=>{
 it("fills only the 6.66 m uncovered seam, preserving the original axis",()=>{
  expect(e.source.id).toBe("10145228");
  expect(e.source.index).toBe(214);
  expect(e.source.oldConnections.map(r=>r.id)).toEqual(["1773914","10059758"]);
  expect(e.gapM).toBeCloseTo(6.662,2);
  expect(e.source.existingLawns).toHaveLength(4);
  expect(e.curbM2).toBeGreaterThan(.6);
  const old=[...pavers(first),...pavers(outer)];
  const current=Object.values(g.cells).flatMap(row=>row.walk??[]);
  const both=[...old,...current];
  const p=e.source.axis;
  for(let i=1;i<p.length;i++){
   const [x,z]=p[i-1]!,[a,b]=p[i]!;
   for(let j=0;j<=110;j++){
    const f=j/110;
    expect(covered(both,[x!*(1-f)+a!*f,z!*(1-f)+b!*f],.0002),`${i}:${j}`).toBe(true);
   }
  }
  for(const t of current){
   const x=t.reduce((a,p)=>a+p[0]!/3,0),z=t.reduce((a,p)=>a+p[1]!/3,0);
   expect(covered(old,[x,z])).toBe(false);
  }
 });
 it("emits separate asphalt and edging across correctly bounded game cells",()=>{
  expect(Object.keys(bounds)).toEqual(["x11-z13","x12-z13"]);
  for(const [id,p] of Object.entries(g.cells)){
   const [,x,z]=id.match(/^x(-?\d+)-z(-?\d+)$/)!.map(Number);
   for(const t of Object.values(p).flat())for(const [a,b] of t){
    expect(a).toBeGreaterThanOrEqual(x!*96-.001);expect(a).toBeLessThanOrEqual((x!+1)*96+.001);
    expect(b).toBeGreaterThanOrEqual(z!*96-.001);expect(b).toBeLessThanOrEqual((z!+1)*96+.001);
   }
  }
  const f=new Survey("near");
  for(const id of Object.keys(bounds))expect(draw(f,id)).toBe(0);
  expect(f.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.partType)??[]))
   .toEqual(expect.arrayContaining(["real-cities:archiveTransverseWalk","real-cities:observedLowWalkEdge"]));
 });
});
