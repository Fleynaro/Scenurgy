import {describe,expect,it} from "vitest";
import type {GalleryModel} from "@scenurgy/asset-sdk";
import {buildStreetDressing, type HeightMode} from "../../asset-packs/real-cities/perm/kondratovo/features";
import type {LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {houseFour} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-four";
import {fourRoofSurvey,sixRoofSurvey,sixARoofSurvey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/vertical-survey";

const five = {
 "karlmarx4.105887111.roof":[15,20.5],
 "karlmarx6.105897675.roof":[27,33],
 "karlmarx6.1580517614.roof":[27,32.5],
 "karlmarx6a.1580524314.roof":[27,33],
 "karlmarx6a.105877677.roof":[21,27],
} as const;
function samples(scene:GalleryModel,keep:(name:string)=>boolean,lockXZ=false) {
 const points = new Map<string,string[]>();
 for(const m of scene.meshes) for(const r of m.surfaces??[]) {
   if(!keep(r.part))continue;
   const out=points.get(r.part)??[];
   for(let k=r.firstIndex;k<r.firstIndex+r.indexCount;k++){
     const idx=3*m.indices[k]!;
     out.push([m.positions[idx]!,...(lockXZ?[]:[m.positions[idx+1]!]),m.positions[idx+2]!].join(","));
   }
   points.set(r.part,out);
 }
 return [...points].sort(([a],[b])=>a.localeCompare(b)).map(([name,out])=>[name,out.sort()] as const);
}
function roofs(scene:GalleryModel){
 const max=new Map<string,number>();
 for(const m of scene.meshes) for(const r of m.surfaces??[]) {
  if(!r.part.endsWith(".roof"))continue;
  for(let k=r.firstIndex;k<r.firstIndex+r.indexCount;k++)
   max.set(r.part,Math.max(max.get(r.part)??-Infinity,m.positions[3*m.indices[k]!+1]!));
 }
 return max;
}
describe("photo elevations are a distinct, audited geometry edition",()=>{
 it("requires geographically separate observations and tracks each source and visual altitude",()=>{
  const all=[...Object.values(fourRoofSurvey),...Object.values(sixRoofSurvey),...Object.values(sixARoofSurvey)];
  expect(all).toHaveLength(5);
  for(const r of all){
   expect(new Set(r.compared.map(s=>s.station)).size).toBeGreaterThan(1);
   expect(r.visualHeightM).toBeGreaterThan(r.workingRangeM[0]);
   expect(r.visualHeightM).toBeLessThan(r.workingRangeM[1]);
  }
 });
 for(const lod of ["near","mid","far"] as const satisfies readonly LOD[])it(lod+" raises only five confirmed roofs and preserves footprints/physical entrances",()=>{
  const archive=buildStreetDressing(lod,"archive");
  const pano=buildStreetDressing(lod);
  expect(pano.facts?.buildingHeightMode).toBe("panorama");
  expect(archive.facts?.buildingHeightMode).toBe("archive");
  expect(pano.facts?.photoRoofParts).toBe(5);
  const xy=(name:string)=>name.endsWith(".roof")||name.endsWith(".foundation");
  expect(samples(pano,xy,true)).toEqual(samples(archive,xy,true));
  const ground=(name:string)=>name.includes(".entrance.")||name.includes(".publicArc.");
  expect(samples(archive,ground).length).toBeGreaterThan(40);
  expect(samples(pano,ground)).toEqual(samples(archive,ground));
  const base=roofs(archive), visual=roofs(pano);
  expect(base.size).toBe(16);expect(visual.size).toBe(base.size);
  for(const [roof,sourceHeight] of base){
   const spec=five[roof as keyof typeof five];
   if(spec)expect(sourceHeight).toBe(spec[0]);
   expect(visual.get(roof)).toBe(spec?.[1]??sourceHeight);
  }
  for(const mode of ["archive","panorama"] as const satisfies readonly HeightMode[]){
   const model=houseFour.build({lod,heightMode:mode});
   const loggiaLevels=new Set((model.meshes.flatMap(m=>m.surfaces??[])).map(s=>s.part.match(/measuredLoggia\.[0-7]\.(\d+)\.masonry/)?.[1]).filter(x=>x!==undefined));
   expect([...loggiaLevels].sort()).toEqual(mode==="panorama"?["2","3","4","5"]:["1","2","3","4"]);
  }
 });
});
