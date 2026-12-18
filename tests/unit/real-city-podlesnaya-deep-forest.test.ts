import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawPodlesnayaDeepForest as draw,podlesnayaDeepForestBounds as bounds,podlesnayaDeepForestEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9902/podlesnaya-deep-forest";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9902/podlesnaya-deep-forest/grounds.generated.json";
import north from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9901/podlesnaya-south-forest-loop/grounds.generated.json";
type P=readonly number[];
const triangles=(p:typeof g|typeof north,key:"sourceBike"|"sourceParkpath")=>Object.values(p.cells).flatMap(c=>c[key]);
function covered(layers:readonly number[][][],[x,z]:P){
 return layers.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-.003)||ds.every(q=>q<=.003);
 });
}
const distance=([x,z]:P,[a,b]:P)=>Math.hypot(x!-a!,z!-b!);
function toward(p:P,q:P,meters:number){
 const r=meters/distance(p,q);
 return [p[0]!+(q[0]!-p[0]!)*r,p[1]!+(q[1]!-p[1]!)*r];
}
describe("south deep forest continuation",()=>{
 it("copies only three supported 9902 paths, keeping raw source geometry and tile ends",()=>{
  expect(e.axes.map(r=>r.id)).toEqual(["4753734","17524857","13373223"]);
  expect(e.axes.every(r=>r.sourceTile==="15/21493/9902")).toBe(true);
  expect(e.lengthM).toEqual({4753734:653.91,17524857:764.21,13373223:21.37});
  for(const end of e.endings){
   const axis=e.axes.find(q=>q.id===end.id)!.axis;
   const node=distance(end.point,axis[0]!)<.01?axis[1]!:axis[axis.length-2]!;
   const tris=triangles(g,end.id==="4753734"?"sourceBike":"sourceParkpath");
   expect(covered(tris,toward(end.point,node,.35))).toBe(true);
   expect(covered(tris,toward(end.point,node,-.8))).toBe(false);
  }
 });
 it("joins the former cap on the actual emitted mesh, without leaving a disconnected strip",()=>{
  for(const seam of e.seams){
   expect(seam.gapM).toBeGreaterThan(.038);
   expect(seam.gapM).toBeLessThan(.041);
   expect(seam.actual).toEqual(seam.oldEnd);
   const id=seam.id,key=id==="4753734"?"sourceBike":"sourceParkpath";
   const oldAxis=north.axes.find(q=>q.id===id&&q.sourceTile.endsWith("/9901"))!.axis;
   const oldNeighbor=distance(seam.oldEnd,oldAxis[0]!)<.01?oldAxis[1]!:oldAxis[oldAxis.length-2]!;
   const old=triangles(north,key),next=triangles(g,key);
   expect(covered(old,toward(seam.actual,oldNeighbor,.23)),id).toBe(true);
   expect(covered(next,toward(seam.actual,seam.positiveNode,.23)),id).toBe(true);
   for(let i=0;i<14;i++){
    expect(covered([...old,...next],toward(seam.actual,oldNeighbor,i*.024)),id).toBe(true);
    expect(covered([...old,...next],toward(seam.actual,seam.positiveNode,i*.024)),id).toBe(true);
   }
  }
 });
 it("places its source woodland without covering either path and keeps far canopy optional",()=>{
  expect(e.land).toEqual({id:"5945107",tile:"15/21493/9902",index:4});
  expect(e.areaM2.sourceGreen).toBeGreaterThan(275000);
  expect(Object.keys(bounds)).toHaveLength(48);
  for(const [id,c] of Object.entries(g.cells)){
   const [,x,z]=id.match(/^x(-?\d+)-z(-?\d+)$/)!.map(Number);
   for(const [a,b] of Object.values(c).flat(2)){
    expect(a).toBeGreaterThanOrEqual(x!*96-.001);expect(a).toBeLessThanOrEqual((x!+1)*96+.001);
    expect(b).toBeGreaterThanOrEqual(z!*96-.001);expect(b).toBeLessThanOrEqual((z!+1)*96+.001);
   }
  }
  const path=[...triangles(g,"sourceBike"),...triangles(g,"sourceParkpath")];
  for(const p of g.grove)expect(covered(path,p.at)).toBe(false);
  const review = new Survey("near"), overview = new Survey("far");
  for(const id of Object.keys(bounds)){
   expect(draw(review,id,true,true)).toBe(0);
   expect(draw(overview,id,true,false)).toBe(0);
  }
  const tag=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(q=>q.partType)??[]);
  expect(tag(review)).toContain("real-cities:firstPassGroveTrunk");
  expect(tag(overview)).not.toContain("real-cities:firstPassGroveTrunk");
  expect(tag(overview)).toContain("real-cities:sourceBike");
  expect(tag(overview)).toContain("real-cities:sourceParkpath");
 });
});
