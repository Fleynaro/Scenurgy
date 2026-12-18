import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawVodoprovodnayaEndFront,vodoprovodnayaEndFrontBounds,vodoprovodnayaEndOwners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-end-front";
import {terminalFrontSidewalk,terminalFrontWalkBounds,drawTerminalFrontWalk} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-end-front/walk";
import {brickFrontSidewalk} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-brick-front/walk";
const tags=(q:Survey)=>q.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
const highest=(s:Survey)=>Math.max(...s.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,k)=>k%3===1)));
const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("No. 3, No. 3/1, and the original southern footway endpoint",()=>{
 it("preserves both separate archive owners and all roof caps at by-source height",()=>{
  expect(vodoprovodnayaEndOwners.map(o=>o.src.id)).toEqual(["105894263","6763971994"]);
  expect(vodoprovodnayaEndOwners.map(o=>o.src.parts[0]!.heightM)).toEqual([9,6]);
  for(const a of vodoprovodnayaEndOwners){
   const b=new Survey("near"),c=new Survey("far"),raw=new Survey("near");
   expect(a.place(b,a.frame.ownerCell)?.visibleGlazing).toBeGreaterThan(6);
   a.place(c,a.frame.ownerCell);
   expect(a.place(raw,a.frame.ownerCell,false)?.visibleGlazing).toBe(0);
   expect(highest(b)).toBe(a.src.parts[0]!.heightM);
   expect(highest(c)).toBe(highest(b));
   expect(tris(b)).toBeGreaterThan(tris(c));
   expect(a.place(new Survey("mid"),"x6-z5")).toBeUndefined();
  }
 });
 it("shows only photograph-supported exterior detail and no walk into the industrial compound",()=>{
  const [v,z]=vodoprovodnayaEndOwners;
  const a=new Survey("near"),b=new Survey("near");
  expect(v.place(a)?.observedServiceLeaves).toBe(2);
  expect(z.place(b)?.observedServiceLeaves).toBe(0);
  expect(tags(a).some(t=>t.endsWith(".servicePediment"))).toBe(true);
  expect(tags(b).some(t=>t.endsWith(".lightEave"))).toBe(true);
  expect(tags(a).every(t=>!t.includes("Driveway")&&!t.includes("Entrance"))).toBe(true);
 });
 it("concludes the 1681789 vector without shifting the original endpoints",()=>{
  expect(terminalFrontSidewalk.axis[0]).toEqual([429.953,320.077]);
  expect(terminalFrontSidewalk.axis.at(-1)).toEqual(brickFrontSidewalk.axis[0]);
  expect(terminalFrontSidewalk.nextOriginalPoint).toEqual(brickFrontSidewalk.axis[1]);
  const [a,b,c]=terminalFrontSidewalk.axis;
  expect(Math.hypot(a[0]-b[0],a[1]-b[1])+Math.hypot(b[0]-c[0],b[1]-c[1])).toBeCloseTo(107.9,0);
  for(const cell of Object.keys(terminalFrontWalkBounds)){
   const s=new Survey("near");
   drawTerminalFrontWalk(s,cell);
   expect(tags(s)).toEqual(["kondratovo.vodoprovodnaya.terminal-walk.1681789."+cell]);
   expect(Object.hasOwn(vodoprovodnayaEndFrontBounds,cell)).toBe(true);
  }
  const clean=new Survey("near");drawVodoprovodnayaEndFront(clean,undefined,false);
  expect(tags(clean).every(p=>p.includes(".terminal-walk."))).toBe(true);
 });
});