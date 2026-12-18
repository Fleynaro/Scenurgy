import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {roughOwner} from "../../asset-packs/real-cities/perm/kondratovo/construction/rough-owner";
import {baseFacadeStyle,paintBaseFacade} from "../../asset-packs/real-cities/perm/kondratovo/construction/base-facade";
import type {ArchivePart,CM} from "../../asset-packs/real-cities/perm/kondratovo/area/types";

const rect=(id:string,a:number,b:number,w:number,l:number,h:number|null):ArchivePart=>({id,h,polys:[{rings:[[[a,b],[a+w,b],[a+w,b+l],[a,b+l]]],roof:[0,1,2,0,2,3]}]});
const vertices=(s:Survey)=>s.model().meshes.flatMap(m=>Array.from(m.positions));
const faces=(s:Survey)=>s.model().meshes.reduce((a,m)=>a+m.indices.length/3,0);
describe("Schematic first-pass archive façades",()=>{
 it("never adds walls when there is no measured height, and leaves original archive and cap overview unchanged",()=>{
  const shape=roughOwner({id:"u",parts:[rect("a",0,0,1200,850,null)]},{provisionalHeightM:7});
  const archive=new Survey("near"),base=new Survey("near"),old=new Survey("near"),overview=new Survey("near");
  shape.place(archive,"archive");const r=shape.placeBase(base);shape.place(old);shape.placeOverview(overview);
  expect([r.footprintsOnly,r.schematicEntrances,r.windowCount,r.inferredHeights]).toEqual([1,0,0,0]);
  expect(vertices(base)).toEqual(vertices(archive));expect(faces(old)).toBeGreaterThan(faces(base));expect(faces(overview)).toBe(2);
 });
 it("keeps all vertices on a real shell plane; has one schematic opening and progressively cheaper LODs",()=>{
  const a=roughOwner({id:"g12",parts:[rect("a",300,400,2400,1160,18),rect("b",2700,400,960,1160,12)]},
   {baseFacade:{wall:"chalk",accent:"mustardPanel",roof:"roof",floors:6,accentPattern:"upper-bays",basis:"date/ref"}});
  const lods=["near","mid","far"] as const;const budget=[];
  for(const lod of lods){
   const s=new Survey(lod),r=a.placeBase(s);budget.push(faces(s));
   expect(r.schematicEntrances).toBe(lod==="far"?0:1);expect(r.windowCount).toBeGreaterThan(0);expect(r.evidence).toBe("coarse-panorama");
   const p=vertices(s);for(let i=0;i<p.length;i+=3){expect(p[i]).toBeGreaterThanOrEqual(3);expect(p[i]).toBeLessThanOrEqual(36.60001);expect(p[i+2]).toBeGreaterThanOrEqual(4);expect(p[i+2]).toBeLessThanOrEqual(15.60001);expect(p[i+1]).toBeLessThanOrEqual(18);}
  }
  expect(budget[0]).toBeGreaterThan(budget[1]!);expect(budget[1]).toBeGreaterThan(budget[2]!);
 });
 it("partitions each wall without gaps or overlaps and selects widths per archive size",()=>{
  const lo=baseFacadeStyle("82",4,12,"urban-residential"),hi=baseFacadeStyle("1723",42,60,"urban-residential");
  expect(lo.moduleM).not.toEqual(hi.moduleM);
  const a:CM=[7,12],b:CM=[37,12],s=new Survey("near");
  paintBaseFacade(s,{id:"base.wall",a,b,outward:[0,-1],top:12,entryAt:6},hi);
  const quads=s.model().meshes.flatMap(m=>(m.surfaces??[]).map(part=>{
   const ids=Array.from(m.indices.subarray(part.firstIndex,part.firstIndex+part.indexCount)),x=ids.map(i=>m.positions[i*3]!),y=ids.map(i=>m.positions[i*3+1]!);
   return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)] as const;
  }));
  expect(quads.reduce((a,[x,y,u,v])=>a+(u-x)*(v-y),0)).toBeCloseTo(360,4);
  for(const [i,[x,y,u,v]] of quads.entries())for(const [x1,y1,u1,v1] of quads.slice(i+1))
   expect(Math.min(u,u1)-Math.max(x,x1)>1e-5&&Math.min(v,v1)-Math.max(y,y1)>1e-5).toBe(false);
 });
});