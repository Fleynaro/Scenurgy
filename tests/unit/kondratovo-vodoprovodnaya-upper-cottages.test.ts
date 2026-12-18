import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northwestHousing,drawNorthwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawUpperVodoprovodnayaCottage,upperVodoprovodnayaCottages} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/vodoprovodnaya-upper-cottages";

const area=(a:readonly number[])=>Math.abs((a[2]!-a[0]!)*(a[5]!-a[1]!)-(a[4]!-a[0]!)*(a[3]!-a[1]!))/2;
describe("upper Vodoprovodnaya two observed cottage roofs",()=>{
 it("uses only the signed envelope, retains exact projected area and 6m apex at every LOD",()=>{
  for(const obs of upperVodoprovodnayaCottages){
   const g=northwestHousing[obs.id]!;
   expect(g.source).toEqual([["15/21491/9900",obs.row,obs.id,6]]);
   expect(g.owner).toBe("x4-z13");
   for(const lod of ["near","mid","far"] as const){
    const s=new Survey(lod);
    expect(drawUpperVodoprovodnayaCottage(s,obs.id,g,[0,0])).toBe(true);
    let coverage=0,apex=0,slopes=0,halfEdges=0;
    const footprint=new Set(g.walls.map(([_a,_b,x,z])=>x!.toFixed(3)+":"+z!.toFixed(3)));
    for(const m of s.model().meshes)for(const r of m.surfaces??[]){
     expect(r.part).not.toMatch(/window|door|entrance|gate/);
     if(r.part.includes(".gable"))halfEdges++;
     if(!r.part.includes(".slope"))continue;
     slopes++;
     for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
      const xy:number[]=[];
      for(let j=0;j<3;j++){
       const p=m.indices[i+j]!*3,x=m.positions[p]!,y=m.positions[p+1]!,z=m.positions[p+2]!;
       xy.push(x,z);apex=Math.max(apex,y);
       expect(m.normals?.[p+1]).toBeGreaterThan(0);
       if(y<5.99)expect(footprint).toContain(x.toFixed(3)+":"+z.toFixed(3));
      }
      coverage+=area(xy);
     }
    }
    expect(slopes).toBe(2);expect(halfEdges).toBe(2);expect(apex).toBe(6);
    expect(coverage).toBeCloseTo(g.tops.reduce((s,t)=>s+area(t.slice(1)),0),2);
   }
  }
 });
 it("keeps the unseen neighbor on its original path and hooks both owners into the streamed cell and their standalone cards",async()=>{
  const hidden="6798534104",s=new Survey("near");
  expect(drawUpperVodoprovodnayaCottage(s,hidden,northwestHousing[hidden]!,[0,0])).toBe(false);
  expect(s.model().meshes).toHaveLength(0);
  expect(drawNorthwestHousing(s,"x4-z13")).toBeGreaterThan(2);
  const surfaces=s.model().meshes.flatMap(m=>m.surfaces??[]);
  for(const {id} of upperVodoprovodnayaCottages){
   expect(surfaces.filter(r=>r.part.includes(".b"+id+".slope"))).toHaveLength(2);
   expect(surfaces.some(r=>r.part.includes(".b"+id+".roof"))).toBe(false);
   const card=northwestHousingCards.find(c=>c.id.endsWith(id));
   const built=await card?.build({lod:"near"});
   expect(built?.meshes.every(m=>m.positions.every(Number.isFinite))).toBe(true);
  }
 });
});
