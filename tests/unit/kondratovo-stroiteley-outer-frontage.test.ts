import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,northwestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {outerStroiteleyFrontage,paintOuterStroiteleyMosaic} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/stroiteley-outer-frontage";
import {drawOuterStroiteleyGround,outerStroiteleyGroundEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/stroiteley-outer-frontage/ground";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
const area=([a,b,c]:number[][])=>Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))/2;
const surfaces=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
describe("No.9 western frontage and signed public courtyard edges",()=>{
 it("binds the confirmed gable and entrances to their distinct signed walls without changing the source roof",()=>{
  const id=outerStroiteleyFrontage.id,b=northwestHousing[id]!;
  expect(b.owner).toBe("x10-z14");
  expect(Array.from(new Set(b.tops.map(t=>t[0]))).sort()).toEqual([27,36,48]);
  for(const [k,list] of Object.entries(outerStroiteleyFrontage.entries)){
   const i=+k,[lo,_hi,x,z,X,Z]=b.walls[i]!;
   expect(lo).toBe(0);
   const length=Math.hypot(X!-x!,Z!-z!);
   for(const e of list){
    const relX=x!+(X!-x!)*e.u/length,relZ=z!+(Z!-z!)*e.u/length;
    expect(Math.hypot(relX-e.p[0]!,relZ-e.p[1]!)).toBeLessThan(.093);
   }
  }
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),w=b.walls[15]!;
   expect(paintOuterStroiteleyMosaic(s,id,15,[w[0]!,w[1]!,w[2]!,w[3]!,w[4]!,w[5]!],[0,0])).toBe(true);
   expect(surfaces(s).some(r=>r.part.endsWith(".mosaic"))).toBe(true);
   expect(surfaces(s).some(r=>r.part.includes("window"))).toBe(false);
  }
  const f=new Survey("near");drawNorthwestHousing(f,b.owner);
  const ts=surfaces(f);
  expect(ts.filter(r=>r.part.includes(".b"+id+".face")&&r.part.endsWith(".pad"))).toHaveLength(3);
  expect(ts.some(r=>r.part.endsWith(".b"+id+".roof"))).toBe(true);
 });
 it("adds only the missed area of the exact 54.69 m path; lawns do not duplicate another streamed owner",()=>{
  expect(g.cell).toBe("x10-z14");
  expect(g.lengthM).toBe(54.69);
  expect(g.reusedWalkArea).toBeGreaterThan(1.7);
  expect(g.walk.reduce((s,t)=>s+area(t),0)+g.reusedWalkArea).toBeCloseTo(g.sourceWalkArea,1);
  expect(Object.keys(g.lawns)).toEqual(["1701900","1884185"]);
  const s=new Survey("near");expect(drawOuterStroiteleyGround(s,"x9-z14")).toBe(0);
  expect(drawOuterStroiteleyGround(s,g.cell)).toBeGreaterThan(15);
  const stream=new Survey("near");drawNorthwestPublicBranches(stream,g.cell);
  expect(surfaces(stream).filter(r=>r.part.includes(".stroiteley.outer.ground."))).toHaveLength(3);
 });
});
