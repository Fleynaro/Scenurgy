import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeOneNorthGarden,sadovoeOneNorthGardenGeometry as g,sadovoeOneNorthGardenSource as r,sadovoeOneNorthGardenTiles as mask} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-one-north-garden";

describe("three observed north entrances of the southeast Sadovoe no. 1",()=>{
 it("continues only the three mapped spurs to the original landing shapes",()=>{
  expect(r.pathDoors).toEqual({1703085:"2689874",5921299:"2689873",14225614:"2689872"});
  expect(Object.keys(g.pathsM).sort()).toEqual(["14225614","1703085","5921299"]);
  expect(g.maxConnectionGapM).toBe(0);expect(g.maxLandingGapM).toBe(0);expect(g.landingOverlapM2).toBe(0);
  expect(g.existingSurfaceOverlapM2).toBe(0);expect(g.footprintOverlapM2).toBe(0);
  expect(g.nearestWalkToRoadAxisM).toBeCloseTo(r.southCurbOffsetM,5);
  expect(g.curbLengthM).toBeGreaterThan(61);
 });
 it("keeps the original source roads unchanged and does not render their stale footway tails",()=>{
  const keys=Object.keys(g.pathsM);
  const road={id:"18978027",ref:126,kind:"road" as const,cls:"8"};
  const fragments=keys.map((id,i)=>({id,ref:165+i,kind:"walk" as const,cls:"10_pedestrian"}));
  const other={id:"18383425",ref:186,kind:"walk" as const,cls:"10_pedestrian"};
  const a={key:"15/21491/9903",available:true,sourceCount:5,buildings:[],streets:[road,...fragments,other]};
  const b={...a,key:"15/21490/9903"};
  const view=mask([a,b]);
  expect(view[0]?.streets).toEqual([road,other]);expect(view[1]).toBe(b);
  expect(a.streets).toEqual([road,...fragments,other]);
 });
 it("builds only two porches and exact game-cell ownership across detail levels",()=>{
  expect(Object.keys(g.cells)).toEqual(["x3-z-5","x4-z-5"]);
  const n=drawSadovoeOneNorthGarden(new Survey("near")),f=drawSadovoeOneNorthGarden(new Survey("far"));
  expect(n.porches).toBe(2);expect(f.porches).toBe(2);expect(n.gardenMasses).toBe(8);
  expect(n.pots).toBe(3);expect(f.pots).toBe(0);expect(f.triangles).toBe(n.triangles);
  expect(drawSadovoeOneNorthGarden(new Survey("near"),"x4-z-5").porches).toBe(0);
  expect(drawSadovoeOneNorthGarden(new Survey("near"),"x3-z-4").triangles).toBe(0);
 });
});
