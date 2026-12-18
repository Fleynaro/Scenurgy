import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {northPublicHallOneA} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/north-one-a-public-hall";
import {hallEave,hallRidge} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/north-one-a-hip";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/north-one-a-public-hall.json";
const id="kondratovo.57228590.105857501.publicRoof.";
const lods=["near","mid","far"] as const;
describe("Kondratovo public frontage 1A",()=>{
 it("keeps both archive rings, distinct 6 and 4 m source caps, and no new access point",()=>{
  for(const lod of lods)for(const mode of ["panorama","archive"] as const){
   const d=new Survey(lod),f=northPublicHallOneA.place(d,mode),m=d.model();
   expect([f.sourceVolumes,f.anchoredDoors,f.archiveRoofMaxM,f.renderedRoofMaxM]).toEqual([2,0,6,mode==="archive"?6:hallRidge]);
   expect(m.meshes.flatMap(k=>k.surfaces??[]).some(k=>k.part.includes(".entry."))).toBe(false);
   for(const body of source.parts){
    const fromSource=new Set(body.rings.flat().map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!))
      .map(x=>x.map(Math.fround).join(":")));
    const got=new Set<string>(),h=mode==="panorama"&&body.id==="105857501"?hallEave:body.height;
    for(const a of m.meshes)for(const s of a.surfaces??[])if(s.part==="kondratovo.57228590."+body.id+".roof")
     for(const i of a.indices.slice(s.firstIndex,s.firstIndex+s.indexCount)){
      expect(a.positions[i*3+1]!).toBeCloseTo(h,4);
      got.add([a.positions[i*3]!,a.positions[i*3+2]!].join(":"));
     }
    expect(got).toEqual(fromSource);
   }
  }
 });
 it("closes a single clipped zinc hip in the east strip, keeping the western lower cap and hip volume separate",()=>{
  for(const lod of lods){
   const d=new Survey(lod);northPublicHallOneA.place(d);
   const shapes=d.model().meshes.flatMap(m=>(m.surfaces??[]).filter(s=>s.part===id+"hip").flatMap(s=>
    [...m.indices.slice(s.firstIndex,s.firstIndex+s.indexCount)].map(i=>[m.positions[3*i]!,m.positions[3*i+1]!,m.positions[3*i+2]!] as const)));
   expect(shapes.length).toBeGreaterThan(30);
   expect(shapes.every(([x,h,z])=>x>151.7&&x<=170.19&&z>=25.07&&z<=94.67&&h>hallEave-.0001&&h<=hallRidge+.0001)).toBe(true);
   expect(Math.min(...shapes.map(v=>v[1]))).toBeCloseTo(hallEave,2);
   expect(Math.max(...shapes.map(v=>v[1]))).toBeCloseTo(hallRidge,4);
   const raw=new Survey(lod);northPublicHallOneA.place(raw,"archive");
   expect(raw.model().meshes.flatMap(a=>a.surfaces??[]).some(a=>a.part.startsWith(id))).toBe(false);
  }
  const b=lods.map(lod=>northPublicHallOneA.card.build({lod}).meshes.reduce((n,m)=>n+m.indices.length/3,0));
  expect(b[0]!).toBeGreaterThan(b[1]!);expect(b[1]!).toBeGreaterThan(b[2]!);
 });
});
