import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestRoofRevisit,northwestRoofRevisitByGroup,northwestRoofRevisitCards,northwestRoofRevisitIds}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-northwest-roof-revisit";
import sixtyFour from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/nw-sixty-four-blue-gable.json";
import eighteen from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/nw-eighteen-green-ridge.json";
import thirteenA from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/nw-thirteen-a-red-hip.json";

type Mode="archive"|"panorama";
type Model=ReturnType<Survey["model"]>;
type XYZ=readonly [number,number,number];
const sources=[sixtyFour,eighteen,thirteenA], lods=["near","mid","far"] as const;
const points=(model:Model,match:(s:string)=>boolean):XYZ[]=>model.meshes.flatMap(m=>
 (m.surfaces??[]).filter(s=>match(s.part)).flatMap(s=>Array.from({length:s.indexCount},(_,i)=>{
    const n=m.indices[s.firstIndex+i]!*3;
    return [m.positions[n]!,m.positions[n+1]!,m.positions[n+2]!] as const;
  })));
const max=(v:XYZ[])=>Math.max(...v.map(x=>x[1]));
const plan=(v:XYZ[])=>v.reduce((a,p,i)=>{if(i%3)return a;const q=v[i+1]!,r=v[i+2]!;
 return a+.5*Math.abs((q[0]-p[0])*(r[2]-p[2])-(r[0]-p[0])*(q[2]-p[2]));},0);

describe("northwest recaptured building witnesses",()=>{
 it("admits just the three matched groups and adds no screened sites or access",()=>{
  expect(northwestRoofRevisitIds).toEqual(sources.map(x=>x.group));
  expect(northwestRoofRevisitCards.map(c=>c.id)).toEqual(sources.map(x=>x.id));
  expect(northwestRoofRevisitByGroup["3786344570"]).toBeUndefined();
  expect(northwestRoofRevisitByGroup["1580488664"]).toBeUndefined();
  expect(northwestRoofRevisitByGroup["1580486064"]).toBeUndefined();
  expect(northwestRoofRevisitByGroup["1580480064"]).toBeUndefined();
  for(const lod of lods){
   const d=new Survey(lod);
   expect(drawNorthwestRoofRevisit(d)).toEqual({northwestRoofBuildings:3,northwestRoofSourceVolumes:4,
     northwestRoofObservations:6,northwestRoofDoors:0});
   expect(d.model().meshes.every(m=>m.positions.every(Number.isFinite))).toBe(true);
  }
 });
 it("preserves the archived footprint, elevation of №64 and original unknown heights",()=>{
  for(const [i,s] of sources.entries())for(const lod of lods){
   const id="kondratovo."+s.group+"."+s.parts[0]!.id;
   const card=northwestRoofRevisitByGroup[s.group]!.card,build=(heightMode:Mode)=>card.build({lod,heightMode});
   const a=build("archive"),b=build("panorama"),original=points(a,x=>x===id+(i===0?".roof":".footprint")),refined=points(b,x=>x===id+".roof");
   expect(max(original)).toBeCloseTo(i===0?6:.013,5);
   expect(max(refined)).toBeCloseTo([5.58,7.72,8.15][i]!,5);
   expect(plan(refined)).toBeCloseTo(plan(original),3);
   if(i>0)expect(a.facts?.archiveHeightNote).toContain("unavailable");
  }
 });
 it("does not replace the distinct facades with the same reused painted stock",()=>{
  const cards=northwestRoofRevisitCards;
  expect(cards[0]!.build({lod:"near"}).meshes.map(m=>m.part)).toEqual(expect.arrayContaining(["realcity.darkBlue","realcity.warmBand"]));
  expect(cards[1]!.build({lod:"near"}).meshes.map(m=>m.part)).toContain("realcity.weatheredGreenRoof");
  expect(cards[2]!.build({lod:"near"}).meshes.map(m=>m.part)).toContain("realcity.terra");
 });
});
