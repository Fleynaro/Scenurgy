import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHouses,northwestHouseByGroup,northwestHouseCards,northwestHouseIds}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-northwest-houses";
import seventeen from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/nw-seventeen-siding.json";
import sevenA from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/nw-seven-a-crossed.json";
import seven from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/nw-seven-brick.json";

type XYZ=readonly [number,number,number];
const lods=["near","mid","far"] as const;
type Model=ReturnType<Survey["model"]>;
const contents=(m:Model,key:(p:string)=>boolean):XYZ[]=>m.meshes.flatMap(mesh=>
 (mesh.surfaces??[]).filter(s=>key(s.part)).flatMap(s=>Array.from({length:s.indexCount},(_,i)=>{
  const k=mesh.indices[s.firstIndex+i]!*3;return [mesh.positions[k]!,mesh.positions[k+1]!,mesh.positions[k+2]!] as const;
 })));
const floorArea=(v:XYZ[])=>v.reduce((a,p,i)=>{if(i%3)return a;const q=v[i+1]!,r=v[i+2]!;
  return a+Math.abs((q[0]-p[0])*(r[2]-p[2])-(r[0]-p[0])*(q[2]-p[2]))/2;},0);
const upper=(v:XYZ[])=>Math.max(...v.map(x=>x[1]));

describe("northwest Kondratovo independent facade views",()=>{
 it("does not conflate reused address labels or build screened neighbors",()=>{
  expect(northwestHouseIds).toEqual([seventeen.group,sevenA.group,seven.group]);
  expect(northwestHouseCards.map(c=>c.id)).toEqual([seventeen.id,sevenA.id,seven.id]);
  for(const id of ["1580487354","105887807","2048267370","6798526304","1580473324","3786344570"])
    expect(northwestHouseByGroup[id]).toBeUndefined();
  for(const lod of lods){
    const d=new Survey(lod);
    expect(drawNorthwestHouses(d)).toEqual({northwestHouses:3,northwestSourceVolumes:5,northwestObservations:7,northwestDoors:0});
    expect(d.model().meshes.every(m=>m.positions.every(Number.isFinite)&&m.normals?.every(Number.isFinite)===true)).toBe(true);
  }
 });
 it("keeps an unknown source height explicit instead of inventing a map height",()=>{
  for(const s of [seventeen,seven])for(const lod of lods){
   expect(s.parts.every(p=>p.height===0&&p.archiveHeightUnavailable)).toBe(true);
   const card=northwestHouseByGroup[s.group]!.card,archive=card.build({lod,heightMode:"archive"}),photo=card.build({lod});
   expect(archive.facts?.archiveHeightNote).toContain("unavailable");
   const flat=contents(archive,p=>p.endsWith(".footprint")),roofs=contents(archive,p=>p.endsWith(".roof"));
   expect(upper(flat)).toBeCloseTo(.013,4);
   expect(roofs).toHaveLength(0);
   const verified=contents(photo,p=>p.endsWith(".roof"));
   expect(upper(verified)).toBeCloseTo(s.group===seventeen.group?7.67:9.12,4);
   expect(floorArea(verified)).toBeCloseTo(floorArea(flat),3);
   expect(contents(photo,p=>p.includes(".entry."))).toHaveLength(0);
  }
 });
 it("covers the once-clipped gable/hip valleys only once, preserves the three original volumes",()=>{
  const MAIN="kondratovo.2048267090.2048267010",side="kondratovo.2048267090.6987490820";
  for(const lod of lods){
    const card=northwestHouseByGroup[sevenA.group]!.card,archive=card.build({lod,heightMode:"archive"}),photo=card.build({lod});
    const old=contents(archive,x=>x===MAIN+".roof"),actual=contents(photo,x=>x===MAIN+".roof");
    expect(upper(old)).toBe(6);
    expect(upper(actual)).toBeCloseTo(10.84,4);
    expect(floorArea(actual)).toBeCloseTo(floorArea(old),3);
    expect(upper(contents(photo,x=>x===side+".roof"))).toBeCloseTo(4.63,4);
    expect(upper(contents(archive,x=>x===side+".roof"))).toBe(3);
    expect(photo.facts?.sourceVolumes).toBe(3);
  }
 });
});
