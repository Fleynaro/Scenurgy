import {describe,expect,it} from "vitest";
import {drawSouthCentralMemorial,scMemorialEvidence,scMemorialCard} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/public-memorial";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
const components=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
describe("SC civic square | two mapped records, one fixed exterior",()=>{
 it("centres the central shaft on the second archival point and the front slab on the first",()=>{
  const s=new Survey("near");drawSouthCentralMemorial(s,scMemorialEvidence.cell);
  const geom=(suffix:string)=>{const XYZ:number[][]=[];for(const m of s.model().meshes){for(const r of m.surfaces??[]){if(!r.part.endsWith("."+suffix))continue;for(let j=r.firstIndex;j<r.firstIndex+r.indexCount;j++){const k=m.indices[j]!*3;XYZ.push(Array.from(m.positions.slice(k,k+3)));}}}return XYZ;};
  const bounds=(ps:number[][])=>[0,1,2].map(j=>{const vals=ps.map(p=>p[j]!);return [Math.min(...vals),Math.max(...vals)];});
  const shaft=bounds(geom("shaft"));const [cx,cz]=[0,2].map(j=>(shaft[j]![1]!+shaft[j]![0]!)/2);
  expect(cx).toBeCloseTo(20.01,2);expect(cz).toBeCloseTo(-166.13,2);
  const slab=bounds(geom("slopeFoot")),front=scMemorialEvidence.mapped[0].metres;expect(front[0]).toBeGreaterThan(slab[0]![0]!);expect(front[0]).toBeLessThan(slab[0]![1]!);expect(front[1]).toBeGreaterThan(slab[2]![0]!);expect(front[1]).toBeLessThan(slab[2]![1]!);
  expect(bounds(geom("star.surface"))[1]![1]).toBeCloseTo(scMemorialEvidence.heightM,3);
  expect(new Set(components(s).filter(id=>id.endsWith(".front"))).size).toBe(22);expect(scMemorialEvidence.streetStations.length).toBe(4);
 });
 it("does not copy either marker into neighbour cells, drop the silhouette at Far or invent a second statue or inscriptions",()=>{
  const a=new Survey("near"),b=new Survey("far");drawSouthCentralMemorial(a,"x0-z-3");expect(a.model().meshes).toHaveLength(0);
  drawSouthCentralMemorial(b);const comps=components(b);expect(comps.some(id=>id.endsWith(".shaft"))).toBe(true);expect(comps.some(id=>id.endsWith(".outer.stone"))).toBe(true);expect(comps.some(id=>id.endsWith(".front")||id.includes("inscription"))).toBe(false);
  expect(scMemorialCard.id).toBe("perm-kondratovo-sc-square-3319938995");
 });
});
