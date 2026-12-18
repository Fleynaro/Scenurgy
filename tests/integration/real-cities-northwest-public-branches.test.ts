import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestPublicBranches,northwestPublicBranchesBounds,northwestPublicBranchesEvidence as d} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
describe("Northwest supplemental public graph",()=>{
 it("connects exactly 19 new source runs and excludes previous owners",()=>{
  expect(d.paths.filter(x=>x.kind==="road").map(x=>x.id)).toEqual(["8718334","12000225","16164318","20324949","20180145:east"]);
  expect(d.paths.filter(x=>x.kind==="walk")).toHaveLength(14);
  expect(d.links).toHaveLength(19);
  expect(d.links.every(e=>e.gapM<.17)).toBe(true);
  expect(d.paths.find(p=>p.id==="20180145:east")?.original.map(r=>r.index)).toEqual([185]);
  expect(d.paths.every(p=>p.axes.length===1)).toBe(true);
  expect(d.paths.reduce((n,x)=>n+x.lengthM,0)).toBeCloseTo(2374.394,2);
 });
 it("keeps all 305 triangles in exactly 17 streamed cells with no double area",()=>{
  const keys=Object.keys(northwestPublicBranchesBounds);
  expect(keys).toHaveLength(17);
  let emitted=0,area=0;
  const full=new Survey("far");
  expect(drawNorthwestPublicBranches(full)).toBe(305);
  for(const key of keys){
   const cell=new Survey("near");emitted+=drawNorthwestPublicBranches(cell,key);
   const [e0,n0,e1,n1]=northwestPublicBranchesBounds[key]!;
   for(const m of cell.model().meshes){
    const p=m.positions;
    for(let i=0;i<p.length;i+=3){
     expect(p[i]).toBeGreaterThanOrEqual(e0-.001);
     expect(p[i]).toBeLessThanOrEqual(e1+.001);
     expect(p[i+2]).toBeGreaterThanOrEqual(n0-.001);
     expect(p[i+2]).toBeLessThanOrEqual(n1+.001);
    }
    for(let i=0;i<m.indices.length;i+=3){
     const u=m.indices[i]!*3,v=m.indices[i+1]!*3,w=m.indices[i+2]!*3;
     area+=Math.abs((p[v]!-p[u]!)*(p[w+2]!-p[u+2]!)-(p[w]!-p[u]!)*(p[v+2]!-p[u+2]!))*.5;
    }
   }
  }
  expect(emitted).toBe(305);
  expect(Math.abs(area-d.roadAreaM2-d.walkAreaM2)).toBeLessThan(.6);
 });
});