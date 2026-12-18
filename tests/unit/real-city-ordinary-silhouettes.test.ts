import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawOrdinarySilhouettes,ordinarySilhouetteIds,ordinarySilhouetteByGroup,ordinarySilhouetteCards}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-small-ordinary-silhouettes";
import log from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/small-log-top.json";
import rust from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/small-rust-volume.json";
import fifteen from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/north-fifteen-a-hip.json";
import grey from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/short-grey-wing.json";
import east from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/surveyed-houses/east-orange-street-box.json";

type Model=ReturnType<Survey["model"]>;
type XYZ=readonly [number,number,number];
const sources=[log,rust,fifteen,grey,east],lods=["near","mid","far"] as const;
const parts=(model:Model,test:(id:string)=>boolean):XYZ[]=>model.meshes.flatMap(m=>(m.surfaces??[]).filter(s=>test(s.part))
 .flatMap(s=>Array.from({length:s.indexCount},(_,i)=>{const k=m.indices[s.firstIndex+i]!*3;
  return [m.positions[k]!,m.positions[k+1]!,m.positions[k+2]!] as const;})));
const area=(v:XYZ[])=>v.reduce((z,p,i)=>{if(i%3)return z;const q=v[i+1]!,r=v[i+2]!;
 return z+Math.abs((q[0]-p[0])*(r[2]-p[2])-(r[0]-p[0])*(q[2]-p[2]))/2;},0);
const max=(v:XYZ[])=>Math.max(...v.map(p=>p[1]));

describe("five checked ordinary Kondratovo silhouettes",()=>{
 it("owns only the selected visible groups, does not round-trip screened or protected fixtures",()=>{
  expect(ordinarySilhouetteIds).toEqual(sources.map(s=>s.group));
  expect(ordinarySilhouetteCards.map(s=>s.id)).toEqual(sources.map(s=>s.id));
  for(const id of ["1580616074","1580509564","1580509684","6992599430","6457155372","1580394464"])
    expect(ordinarySilhouetteByGroup[id]).toBeUndefined();
  for(const lod of lods){
    const d=new Survey(lod);
    expect(drawOrdinarySilhouettes(d)).toEqual({ordinarySilhouettes:5,ordinarySilhouetteVolumes:5,
     ordinarySilhouetteObservations:8,ordinarySilhouetteDoors:0});
    expect(d.model().meshes.flatMap(m=>m.surfaces??[]).some(s=>/entry|person|vehicle|service/i.test(s.part))).toBe(false);
  }
 });
 it("keeps plan area equal across both modes and preserves actual source heights",()=>{
  for(const [i,s] of sources.entries())for(const lod of lods){
   const own=ordinarySilhouetteByGroup[s.group]!.card, key="kondratovo."+s.group+"."+s.group+".roof";
   const raw=parts(own.build({lod,heightMode:"archive"}),x=>x===key), drawn=parts(own.build({lod}),x=>x===key);
   expect(max(raw)).toBe(s.parts[0]!.height);
   expect(max(drawn)).toBeCloseTo([3.56,3,7.15,3.77,3][i]!,4);
   expect(area(drawn)).toBeCloseTo(area(raw),3);
  }
 });
 it("uses physically modelled rounded courses and a supported lower roof pitch only where seen",()=>{
   const card=ordinarySilhouetteByGroup[log.group]!.card,a=card.build({lod:"near"}),m=card.build({lod:"mid"}),f=card.build({lod:"far"});
   const count=(m:Model)=>parts(m,x=>x.includes(".visibleLog.")).length;
   expect(count(a)).toBeGreaterThan(count(m));
   expect(count(m)).toBeGreaterThan(0);
   expect(count(f)).toBe(0);
   const base=parts(a,x=>x==="kondratovo."+log.group+"."+log.group+".roof");
   expect(base.some(p=>Math.abs(p[1]-2.05)<.0001)).toBe(true);
   expect(a.meshes.every(m=>m.positions.every(Number.isFinite))).toBe(true);
   const orange=ordinarySilhouetteByGroup[east.group]!.card.build({lod:"near"});
   expect(orange.meshes.map(m=>m.part)).toContain("realcity.storeOrange");
   expect(parts(orange,x=>x.includes(".whitePublicGlazing.")).length).toBeGreaterThan(0);
 });
});
