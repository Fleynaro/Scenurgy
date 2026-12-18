import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeSixCourtWalk,sadovoeSixCourtWalkGeometry as g,sadovoeSixCourtWalkSource as r,sadovoeSixCourtWalkTiles} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-no-six-court-walk";

const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("the photographed no. 6 court sidewalk",()=>{
 it("continues the real lane and all four documented accessible path axes without overlaps",()=>{
  expect(r.source["18975890"].map(x=>x.tile)).toEqual(["15/21490/9903","15/21491/9903"]);
  expect(Object.keys(g.pathsM).sort()).toEqual(["14224272","1701738","18382097","5919951"]);
  expect(Object.values(g.pathsM).reduce((a,b)=>a+b,0)).toBeGreaterThan(32);
  expect(g.maxConnectionGapM).toBe(0);
  expect(g.existingSurfaceOverlapM2).toBe(0);
  expect(g.footprintOverlapM2).toBe(0);
  expect(g.nearestWalkToRoadAxisM).toBeCloseTo(r.curb.southOfAxis,5);
  expect(g.turfOverlapM2).toBe(0);
  expect(g.maxLandingGapM).toBe(0);
  expect(g.landingOverlapM2).toBe(0);
  expect(g.areasM2.turf).toBeGreaterThan(100);
  expect(g.curbLengthM).toBeGreaterThan(58);
 });
 it("separates parent surfaces from independently owned bins and trees at supported LOD",()=>{
  const n=new Survey("near"), m=new Survey("mid"), f=new Survey("far");
  const x=drawSadovoeSixCourtWalk(n),y=drawSadovoeSixCourtWalk(m),z=drawSadovoeSixCourtWalk(f);
  expect(x.triangles).toBe(z.triangles);expect(x.sections).toBe(y.sections);
  expect(x.bins).toBe(4);expect(z.bins).toBe(0);expect(x.trees).toBe(4);
  expect(tris(n)).toBeGreaterThan(tris(m));expect(tris(m)).toBeGreaterThan(tris(f));
  expect(drawSadovoeSixCourtWalk(new Survey("near"),"x1-z-4").triangles).toBe(0);
 });
 it("masks only the four archive walk surfaces while preserving their records and road",()=>{
  const keys=Object.keys(g.pathsM);
  const road={id:"18975890",ref:132,kind:"road" as const,cls:"8"};
  const fragments=keys.map((id,i)=>({id,ref:181+i,kind:"walk" as const,cls:"10_pedestrian"}));
  const other={id:"10071000",ref:185,kind:"walk" as const,cls:"10_pedestrian"};
  const a={key:"15/21491/9903",available:true,sourceCount:6,buildings:[],streets:[road,...fragments,other]};
  const b={...a,key:"15/21490/9903"};
  const reviewed=sadovoeSixCourtWalkTiles([a,b]);
  expect(reviewed[0]?.streets).toEqual([road,other]);
  expect(reviewed[1]).toBe(b);
  expect(a.streets).toEqual([road,...fragments,other]);
 });
 it("does not duplicate trimmed asphalt or walkway in adjacent gameplay cells",()=>{
  expect(Object.keys(g.cells)).toEqual(["x2-z-4","x3-z-4"]);
  for(const [cell,piece] of Object.entries(g.cells)){
   const x=Number(cell[1]);
   for(const kind of ["road","walk","turf"] as const)for(const [a,b] of piece[kind].flat()){
    expect(a).toBeGreaterThanOrEqual(x*96-.00001);expect(a).toBeLessThanOrEqual((x+1)*96+.00001);
    expect(b).toBeGreaterThanOrEqual(-384);expect(b).toBeLessThanOrEqual(-288);
   }
  }
 });
});
