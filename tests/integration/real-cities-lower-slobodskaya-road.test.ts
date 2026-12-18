import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawLowerSlobodskayaRoad,lowerSlobodskayaRoadBounds as bounds,lowerSlobodskayaRoadGeometry as g,lowerSlobodskayaRoadSource as raw} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-road";
const tags=(q:Survey)=>q.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
describe("physical lower Slobodskaya, not an unrestricted private route",()=>{
 it("ties the two original source axes into both existing pavement caps without duplicate asphalt",()=>{
  expect(raw.baselineWestCut).toEqual([440.17,161.74]);
  expect(g.northJunction).toEqual([426.77882,324.20294]);
  expect(g.southJunction).toEqual([482.95788,167.594838]);
  expect(g.signedStreetLengthM).toBeCloseTo(168.612,2);
  expect(g.connectorLengthM).toBeCloseTo(43.2,0);
  expect(g.overlapWithOlderRoadsM2).toBe(0);
  expect(g.eastConnectorBeyondSourceJunctionM).toBe(0);
  expect(g.solidAreaM2).toBeGreaterThan(1100);
  expect(g.paintAreaM2).toBeGreaterThan(1.5);
 });
 it("places the source 633 gate across the documented axis, without opening it at Far",()=>{
  expect(raw.gate.originallyClosed).toBe(true);
  expect(g.gateCrossing).toEqual([456.950569,275.144894]);
  expect(raw.gate.index).toBe(633);
  const a=new Survey("near"),f=new Survey("far");
  expect(drawLowerSlobodskayaRoad(a,"x4-z2").observedClosedGate).toBe(true);
  expect(drawLowerSlobodskayaRoad(f,"x4-z2").observedClosedGate).toBe(true);
  expect(tags(a).some(t=>t.includes(".observedClosedGate633.crossBrace"))).toBe(true);
  expect(tags(f).some(t=>t.includes(".observedClosedGate633.crossBrace"))).toBe(false);
  expect(tags(f).some(t=>t.includes(".observedClosedGate633.rail"))).toBe(true);
 });
 it("clips every paved triangle to one exact stream cell",()=>{
  for(const [cell,k] of Object.entries(g.populatedCells)){
   expect(Object.hasOwn(bounds,cell)).toBe(true);
   const m=cell.match(/^x(-?\d+)-z(-?\d+)$/)!;const e=+m[1]!*96,n=+m[2]!*96;
   expect(k.road.length).toBeGreaterThan(0);
   for(const [x,z] of k.road.flat()){
    expect(x).toBeGreaterThanOrEqual(e-.0001);expect(x).toBeLessThanOrEqual(e+96.0001);
    expect(z).toBeGreaterThanOrEqual(n-.0001);expect(z).toBeLessThanOrEqual(n+96.0001);
   }
  }
 });
});