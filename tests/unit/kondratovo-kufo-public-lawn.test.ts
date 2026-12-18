import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastResidentialGround,eastResidentialMetrics,eastResidentialSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential";
import evidence from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential/observed-park-lawn.json";
import {drawKufoninaPublicLawnPlants} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential/observed-park-lawn";

describe("Kufonina panoramic public lawn",()=>{
 it("fills local gaps without consuming original streets, lawns or court",()=>{
  expect(eastResidentialMetrics.photoLawnM2).toBeCloseTo(498.73,2);
  expect(eastResidentialMetrics.photoShrubMasses).toBe(evidence.observedShrubMasses.length);
  expect(eastResidentialMetrics.courtRubberM2).toBe(480.12);
  expect(eastResidentialMetrics.walkM2).toBe(858.742);
  expect(eastResidentialMetrics.greenM2).toBe(7990.105);
  expect(eastResidentialSource.route["10152302"].axis[1]).toEqual([1838.5123,1796.4511]);
  const parts=(cell:string)=>{const s=new Survey("near");drawEastResidentialGround(s,cell);
   return s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);};
  expect(parts("x18-z18").some(k=>k.endsWith(".observedLawn"))).toBe(true);
  expect(parts("x19-z18").some(k=>k.endsWith(".observedLawn"))).toBe(true);
  expect(parts("x20-z18").some(k=>k.endsWith(".observedLawn"))).toBe(false);
 });
 it("keeps procedural planting grounded, localized and cheaper in farther LODs",()=>{
  const counts=["near","mid","far"].map(l=>{
   const s=new Survey(l as "near"|"mid"|"far");drawKufoninaPublicLawnPlants(s,"x19-z18");
   const q=s.model({}).meshes;
   const ys=q.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1));
   expect(Math.min(...ys)).toBeCloseTo(-.041,5);
   expect(Math.max(...ys)).toBeLessThan(1.05);
   expect(ys.every(Number.isFinite)).toBe(true);
   return q.reduce((a,m)=>a+m.indices.length/3,0);
  });
  expect(counts).toEqual([800,600,400]);
 });
});
