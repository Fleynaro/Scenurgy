import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeFourWestSide,sadovoeFourWestSideGeometry as g,sadovoeFourWestSideSource as r,sadovoeFourWestSideTiles as masked} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-four-west-side";

describe("the west entry sidewalk of Sadovoe no. 4",()=>{
 it("continues the real side road alongside three precise landing joins",()=>{
  expect(r.source["18976053"][0]?.tile).toBe("15/21491/9903");
  expect(Object.keys(g.pathsM).sort()).toEqual(["14224268","18382093","5919947"]);
  expect(g.maxConnectionGapM).toBe(0);
  expect(g.maxLandingGapM).toBe(0);expect(g.landingOverlapM2).toBe(0);
  expect(g.existingSurfaceOverlapM2).toBe(0);expect(g.footprintOverlapM2).toBe(0);expect(g.turfOverlapM2).toBe(0);
  expect(g.nearestWalkToRoadAxisM).toBeCloseTo(r.curb.eastOfAxis,3);expect(g.curbLengthM).toBeGreaterThan(55);
 });
 it("masks only the documented path mouths in the highlighted tile",()=>{
  const keys=Object.keys(g.pathsM);
  const road={id:"18976053",ref:127,kind:"road" as const,cls:"8"};
  const fragments=keys.map((id,i)=>({id,ref:181+i,kind:"walk" as const,cls:"10_pedestrian"}));
  const other={id:"5921381",ref:208,kind:"walk" as const,cls:"10_pedestrian"};
  const a={key:"15/21491/9903",available:true,sourceCount:5,buildings:[],streets:[road,...fragments,other]};
  const b={...a,key:"15/21490/9903"};
  const reviewed=masked([a,b]);
  expect(reviewed[0]?.streets).toEqual([road,other]);expect(reviewed[1]).toBe(b);
  expect(a.streets).toEqual([road,...fragments,other]);
 });
 it("renders both near cells once, while Far keeps sidewalk and tree masses without flower details",()=>{
  const n=new Survey("near"),f=new Survey("far"),p=drawSadovoeFourWestSide(n),q=drawSadovoeFourWestSide(f);
  expect(p.triangles).toBe(q.triangles);expect(p.sections).toBe(q.sections);
  expect(p.bins).toBe(2);expect(p.flowerBeds).toBe(2);expect(p.trees).toBe(4);
  expect(q.flowerBeds).toBe(0);expect(q.bins).toBe(0);
  expect(Object.keys(g.cells)).toEqual(["x3-z-3","x3-z-4"]);
  for(const [id,p] of Object.entries(g.cells))for(const kind of ["road","walk","turf"] as const)for(const [x,z] of p[kind].flat()){
    expect(x).toBeGreaterThanOrEqual(288);expect(x).toBeLessThan(384);
    expect(z).toBeGreaterThanOrEqual(id==="x3-z-3"?-288.00001:-384.00001);
    expect(z).toBeLessThanOrEqual(id==="x3-z-3"?-191.99999:-287.99999);
  }
 });
});
