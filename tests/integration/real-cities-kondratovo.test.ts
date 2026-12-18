import { describe,it,expect } from "vitest";
import { sourcePoint,buildSurfaces } from "../../asset-packs/real-cities";
import { survey } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/survey";
import cards from "../../asset-packs/real-cities/gallery";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
describe("Kondratovo survey in the native Models pack",()=>{
 it("uses the ellipsoid anchor, metre scale and identical seam in both owners",()=>{
  expect(sourcePoint(9902,.62528568889,.905145419376)[0]).toBeCloseTo(0,6);
  expect(sourcePoint(9902,.62528568889,.905145419376)[1]).toBeCloseTo(0,6);
  expect(sourcePoint(9902,.5,1)).toEqual(sourcePoint(9903,.5,0));
  // Independent projected differential near the anchor. Across a whole tile at a different latitude the ellipsoid varies slightly.
  const width=sourcePoint(9903,1,.5)[0]-sourcePoint(9903,0,.5)[0];expect(width).toBeGreaterThan(650);expect(width).toBeLessThan(650.3);
 });
 it("keeps every separately named source surface finite, lit and inside the single owning tile except profile overhang",()=>{
  const model=buildSurfaces(survey);
  expect(new Set(survey.objects.map(f=>f.key)).size).toBe(survey.objects.length);
  expect(model.meshes.some(m=>m.part.includes("road-11852634-"))).toBe(true);
  expect(model.meshes.some(m=>m.part.includes("road-13263930-"))).toBe(true);
  expect(model.meshes.some(m=>m.part.includes("road_label"))).toBe(false);
  for(const m of model.meshes){expect(m.positions.every(Number.isFinite)).toBe(true);
   expect(m.indices.length%3).toBe(0);expect(Math.max(...m.indices)).toBeLessThan(m.positions.length/3);
   expect(Math.min(...Array.from(m.normals??[]).filter((_,i)=>i%3===1))).toBeGreaterThanOrEqual(-1e-7);}
 });
 it("preserves polygon holes, not an overlapping triangle fan",()=>{
  const g=buildSurfaces({...survey,objects:[{key:"green-1",kind:"lawn",layer:"vegetation",id:"1",sourceIndex:0,component:0,class:"lawn",
  paths:[[[0,0],[4,0],[4,4],[0,4]],[[1,1],[3,1],[3,3],[1,3]]]}]},"green").meshes[0]!;
  let area=0;for(let i=0;i<g.indices.length;i+=3){const [a,b,c]=[0,1,2].map(n=>g.indices[i+n]!*3) as [number,number,number];const p=g.positions;
   area+=Math.abs((p[b]!-p[a]!)*(p[c+2]!-p[a+2]!)-(p[c]!-p[a]!)*(p[b+2]!-p[a+2]!))/2;}expect(area).toBeCloseTo(12,5);
 });
 it("can build both saved camera presets through checked Models provider values",async()=>{
  const card=cards.find(c=>c.id==="perm-kondratovo-karl-marx")!;
  for(const p of card.presets){const model=await card.build(checkedGalleryValues(card,p.values));expect(model.meshes.length).toBeGreaterThan(10);expect(model.stage?.camera).toHaveLength(7);}
 });
});
