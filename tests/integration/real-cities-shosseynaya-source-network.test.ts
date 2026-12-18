import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShosseynayaNetwork,shosseynayaNetworkBounds,shosseynayaNetworkEvidence as d} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/shosseynaya-public-network";
describe("Shosseynaya public graph",()=>{
 it("joins only archived public axes and reaches Stroiteley on foot",()=>{
  expect(d.paths.filter(x=>x.kind==="road").map(x=>x.id)).toEqual(["3497149","11855555","11853544"]);
  expect(d.paths.filter(x=>x.kind==="walk").map(x=>x.id)).toEqual(["5921273","5409942","1218613"]);
  expect(d.links.map(e=>e.gapM)).toEqual([0,0,0,0,0,0]);
  expect(d.links.filter(e=>e.b==="20180145")).toEqual([{a:"5921273",b:"20180145",gapM:0}]);
  expect(d.paths.reduce((n,x)=>n+x.lengthM,0)).toBeCloseTo(1266.49,2);
 });
 it("keeps all 169 triangles in exactly 17 streamed cells with no double area",()=>{
  const keys=Object.keys(shosseynayaNetworkBounds);
  expect(keys).toHaveLength(17);
  let emitted=0,area=0;
  const full=new Survey("far");
  expect(drawShosseynayaNetwork(full)).toBe(169);
  for(const key of keys){
   const cell=new Survey("near");emitted+=drawShosseynayaNetwork(cell,key);
   const [e0,n0,e1,n1]=shosseynayaNetworkBounds[key]!;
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
  expect(emitted).toBe(169);
  expect(Math.abs(area-d.roadAreaM2-d.walkAreaM2)).toBeLessThan(.45);
 });
});