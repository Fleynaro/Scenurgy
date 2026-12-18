import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawVodLowerVisible as draw,vodLowerCabinet as cabinet,vodLowerCabinetSource as owner,vodLowerVisibleCellBounds as bounds,vodLowerVisibleSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-lower-visible-front";
const tags=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
const sub=(a:number[],b:number[])=>[a[0]!-b[0]!,a[1]!-b[1]!];
const cross=(a:number[],b:number[])=>a[0]!*b[1]!-a[1]!*b[0]!;
function crosses(start:number[],end:number[],a:number[],b:number[]){
 const ray=sub(end,start),edge=sub(b,a),d=cross(ray,edge),off=sub(a,start);
 if(Math.abs(d)<1e-8)return false;
 const t=cross(off,edge)/d,u=cross(off,ray)/d;return t>0&&t<.997&&u>-.001&&u<1.001;
}
describe("Observed lower Vodoprovodnaya public-facing geometry",()=>{
 it("takes both painted sides on their verified exterior faces and leaves no interactive door",()=>{
  expect(cabinet.id).toBe("6763973854");expect(owner.faces.map(f=>f.edge)).toEqual([0,3]);
  const ring=owner.parts[0]!.polys[0]!.rings[0]!;
  for(const f of owner.faces){
   const [a,b]=f.ends,n=f.outward, mid=[(a![0]!+b![0]!)*.5,(a![1]!+b![1]!)*.5];
   expect(f.stations.length).toBeGreaterThanOrEqual(2);
   for(const {at:c} of f.stations){
    const v=sub(c,mid);
    expect(v[0]!*n[0]!+v[1]!*n[1]!).toBeGreaterThan(3.7);
    for(let i=0;i<ring.length;i++)
     expect(crosses(c,mid,ring[i]!.map(v=>v/100),ring[(i+1)%ring.length]!.map(v=>v/100))).toBe(false);
   }
  }
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),strict=new Survey(lod);expect(cabinet.place(s).displayedRoofMaxM).toBe(3);
   expect(cabinet.place(strict,"archive").archiveRoofMaxM).toBe(3);
   expect(tags(s).some(t=>t.includes(".blueInsert"))).toBe(true);
   expect(tags(s).some(t=>t.endsWith(".blueOuterFrame"))).toBe(true);
   expect(tags(strict).some(t=>t.includes(".blueInsert"))).toBe(false);
   expect(tags(s).some(t=>/door|gate|car\./i.test(t))).toBe(false);
  }
 });
 it("places a single threaded roadside span and keeps the original lane and fork clear",()=>{
  expect(source.streetRef).toEqual(["7678982",111]);expect(source.reservedBranchRef).toEqual(["2442481",140]);
  expect(source.streetJoin).toEqual([402.342887,295.95289]);
  expect(source.vergeM2).toEqual({soil:74.691,grass:190.38});
  expect(source.photoPipe.stationIds).toHaveLength(3);
  expect(Math.min(...source.photoPipe.axisClearanceM)).toBeGreaterThan(9);
  expect(Math.min(...source.photoPipe.branchClearanceM)).toBeGreaterThan(5);
  const local=Object.keys(bounds).map(k=>draw(new Survey("near"),k));
  const n=new Survey("near"),f=new Survey("far"),o=new Survey("far");
  const actual=draw(n),overview=draw(o,undefined,true);
  expect(actual.owners).toBe(1);expect(actual.pipes).toBe(1);
  expect(overview).toEqual({...actual,pipes:0});
  expect(draw(f)).toEqual(actual);
  expect(local.reduce((n,r)=>n+r.vergeTriangles,0)).toEqual(actual.vergeTriangles);
  expect(local.reduce((n,r)=>n+r.pipes,0)).toEqual(1);
  expect(tags(n).some(t=>t.includes(".collar"))).toBe(true);
  expect(tags(f).some(t=>t.includes(".collar"))).toBe(false);
  expect(tags(o).some(t=>t.includes(".externalSpan."))).toBe(false);
 });
});