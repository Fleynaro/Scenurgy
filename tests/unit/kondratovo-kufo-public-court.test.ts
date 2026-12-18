import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastResidentialGround,eastResidentialMetrics,eastResidentialSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential";
import evidence from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential/observed-court-source.json";
import {drawObservedPublicCourt} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential/observed-court";

describe("Kufonina public park reference pass",()=>{
 it("ties the inferred park furnishing to the preserved source walk network",()=>{
  expect(eastResidentialMetrics.courtRubberM2).toBeGreaterThan(375);
  expect(eastResidentialMetrics.courtApparatus).toBe(8);
  expect(eastResidentialSource.route["1780877"]?.axis).toEqual([
   [1836.2818,1817.3898],[1838.5123,1796.4511],[1841.3781,1773.9262]
  ]);
  expect(evidence.fixtures.filter(q=>q.type==="bench")).toHaveLength(2);
  expect(evidence.stations).toHaveLength(3);
  const s=new Survey("near");drawEastResidentialGround(s,"x19-z18");
  const p=s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
  expect(p.some(k=>k.endsWith(".rubber"))).toBe(true);
  expect(p.some(k=>k.endsWith(".walk"))).toBe(true);
  expect(p.some(k=>k.endsWith(".swing.seat"))).toBe(true);
 });
 it("keeps all separate furniture grounded and loaded only by its game cell",()=>{
  const counts=["near","mid","far"].map(l=>{
   const s=new Survey(l as "near"|"mid"|"far");drawObservedPublicCourt(s,"x19-z18");
   const q=s.model({}).meshes;const points=q.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1));
   expect(Math.min(...points)).toBeGreaterThanOrEqual(.005);
   expect(Math.min(...points)).toBeLessThanOrEqual(.0261);
   expect(Math.max(...points)).toBeLessThan(2.42);
   expect(points.every(Number.isFinite)).toBe(true);
   return q.reduce((a,m)=>a+m.indices.length/3,0);
  });
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  const s=new Survey("near");drawObservedPublicCourt(s,"x18-z18");
  expect(s.model({}).meshes).toHaveLength(0);
 });
});
