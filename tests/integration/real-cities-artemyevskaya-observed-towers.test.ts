import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {yablokovaHousingStrip as homes} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip";
import {artemyevskayaTowerFaces as evidence,drawObservedArtemyevskayaTower} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/artemyevskaya-observed-towers";

const faceKey=(raw:Survey)=>raw.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>p.part));
const triangleCount=(raw:Survey)=>raw.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
function bounds(s:Survey){
 const m=s.model().meshes;
 return [0,1,2].flatMap(k=>{const values=m.flatMap(q=>Array.from(q.positions).filter((_,i)=>i%3===k));return [Math.min(...values),Math.max(...values)];});
}
describe("Panorama-backed tower elevations near Artemyevskaya",()=>{
 it("takes exactly seven signed source faces and leaves outline, heights and service placement untouched",()=>{
  expect(Object.keys(evidence)).toHaveLength(7);
  for(const [house,nearWalls] of [[homes[2],4],[homes[3],3]] as const){
   const archive=new Survey("near"),coarse=new Survey("near"),near=new Survey("near"),mid=new Survey("mid"),far=new Survey("far");
   const orig=house.place(archive)!,d=house.placeBase(near)!,map=house.placeCoarse(coarse)!,m=house.placeBase(mid)!,f=house.placeBase(far)!;
   expect(d.observedWalls).toBe(nearWalls);expect(m.observedWalls).toBe(nearWalls);expect(f.observedWalls).toBe(0);
   expect(bounds(near)).toEqual(bounds(archive));expect(bounds(mid)).toEqual(bounds(archive));
   expect(d.maxM).toBe(orig.maxM);expect(d.owner).toBe(orig.owner);
   expect(map.observedWalls).toBe(0);
   expect(triangleCount(near)-triangleCount(coarse)).toBeLessThan(3500);
   expect(triangleCount(near)).toBeGreaterThan(triangleCount(mid));
   expect(triangleCount(far)).toBeLessThan(triangleCount(mid));
  }
  const orange=new Survey("near"),teal=new Survey("near");homes[2].placeBase(orange);homes[3].placeBase(teal);
  expect(faceKey(orange).some(k=>k.includes("orangeLoggiaSpandrel"))).toBe(true);
  expect(faceKey(orange).filter(k=>k.includes("registeredTowerEntrance"))).toHaveLength(4);
  expect(faceKey(teal).some(k=>k.includes("turquoiseTowerPanel"))).toBe(true);
  expect(faceKey(teal).some(k=>k.includes("whiteRibbonGlazing"))).toBe(true);
  expect(faceKey(teal).some(k=>k.includes("registeredTowerEntrance"))).toBe(false);
 });
 it("partitions every observed wall without duplicating any coplanar surface",()=>{
  for(const [key,cfg] of Object.entries(evidence)){
   const h=cfg.rows*3,w=cfg.arrangement==="orange"?8.57:18.8,s=new Survey("near");
   drawObservedArtemyevskayaTower(s,{id:"test.wall",key,a:[0,0],b:[w,0],outward:[0,-1],floor:0,height:h,entries:[w/2]});
   const rects=s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>{
    const ids=Array.from(m.indices.subarray(p.firstIndex,p.firstIndex+p.indexCount)),x=ids.map(i=>m.positions[i*3]!),y=ids.map(i=>m.positions[i*3+1]!);
    return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)] as const;
   }));
   expect(rects.reduce((sum,[a,b,c,d])=>sum+(c-a)*(d-b),0)).toBeCloseTo(w*h,3);
   for(const [i,[a,b,c,d]] of rects.entries())for(const [e,f,g,h] of rects.slice(i+1))
    if(Math.min(c,g)-Math.max(a,e)>2e-5)expect(Math.min(d,h)-Math.max(b,f)).toBeLessThanOrEqual(2e-5);
  }
 });
});