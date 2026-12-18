import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawVodVisibleNeighbors as draw,vodVisibleNeighborsOwners as owners,vodVisibleNeighborsSource as source,vodVisibleNeighborsCellBounds as bounds,vodVisibleNeighborsParking as lot} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-visible-neighbors";
const surfaces=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
const sub=(a:number[],b:number[])=>[a[0]!-b[0]!,a[1]!-b[1]!];
const cross=(a:number[],b:number[])=>a[0]!*b[1]!-a[1]!*b[0]!;
function crosses(start:number[],end:number[],a:number[],b:number[]){
 const ray=sub(end,start),edge=sub(b,a),d=cross(ray,edge),off=sub(a,start);
 if(Math.abs(d)<1e-8)return false;
 const t=cross(off,edge)/d,u=cross(off,ray)/d;
 return t>0&&t<.997&&u>-.001&&u<1.001;
}
describe("Two verified neighbors of public Vodoprovodnaya",()=>{
 it("binds two real, exterior lines of sight to each known owner and does not add doors",()=>{
  expect(owners.map(o=>o.id)).toEqual(["6798536654","1562720929"]);
  for(const [i,s] of source.entries()){
   const [a,b]=s.visible.ends,o=s.visible.outward;
   const mid=[(a![0]!+b![0]!)*.5,(a![1]!+b![1]!)*.5],ring=s.parts[0]!.polys[0]!.rings[0]!;
   for(const c of s.visible.stations){
    const v=sub(c.at,mid);
    expect(v[0]!*o[0]!+v[1]!*o[1]!).toBeGreaterThan(4);
    for(let i=0;i<ring.length;i++){
     const a=ring[i]!.map(u=>u/100),b=ring[(i+1)%ring.length]!.map(u=>u/100);
     expect(crosses(c.at,mid,a,b)).toBe(false);
    }
   }
   for(const lod of ["near","mid","far"] as const){
    const examined=new Survey(lod),archive=new Survey(lod);
    const observed=owners[i]!.place(examined,"panorama"),raw=owners[i]!.place(archive,"archive");
    expect(observed.displayedRoofMaxM).toBe(s.parts[0]!.h);expect(raw.archiveRoofMaxM).toBe(s.parts[0]!.h);
    const proof=i===0?"darkVent0":"brickFace";
    expect(surfaces(examined).some(k=>k.endsWith(proof))).toBe(true);
    expect(surfaces(archive).some(k=>k.endsWith(proof))).toBe(false);
    expect(surfaces(examined).some(k=>/door|car|route/i.test(k))).toBe(false);
   }
  }
 });
 it("keeps the parking polygon exact, separate from the public sidewalk and arterial",()=>{
  expect(lot.parkingRef).toEqual(["210717",611]);
  expect(lot.walkAxisClearanceM).toBeGreaterThan(.775);expect(lot.arterialAxisClearanceM).toBeGreaterThan(8);
  expect(lot.areaM2).toBeCloseTo(419.807,3);
  const x=new Survey("near"), far=new Survey("far");
  expect(draw(x)).toEqual({owners:2,parkingTriangles:4});expect(draw(far,undefined,true)).toEqual({owners:2,parkingTriangles:4});
  expect(draw(new Survey("near"),"x7-z6")).toEqual({owners:0,parkingTriangles:3});
  expect(Object.keys(bounds).sort()).toEqual(["x5-z5","x7-z5","x7-z6"]);
  expect(surfaces(x).filter(k=>k.includes("vodParking210717")).every(k=>k.endsWith("x7-z5")||k.endsWith("x7-z6"))).toBe(true);
 });
});