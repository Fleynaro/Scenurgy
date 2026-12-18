import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSouthernForestNetwork as draw,southernForestNetworkBounds as bounds,southernForestNetworkEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9903/southern-forest-network";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9903/southern-forest-network/grounds.generated.json";
import n from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9902/podlesnaya-deep-forest/grounds.generated.json";
type P=readonly number[];
function covered(layers:readonly number[][][],[x,z]:P){
 return layers.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-.003)||ds.every(q=>q<=.003);
 });
}
type Surface="sourceBike"|"sourceParkpath";
const triangles=(p:typeof g|typeof n,key:Surface)=>Object.values(p.cells).flatMap(c=>c[key]);
const d=([x,z]:P,[a,b]:P)=>Math.hypot(x!-a!,z!-b!);
function toward(p:P,q:P,meters:number){
 const r=meters/d(p,q);
 return [p[0]!+(q[0]!-p[0]!)*r,p[1]!+(q[1]!-p[1]!)*r];
}
describe("southern forest trails from Podlesnaya",()=>{
 it("continues the same two IDs across the known 9902/9903 cap on actual emitted triangles",()=>{
  expect(e.seams.map(s=>s.id)).toEqual(["4753734","17524857"]);
  for(const seam of e.seams){
   expect(seam.offsetM).toBeGreaterThan(.038);expect(seam.offsetM).toBeLessThan(.041);
   expect(seam.actual).toEqual(seam.oldEnd);
   const id=seam.id,key=id==="4753734"?"sourceBike":"sourceParkpath";
   const oldAxis=n.axes.find(q=>q.id===id)!.axis;
   const oldNeighbor=d(seam.oldEnd,oldAxis[0]!)<.01?oldAxis[1]!:oldAxis[oldAxis.length-2]!;
   const old=triangles(n,key),next=triangles(g,key);
   expect(covered(old,toward(seam.actual,oldNeighbor,.23)),id).toBe(true);
   expect(covered(next,toward(seam.actual,seam.nextPoint,.23)),id).toBe(true);
   for(let i=0;i<14;i++){
    expect(covered([...old,...next],toward(seam.actual,oldNeighbor,i*.024)),id).toBe(true);
    expect(covered([...old,...next],toward(seam.actual,seam.nextPoint,i*.024)),id).toBe(true);
   }
  }
 });
 it("keeps the original fork and original route contacts, without adding routes beyond the archive",()=>{
  const bike=triangles(g,"sourceBike"),all=[...bike,...triangles(g,"sourceParkpath")];
  const a=e.axes.find(q=>q.id==="4753734")!;
  expect(a.axes).toHaveLength(2);expect(a.axes[0]).toContainEqual(e.bikeFork);
  expect(a.axes[1]!.at(-1)).toEqual(e.bikeFork);
  expect(covered(bike,e.bikeFork)).toBe(true);
  for(const j of e.joins)for(const p of j.at)expect(covered(all,p),j.a+" "+j.b).toBe(true);
  expect(e.joins).toHaveLength(19);
  expect(e.axes).toHaveLength(14);expect(e.axes.every(v=>v.sourceTile==="15/21493/9903")).toBe(true);
  expect(e.missingEastPage).toBe("15/21494/9903");
  expect(e.excluded.map(k=>k.id)).toEqual(["5081760"]);
  expect(e.nearUnjoined.map(k=>k.b)).toEqual(["13382095","867939","883901"]);
  expect(e.lengthM).toEqual({sourceBike:913.45,sourceParkpath:3909.61});
  expect(e.areaM2.sourceGreen).toBeGreaterThan(350000);
 });
 it("splits continuous geometry on the world grid and omits the tree mesh from the far overview",()=>{
  const s=new Survey("far");
  for(const id of Object.keys(bounds))expect(draw(s,id,true,false)).toBe(0);
  const tags=s.model().meshes.flatMap(m=>m.surfaces?.map(q=>q.partType)??[]);
  expect(tags).toContain("real-cities:sourceBike");expect(tags).toContain("real-cities:sourceParkpath");
  expect(tags).not.toContain("real-cities:firstPassGroveTrunk");
  for(const [id,c] of Object.entries(g.cells)){
   const [,x,z]=id.match(/^x(-?\d+)-z(-?\d+)$/)!.map(Number);
   for(const [a,b] of Object.values(c).flat(2)){
    expect(a).toBeGreaterThanOrEqual(x!*96-.001);expect(a).toBeLessThanOrEqual((x!+1)*96+.001);
    expect(b).toBeGreaterThanOrEqual(z!*96-.001);expect(b).toBeLessThanOrEqual((z!+1)*96+.001);
   }
  }
 });
});
