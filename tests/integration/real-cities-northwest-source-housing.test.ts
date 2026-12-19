import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,drawNorthwestHousingOverview,northwestHousing,northwestHousingBounds,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
const triangles=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("northwestern originals",()=>{
 it("keeps all 712 original groups and 799 feature fragments, including missing heights",()=>{
  const owners=Object.entries(northwestHousing);
  expect(owners).toHaveLength(712);
  expect(owners.reduce((n,[,g])=>n+g.source.length,0)).toBe(799);
  expect(northwestHousingCards.map(c=>c.id)).toHaveLength(712);
  expect(new Set(northwestHousingCards.map(c=>c.id)).size).toBe(712);
  expect(owners.filter(([,g])=>!g.walls.length&&g.plans.length)).toHaveLength(20);
  expect(owners.every(([id])=>!id.startsWith("2168122")&&!id.startsWith("2169322"))).toBe(true);
 });
 it("gives each group exactly a single whole-object stream owner at every LOD",()=>{
  expect(Object.keys(northwestHousingBounds)).toHaveLength(100);
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   let ts=0,n=0;for(const cell of Object.keys(northwestHousingBounds)){const s=new Survey(lod);n+=drawNorthwestHousing(s,cell);ts+=triangles(s);}
   expect(n).toBe(712);expect(ts).toBeGreaterThan(3403);counts.push(ts);
   const full=new Survey(lod);drawNorthwestHousing(full);expect(triangles(full)).toBe(ts);
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  const plan=new Survey("far");expect(drawNorthwestHousingOverview(plan)).toBe(712);expect(triangles(plan)).toBe(2036);
  for(const m of plan.model().meshes)for(let i=1;i<m.positions.length;i+=3)expect(m.positions[i]).toBeLessThan(.035);
 },15_000);
});
