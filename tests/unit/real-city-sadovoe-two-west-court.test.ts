import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {houseTwoRedBaseEast as house} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/two-red-base-east";
import {sadovoeTwoCourtDoors as doors,sadovoeTwoCourtStations as stations} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/two-red-west-court";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/two-red-base-east.json";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";

const placed=(lod:"near"|"mid"|"far",mode:"panorama"|"archive"="panorama")=>{
 const s=new Survey(lod),facts=house.place(s,mode);
 return {facts,model:s.model()};
};
const surfaces=(model:ReturnType<Survey["model"]>,match:RegExp)=>
 model.meshes.flatMap(m=>(m.surfaces??[]).filter(s=>match.test(s.part)).map(s=>({m,s})));
const tri=(model:ReturnType<Survey["model"]>)=>model.meshes.reduce((sum,m)=>sum+m.indices.length/3,0);
describe("Sadovoe number two photographed west courtyard",()=>{
 it("takes the three new entrances from different surveyed edges and positions",()=>{
  expect(new Set(stations).size).toBe(8);
  const pt=(p:number[])=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!);
  const near=placed("near");
  expect(near.facts.anchoredDoors).toBe(8);
  expect(near.facts.archiveRoofMaxM).toBe(15);
  expect(near.facts.renderedRoofMaxM).toBe(15);
  for(const [id,d] of Object.entries(doors)){
   const src=source.doors.find(q=>String(q.source[2])===id)!;
   const [e,n]=pt(src.point);
   const shapes=surfaces(near.model,new RegExp("entry\\."+id+"\\.witnessedCourt\\.leaf$"));
   expect(src.edge).toBe(d.edge);
   expect(shapes).toHaveLength(1);
   const {m,s}=shapes[0]!;
   const off=s.firstIndex??0;
   const pts=Array.from(m.indices.slice(off,off+s.indexCount)).map(j=>[m.positions[3*j]!,m.positions[3*j+2]!]);
   const bounds=(axis:number)=>(Math.min(...pts.map(p=>p[axis]!))+Math.max(...pts.map(p=>p[axis]!)))/2;
   const a=pt(source.parts[0]!.rings[0]![d.edge]!),b=pt(source.parts[0]!.rings[0]![d.edge+1]!);
   const length=Math.hypot(b[0]-a[0],b[1]-a[1]),tx=(b[0]-a[0])/length,tz=(b[1]-a[1])/length;
   // An archive map pin can be inside the wall. Keep its exact tangent
   // position; the leaf rests at the first drawable exterior depth.
   expect(Math.abs((bounds(0)-e)*tx+(bounds(1)-n)*tz)).toBeLessThan(.011);
   expect(Math.abs(-(bounds(0)-a[0])*tz+(bounds(1)-a[1])*tx-Math.max(.090,d.depth+.007))).toBeLessThan(.003);
  }
 });
 it("keeps the previous south/east fronts and simplifies west loggias without dropping the entrances",()=>{
  const models=["near","mid","far"].map(l=>placed(l as "near"|"mid"|"far").model);
  for(const m of models){
   expect(surfaces(m,/entry.2063138.witnessedCourt.visor/)).toHaveLength(1);
   expect(surfaces(m,/eastSurveyBank/).length).toBeGreaterThan(15);
   expect(surfaces(m,/westCourtGallery/).length).toBeGreaterThan(18);
  }
  expect(tri(models[0]!)).toBeGreaterThan(tri(models[1]!));
  expect(tri(models[1]!)).toBeGreaterThan(tri(models[2]!));
  expect(tri(models[2]!)).toBeLessThan(4600);
  expect(surfaces(models[0]!,/westCourtRoofRail/).length).toBeGreaterThan(50);
  expect(surfaces(models[2]!,/westCourtRoofRail/)).toHaveLength(0);
 });
 it("preserves source mode and builds the same asset in the separate Models card",async()=>{
  const archive=placed("near","archive");
  expect(archive.facts.sourceDoorAnchors).toBe(8);
  expect(surfaces(archive.model,/westCourtGallery|witnessedCourt/)).toHaveLength(0);
  const card=await house.card.build({lod:"near"});
  expect(card.facts?.panoramaCourtEntries).toBe(3);
  expect(card.facts?.sourceGroup).toBe(source.group);
  expect(surfaces(card,/westCourtGallery/).length).toBe(surfaces(placed("near").model,/westCourtGallery/).length);
 });
});
