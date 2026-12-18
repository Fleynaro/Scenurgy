import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northwestHousing,drawNorthwestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawWestShosseynayaTwoRoofPlans,westShosseynayaTwoRoofEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/shosseynaya-roof-pair";
const measure=(a:readonly number[])=>Math.abs((a[2]!-a[0]!)*(a[5]!-a[1]!)-(a[4]!-a[0]!)*(a[3]!-a[1]!))/2;
describe("two additional west Shosseynaya photo roof profiles",()=>{
 it("uses the original plan vertices and preserves their exact plan area at all LODs",()=>{
  for(const g of Object.values(westShosseynayaTwoRoofEvidence)){
   const h=northwestHousing[g.id]!,orig=h.plans.reduce((c,t)=>c+measure(t),0);
   expect(h.source).toContainEqual(["15/21491/9900",g.pageRow,g.pageRow===363?"1580367254":g.id,0]);
   const known=new Set(h.plans.flatMap(a=>[0,2,4].map(i=>a.slice(i,i+2).join(":"))));
   expect(g.ring.every(a=>known.has(a.join(":")))).toBe(true);
   for(const lod of ["near","mid","far"] as const){
    const s=new Survey(lod);
    expect(drawWestShosseynayaTwoRoofPlans(s,g.id,h.plans,[g.ring[0][0],g.ring[0][1]])).toBe(true);
    let coverage=0,peek=0;
    for(const m of s.model().meshes)for(const r of m.surfaces??[]){
     if(!r.part.endsWith(".roof"))continue;
     for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
      const xy:number[]=[];
      for(let j=0;j<3;j++){
       const p=m.indices[i+j]!*3;
       xy.push(m.positions[p]!,m.positions[p+2]!);peek=Math.max(peek,m.positions[p+1]!);
       expect(m.normals?.[p+1]).toBeGreaterThan(0);
      }
      coverage+=measure(xy);
     }
    }
    expect(coverage).toBeCloseTo(orig,3);
    expect(peek).toBeCloseTo(g.ridge,4);
   }
  }
 });
 it("keeps the measured 3m auxiliary cap separate from the observed hip roof, and adds no uncertain entrance",()=>{
  const {id}=westShosseynayaTwoRoofEvidence.hip,home=northwestHousing[id]!;
  const s=new Survey("near");drawNorthwestHousing(s,home.owner);
  const a=s.model().meshes.flatMap(b=>b.surfaces??[]).filter(f=>f.part.includes(".b"+id+"."));
  expect(a.some(r=>r.part.includes("archive.northwest")&&r.part.endsWith(".roof"))).toBe(true);
  expect(a.some(r=>r.part.includes("roof-pair")&&r.part.endsWith(".roof"))).toBe(true);
  expect(a.some(r=>r.part.includes("roof-pair")&&/entrance|door/i.test(r.part))).toBe(false);
 });
});
