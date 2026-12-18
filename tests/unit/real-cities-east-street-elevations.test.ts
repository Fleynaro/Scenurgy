import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {houseEastOne} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/east-one";
import one from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/east-one.json";
import {houseTwoRedBaseEast} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/two-red-base-east";
import two from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/two-red-base-east.json";
const cases=[{source:one,owner:houseEastOne},{source:two,owner:houseTwoRedBaseEast}];
const lods=["near","mid","far"] as const;
function draw(owner:typeof cases[number]["owner"],lod:typeof lods[number]){
 const d=new Survey(lod),f=owner.place(d),meshes=d.model().meshes,
   surfaces=meshes.flatMap(m=>(m.surfaces??[]).map(s=>String(s.part)));
 return {f,meshes,surfaces};
}
describe("Kondratovo SE: surveyed east and north facades",()=>{
 it.each(lods)("preserves every geographic foundation vertex and mapped entry on %s",lod=>{
  for(const {source,owner} of cases){
   const {f,meshes,surfaces}=draw(owner,lod);
   expect(f.anchoredDoors).toBe(source.doors.length);
   for(const door of source.doors)expect(surfaces.filter(s=>s.endsWith(".entry."+door.source[2]+".leaf"))).toHaveLength(1);
   expect(f.archiveRoofMaxM).toBe(f.renderedRoofMaxM);
   for(const volume of source.parts){
    const tag="kondratovo."+source.group+"."+volume.id+".base";
    const original=volume.rings.flatMap(r=>r.map(([x,z])=>sourcePoint(source.anchorTile[1]!,x!/source.units,z!/source.units,source.anchorTile[0]!)));
    let count=0;
    for(const mesh of meshes)for(const range of mesh.surfaces??[]){
     if(range.part!==tag)continue;count+=range.indexCount;
     for(let i=range.firstIndex;i<range.firstIndex+range.indexCount;i++){
      const v=mesh.indices[i]!*3;
      expect(mesh.positions[v+1]).toBe(0);
      expect(original.some(([x,z])=>Math.hypot(x-mesh.positions[v]!,z-mesh.positions[v+2]!)<.00008)).toBe(true);
     }
    }
    expect(count).toBe(volume.roof.length);
   }
  }
 });
 it.each(lods)("retains distinct middle balcony bays and north return while leaving #2's earlier exposures unchanged on %s",lod=>{
  const {meshes,surfaces}=draw(houseTwoRedBaseEast,lod);
  expect(meshes.find(m=>m.surfaces?.some(s=>String(s.part).endsWith(".wall.0.73.eastRedGroundCourse")))?.stock).toBe("plaster");
  for(const e of [73,80,84,86,90,92,96])expect(surfaces.filter(s=>s.includes(".wall.0."+e+".eastSurveyBank.")&&s.endsWith(".apron"))).toHaveLength(4);
  for(const e of [89,91,93,95])expect(surfaces.some(s=>s.includes(".wall.0."+e+".eastSurveyBank."))).toBe(false);
  for(const e of [105,107,111,115,116])expect(surfaces.some(s=>s.endsWith(".wall.0."+e+".warmRedLowerField"))).toBe(true);
  expect(surfaces.filter(s=>s.endsWith(".eastRedUpperPier"))).toHaveLength(5);
 });
 it.each(lods)("keeps #1's upper brick risers clear of galleries and its one porch exterior above the original mapped entry on %s",lod=>{
  const {meshes,surfaces}=draw(houseEastOne,lod);
  for(const e of [55,57,59,67,69,71])expect(surfaces.filter(s=>s.endsWith(".wall.0."+e+".onePaleInfill"))).toHaveLength(1);
  for(const e of [61,63,65])expect(surfaces.some(s=>s.startsWith("kondratovo.105867642.105867642.wall.0."+e+".")&&s.endsWith(".apron"))).toBe(false);
  const flash=surfaces.filter(s=>s.includes(".northFrontPorch."));
  expect(flash.filter(s=>s.endsWith(".gable"))).toHaveLength(1);
  expect(flash.filter(s=>s.includes(".slope."))).toHaveLength(2);
  expect(flash.filter(s=>s.includes(".leg."))).toHaveLength(2);
  for(const m of meshes)for(const s of m.surfaces??[]){
   if(String(s.part).endsWith(".northFrontPorch.frontBand"))for(let i=s.firstIndex;i<s.firstIndex+s.indexCount;i++)
     expect(m.positions[m.indices[i]!*3+1]).toBeGreaterThan(2.80);
  }
  expect(surfaces.filter(s=>s.endsWith(".entry.2689872.leaf"))).toHaveLength(1);
 });
 it("scales geometry down on distance without removing the identifying groups",async()=>{
  for(const {owner} of cases){
   const cards=await Promise.all(lods.map(lod=>owner.card.build({lod})));
   const triangles=cards.map(card=>Array.from(card.meshes).reduce<number>((sum,m)=>sum+m.indices.length/3,0));
   expect(triangles[0]).toBeGreaterThan(triangles[1]!);
   expect(triangles[1]).toBeGreaterThan(triangles[2]!);
   expect(triangles[2]).toBeLessThan(triangles[0]!*.62);
  }
 });
});
