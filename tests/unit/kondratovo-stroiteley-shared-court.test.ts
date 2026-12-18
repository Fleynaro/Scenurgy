import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawStroiteleySharedCourt,stroiteleySharedCourtEvidence as d} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/stroiteley-shared-court";
import {drawStroiteleyObservedWoodSet,stroiteleyObservedWoodSet} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/stroiteley-shared-court/wood-play";
import {outerStroiteleyGroundEvidence as old} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/stroiteley-outer-frontage/ground";
const area=([a,b,c]:number[][])=>Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))/2;
const fs=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
describe("source-aligned Stroitieley west shared courtyards",()=>{
 it("continues two original walkers' paths in the correct cells without layering the previous hand-off",()=>{
  expect(d.pathProfiles["10509435"].centerline.at(-1)).toEqual(old.source[0]?.points?.at(-1));
  expect(d.pathProfiles["6474462"].centerline.at(-1)).toEqual(d.pathProfiles["10509435"].centerline[1]);
  expect(d.overlapWithExistingM2).toBeGreaterThan(.60);
  expect(d.pathProfiles["10509435"].lengthM+d.pathProfiles["6474462"].lengthM).toBeCloseTo(79.828,3);
  const summed=Object.values(d.cells).flatMap(cell=>Object.values(cell.footways)).flat().reduce((a,t)=>a+area(t),0);
  expect(summed).toBeCloseTo(d.retainedPavementM2,1);
  const s=new Survey("near");drawNorthwestPublicBranches(s,"x9-z14");
  expect(fs(s).some(p=>p.part.includes(".walk.10509435"))).toBe(true);
  expect(fs(s).some(p=>p.part.includes(".woodset"))).toBe(false);
  expect(drawStroiteleySharedCourt(s,"x10-z14")).toBeGreaterThan(10);
  expect(fs(s).some(p=>p.part.includes(".lawn.1884193"))).toBe(true);
 });
 it("places only two photo-supported fixed play structures in one cell and limits lower LODs",()=>{
  const s=new Survey("near"),f=new Survey("far"),q=stroiteleyObservedWoodSet;
  expect(q.refs).toContain(1788411686);
  expect(drawStroiteleyObservedWoodSet(s,"x9-z14")).toBe(0);
  expect(drawStroiteleyObservedWoodSet(s,q.owner)).toBe(2);
  expect(drawStroiteleyObservedWoodSet(f,q.owner)).toBe(2);
  expect(fs(s).some(p=>p.part.includes("blueMoldedSeat"))).toBe(true);
  expect(fs(s).some(p=>p.part.includes("inclinedWoodStringer"))).toBe(true);
  expect(fs(f).some(p=>p.part.includes("swingMetalHanger"))).toBe(false);
  expect(fs(s).reduce((a,r)=>a+r.indexCount,0)).toBeLessThan(4000);
 });
});
