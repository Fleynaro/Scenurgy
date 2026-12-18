import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeSmallPlayCourt,sadovoeSmallPlayCourtBounds,sadovoeSmallPlayCourtSource as a,sadovoeSmallPlayCourtGeometry as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-small-play-court";
const tri=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("the Sadovoe playground in front of the north school fence",()=>{
 it("restores three archive footway records but no closed school connections",()=>{
  expect(a.paths).toEqual(["17941813","10275015","5919939"]);
  expect(a.existingSouthBoundary.index).toBe(944);
  expect(g.chainLengthM).toBeGreaterThan(65);
  expect(g.overlapPriorPavedM2).toBe(0);
  expect(g.insideSchoolAreaM2).toBe(0);
  expect(g.shopCarsOrPeople).toBe(0);
  expect(g.areaM2.lawn).toBeGreaterThan(370);
  expect(g.areaM2.gravel).toBeGreaterThan(240);
 });
 it("places five photographed structures only in their actual ownership cells",()=>{
  const n=new Survey("near"),m=new Survey("mid"),f=new Survey("far"),o=new Survey("near");
  const x=drawSadovoeSmallPlayCourt(n),y=drawSadovoeSmallPlayCourt(m),z=drawSadovoeSmallPlayCourt(f),k=drawSadovoeSmallPlayCourt(o,undefined,false);
  expect(x.fixtures).toBe(5);expect(y.fixtures).toBe(5);expect(x.rails).toBe(6);
  expect(z.fixtures).toBe(0);expect(k.rails).toBe(0);
  expect(x.surfaceTriangles).toBe(z.surfaceTriangles);
  expect(tri(n)).toBeGreaterThan(tri(m));expect(tri(m)).toBeGreaterThan(tri(f));
  expect(drawSadovoeSmallPlayCourt(new Survey("near"),"x0-z-3").fixtures).toBe(2);
  expect(drawSadovoeSmallPlayCourt(new Survey("near"),"x1-z-3").fixtures).toBe(3);
  expect(drawSadovoeSmallPlayCourt(new Survey("near"),"x0-z-2").fixtures).toBe(0);
 });
 it("splits surface vertices at the existing 96 m cell edge",()=>{
  expect(Object.keys(sadovoeSmallPlayCourtBounds).sort()).toEqual(["x0-z-3","x1-z-3"]);
  for(const [cell,data] of Object.entries(g.cells)){
   const [,x,z]=cell.match(/^x(-?\d+)-z(-?\d+)$/)!;
   for(const l of Object.values(data))for(const [a,b] of l.flat()){
    expect(a).toBeGreaterThanOrEqual(+x!*96-.0001);expect(a).toBeLessThanOrEqual(+x!*96+96.0001);
    expect(b).toBeGreaterThanOrEqual(+z!*96-.0001);expect(b).toBeLessThanOrEqual(+z!*96+96.0001);
   }
  }
 });
});