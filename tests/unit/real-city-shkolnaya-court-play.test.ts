import {describe,expect,it} from "vitest";
import {Survey,type XZ} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaCourtPlay,shkolnayaCourtPlay as e,shkolnayaPlayCorners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-shkolnaya-court-play";
import {drawMulyankaWestObservedGround,mulyankaWestObservedBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-mulyanka-west";

function inside([x,z]:XZ,ring:readonly XZ[]){
 let v=false;
 for(let i=0;i<ring.length;i++){
  const [a,b]=ring[i]!,[c,d]=ring[(i+1)%ring.length]!;
  if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)v=!v;
 }
 return v;
}
const walk=[1080.67959,1187.28701,1130.52707,1226.68773] as const;
const distance=([x,z]:XZ)=>{
 const [a,b,c,d]=walk,L=Math.hypot(c-a,d-b);
 return Math.abs((x-a)*(d-b)-(z-b)*(c-a))/L;
};
describe("two additional witnessed objects on Shkolnaya court lawn 1701881",()=>{
 it("binds both full envelopes strictly inside the same source lawn and off the archive walk",()=>{
  expect(e.views).toHaveLength(2);
  for(const name of ["tower","cottage"] as const)for(const p of shkolnayaPlayCorners(name)){
   expect(inside(p,e.lawn)).toBe(true);
   expect(distance(p)).toBeGreaterThan(1.7);
   expect("x"+Math.floor(p[0]/96)+"-z"+Math.floor(p[1]/96)).toBe(e.cell);
   const b=mulyankaWestObservedBounds[e.cell]!;
   expect(p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3]).toBe(true);
  }
  expect(drawShkolnayaCourtPlay(new Survey("near"),"x11-z13")).toBe(0);
 });
 it("draws the two witnessed silhouettes through the actual owner without cloning the table court",()=>{
  const counts=[];
  for(const l of ["near","mid","far"] as const){
   const s=new Survey(l,{near:"near",mid:"mid",far:"far"}[l] as typeof l);
   drawMulyankaWestObservedGround(s,e.cell);
   const ms=s.model().meshes,parts=ms.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes("court1701881."));
   expect(parts.some(r=>r.partType==="real-cities:shapedPlaySlide")).toBe(true);
   expect(parts.some(r=>r.partType==="real-cities:bluePlayCottageRoof")).toBe(true);
   expect(parts.some(r=>/car$|person$|bench$|table$/i.test(r.partType??""))).toBe(false);
   counts.push(parts.reduce((a,r)=>a+r.indexCount/3,0));
  }
  expect(counts[0]).toBeLessThan(800);
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
});
