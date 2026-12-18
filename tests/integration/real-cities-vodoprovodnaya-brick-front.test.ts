import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawVodoprovodnayaBrickFront,vodoprovodnayaBrickFrontBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-brick-front";
import {brickFourFrame,brickFourRoof,brickFourSource,drawBrickFour} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-brick-front/g1580375474";
import {podiumFrame,podiumSource,drawPodium} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-brick-front/g6342070266";
import {brickFrontSidewalk,brickFrontWalkBounds,drawBrickFrontWalk} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-brick-front/walk";
import {vodoprovodnayaWalkSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-frontage/walk";
const tags=(q:Survey)=>q.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
const highest=(s:Survey)=>Math.max(...s.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,k)=>k%3===1)));
const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("the two surveyed Vodoprovodnaya frontage owners",()=>{
 it("keeps the brick house's two original source parts and offers the estimated gabled silhouette, independently",()=>{
  expect(brickFourSource.id).toBe("1580375474");
  expect(brickFourSource.parts.map(p=>[p.id,p.heightM])).toEqual([["1580375684",6],["1562720915",9]]);
  const s=new Survey("near"),a=new Survey("near"),far=new Survey("far");
  expect(drawBrickFour(s,brickFourFrame.ownerCell)?.observedBays).toBeGreaterThan(10);
  drawBrickFour(a,brickFourFrame.ownerCell,false);
  drawBrickFour(far,brickFourFrame.ownerCell);
  expect(highest(s)).toBeCloseTo(brickFourRoof,4);
  expect(highest(a)).toBe(9);
  expect(highest(far)).toBeCloseTo(brickFourRoof,4);
  expect(tris(far)).toBeLessThan(tris(s));
  expect(tags(s).some(p=>p.endsWith(".crossBrickGable"))).toBe(true);
  for(const s1 of [s,a,far])for(const geo of s1.model().meshes)for(let k=0;k<geo.positions.length;k+=3){
   expect(geo.positions[k]).toBeGreaterThanOrEqual(brickFourFrame.ext[0]-.0002);
   expect(geo.positions[k]).toBeLessThanOrEqual(brickFourFrame.ext[2]+.0002);
   expect(geo.positions[k+2]).toBeGreaterThanOrEqual(brickFourFrame.ext[1]-.0002);
   expect(geo.positions[k+2]).toBeLessThanOrEqual(brickFourFrame.ext[3]+.0002);
  }
 });
 it("places the source podium once and does not add unobserved entrances or Far near-scale bays",()=>{
  expect(podiumSource.parts[0]!.fragments).toHaveLength(2);
  expect(podiumSource.parts[0]!.fragments.flatMap(p=>p.polygons)).toHaveLength(3);
  const a=new Survey("near"),b=new Survey("far");
  expect(drawPodium(a,podiumFrame.ownerCell)?.publicGlazedBays).toBeGreaterThan(6);
  expect(drawPodium(b,podiumFrame.ownerCell)?.publicGlazedBays).toBe(0);
  expect(highest(a)).toBe(3);
  expect(highest(b)).toBe(3);
  expect(tags(a).some(p=>p.endsWith(".continuousCoping"))).toBe(true);
  expect(tags(a).some(p=>p.includes("Entrance"))).toBe(false);
  expect(drawPodium(new Survey("near"),"x8-z4")).toBeUndefined();
 });
 it("reconnects one existing public axis exactly, with no second set of parts",()=>{
  expect(brickFrontSidewalk.id).toBe(vodoprovodnayaWalkSource.id);
  expect(brickFrontSidewalk.axis.at(-1)).toEqual(vodoprovodnayaWalkSource.axis[0]);
  expect(brickFrontSidewalk.nextOriginalPoint).toEqual(vodoprovodnayaWalkSource.axis[1]);
  const [a,b,c]=brickFrontSidewalk.axis;
  expect(Math.hypot(a[0]-b[0],a[1]-b[1])+Math.hypot(b[0]-c[0],b[1]-c[1])).toBeCloseTo(175.82,0);
  for(const cell of Object.keys(brickFrontWalkBounds)){
   const s=new Survey("near");
   drawBrickFrontWalk(s,cell);
   expect(tags(s)).toEqual(["kondratovo.vodoprovodnaya.brick-walk.1681789."+cell]);
   expect(Object.hasOwn(vodoprovodnayaBrickFrontBounds,cell)).toBe(true);
  }
  const clean=new Survey("near");drawVodoprovodnayaBrickFront(clean,undefined,false);
  expect(tags(clean).every(p=>p.includes(".brick-walk."))).toBe(true);
 });
});