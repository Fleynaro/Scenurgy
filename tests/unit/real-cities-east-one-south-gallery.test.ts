import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {houseEastOne} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/east-one";
import one from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/east-one.json";

const ids=[3,11,19,27] as const;
const modeDraw=(lod:LOD,mode:"panorama"|"archive"="panorama")=>{
 const survey=new Survey(lod),facts=houseEastOne.place(survey,mode),meshes=survey.model().meshes;
 return {meshes,facts,parts:meshes.flatMap(d=>(d.surfaces??[]).map(s=>s.part))};
};
type Scene=ReturnType<typeof modeDraw>;
function vertices(m:Scene,match:(part:string)=>boolean){
 return m.meshes.flatMap(d=>(d.surfaces??[]).filter(s=>match(s.part)).flatMap(s=>
   Array.from({length:s.indexCount},(_,i)=>{const j=d.indices[s.firstIndex+i]!*3;
     return [d.positions[j]!,d.positions[j+1]!,d.positions[j+2]!] as const;})));
}
const root="kondratovo.105867642.105867642.";
const footprint=one.parts[0]!.rings[0]!.map(p=>sourcePoint(one.anchorTile[1]!,p[0]!/one.units,p[1]!/one.units,one.anchorTile[0]!));
function outerDepth(e:number,p:readonly [number,number,number]){
 const a=footprint[e]!,b=footprint[(e+1)%footprint.length]!,t=[b[0]-a[0],b[1]-a[1]] as const, l=Math.hypot(...t);
 return ((p[2]-a[1])*t[0]-(p[0]-a[0])*t[1])/l;
}

describe("Kondratovo 105867642 public south court",()=>{
 it.each(["near","mid","far"] as const)("keeps four independent wide galleries and the 3 recessed connectors at %s",lod=>{
  const m=modeDraw(lod);
  expect(m.facts.facadeObservations).toBe(10);
  expect(new Set(ids.flatMap(i=>m.parts.filter(p=>lod==="far"?p.startsWith(root+"wall.0."+i+".southGalleryFar."):p.startsWith(root+"southGallery."+i+".course.")))).size).toBeGreaterThan(30);
  for(const id of ids){
   const parts=m.parts.filter(p=>lod==="far"?p.startsWith(root+"wall.0."+id+".southGalleryFar."):p.startsWith(root+"southGallery."+id+".course."));
   expect(parts.filter(p=>/\.apron(?:\.\d+)?$/.test(p))).toHaveLength(lod==="near"?42:lod==="mid"?18:6);
   const glazing=parts.filter(p=>lod==="far"?p.endsWith(".ribbon"):p.includes(".glass."));
   expect(glazing.length).toBeGreaterThanOrEqual(6);
   const orn=m.parts.filter(p=>p.startsWith(root+"southGallery."+id+".crownAngled."));
   expect(orn).toHaveLength(lod==="near"?8:0);
  }
  for(const i of [7,15,23])
   expect(m.parts.filter(p=>p.startsWith(root+"wall.0."+i+".southJointLight.")&&p.endsWith(".casing"))).toHaveLength(10);
 });
 it.each(["near","mid"] as const)("returns each projection to its host wall and the oriel piers to grade in %s",lod=>{
  const m=modeDraw(lod);
  for(const id of ids){
   const pre=root+"southGallery."+id+".", cl=vertices(m,p=>p.startsWith(pre+"course.")&&p.includes(".apron"));
   const dep=cl.map(p=>outerDepth(id,p));
   expect(Math.min(...dep)).toBeCloseTo(.006,4);
   expect(Math.max(...dep)).toBeGreaterThan(.78);
   expect(Math.max(...dep)).toBeLessThan(.93);
   expect(Math.min(...cl.map(p=>p[1]))).toBeCloseTo(3.04,4);
   for(const k of [0,1]){
    const piers=vertices(m,p=>p===pre+"centrePier."+k);
    const pd=piers.map(p=>outerDepth(id,p));
    expect(Math.abs(Math.min(...pd))).toBeLessThan(.00005);
    expect(Math.min(...piers.map(p=>p[1]))).toBe(0);
    expect(Math.max(...piers.map(p=>p[1]))).toBeCloseTo(6.01,4);
   }
  }
 });
 it.each(["near","mid","far"] as const)("retains archive shell and four existing entrances without new southern access in %s",lod=>{
  const a=modeDraw(lod,"archive"),b=modeDraw(lod);
  expect(a.facts.anchoredDoors).toBe(4);
  expect(a.facts.archiveRoofMaxM).toBe(15);
  expect(b.facts.renderedRoofMaxM).toBe(15);
  const old=vertices(a,p=>p===root+"roof"||p===root+"base"||p.includes(".entry."));
  expect(old).toEqual(vertices(b,p=>p===root+"roof"||p===root+"base"||p.includes(".entry.")));
  expect(b.parts.filter(s=>s.endsWith(".leaf")).sort()).toEqual(one.doors.map(d=>root+"wall.0."+d.edge+".entry."+d.source[2]+".leaf").sort());
  expect(b.parts.filter(s=>s.includes(".southGallery.")&&s.includes(".entry."))).toHaveLength(0);
 });
});
