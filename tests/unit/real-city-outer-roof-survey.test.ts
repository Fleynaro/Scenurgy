import {it,expect,describe} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {drawOuterRoofSurvey,outerRoofSurveyByGroup,outerRoofSurveyCards,outerRoofSurveyIds}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-outer-roof-survey";
import {lowTwo} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/low-two-south";
import lowTwoSource from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/low-two-south.json";
import zinc from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/forty-eight-zinc.json";
import pale from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/fifty-pale-gable.json";
import hip from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/two-six-east-hip.json";

type Model=ReturnType<Survey["model"]>;
type XYZ=readonly [number,number,number];
const sources=[zinc,pale,hip];
const lods=["near","mid","far"] as const satisfies readonly LOD[];
const vertices=(m:Model,predicate:(s:string)=>boolean):XYZ[]=>m.meshes.flatMap(mesh=>
  (mesh.surfaces??[]).filter(s=>predicate(s.part)).flatMap(part=>
    Array.from({length:part.indexCount},(_,i)=>{const k=mesh.indices[part.firstIndex+i]!*3;
      return [mesh.positions[k]!,mesh.positions[k+1]!,mesh.positions[k+2]!] as const;})));
const plan=(v:XYZ[])=>v.reduce((area,p,i)=>{
 if(i%3)return area;const q=v[i+1]!,r=v[i+2]!;
 return area+Math.abs((q[0]-p[0])*(r[2]-p[2])-(r[0]-p[0])*(q[2]-p[2]))/2;
},0);
const upper=(v:XYZ[])=>Math.max(...v.map(x=>x[1]));
const boundaryXY=(v:XYZ[])=>[Math.min(...v.map(p=>p[0])),Math.max(...v.map(p=>p[0])),
 Math.min(...v.map(p=>p[2])),Math.max(...v.map(p=>p[2]))];

describe("three separated streetside roof identities",()=>{
 it("keeps each source owner, rotation and footprint independent",()=>{
  expect(outerRoofSurveyIds).toEqual(sources.map(x=>x.group));
  expect(outerRoofSurveyCards.map(x=>x.id)).toEqual(sources.map(x=>x.id));
  expect(outerRoofSurveyByGroup["1580387494"]).toBeUndefined();
  expect(outerRoofSurveyByGroup["1580485514"]).toBeUndefined();
  expect(outerRoofSurveyByGroup["1580394574"]).toBeUndefined();
  for(const s of sources)expect(s.doors).toEqual([]);
  for(const lod of lods){
   const d=new Survey(lod);
   expect(drawOuterRoofSurvey(d)).toEqual({outerRoofs:3,outerRoofSourceVolumes:9,outerRoofObservations:6,outerRoofDoors:0});
   const model=d.model();
   expect(model.meshes.flatMap(m=>m.surfaces??[]).some(s=>/entry|person|vehicle/i.test(s.part))).toBe(false);
   for(const mesh of model.meshes){
    expect(mesh.positions.every(Number.isFinite)).toBe(true);
    expect(mesh.indices.every(n=>n<mesh.positions.length/3)).toBe(true);
   }
  }
 });
 it("uses only the owner’s main supported roof, keeps exact plan and archive mode",()=>{
  for(const [i,s] of sources.entries())for(const lod of lods){
    const part=s.parts.find(x=>x.id===["1580486904","1580486854","6151909149"][i])!;
    const card=outerRoofSurveyByGroup[s.group]!.card;
    const fn=(x:string)=>x==="kondratovo."+s.group+"."+part.id+".roof";
    const original=vertices(card.build({lod,heightMode:"archive"}),fn);
    const revised=vertices(card.build({lod,heightMode:"panorama"}),fn);
    expect(upper(original)).toBe(part.height);
    expect(upper(revised)).toBeCloseTo([7.8,9.32,7.24][i]!,4);
    expect(plan(revised)).toBeCloseTo(plan(original),3);
    expect(boundaryXY(revised)).toEqual(boundaryXY(original));
    for(const low of s.parts.filter(x=>x.id!==part.id)){
      const reserved=vertices(card.build({lod}),x=>x==="kondratovo."+s.group+"."+low.id+".roof");
      expect(upper(reserved)).toBe(low.height);
    }
    expect(card.build({lod}).facts?.facadeEvidence).not.toContain("one clear public face");
  }
 });
 it("supports the north-facing raised loft from the lower roof, inside the archive plan",()=>{
  const s=lowTwoSource,p=s.parts.find(p=>p.id==="1580487634")!, roof="kondratovo."+s.group+"."+p.id;
  const real=p.rings[0]!.map(q=>sourcePoint(s.anchorTile[1]!,q[0]!/s.units,q[1]!/s.units,s.anchorTile[0]!));
  const inside=(x:number,z:number)=>{let q=false;for(let i=0,j=real.length-1;i<real.length;j=i++){
     const a=real[i]!,b=real[j]!;if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])q=!q;
    }return q;};
  for(const lod of lods){
    const d=new Survey(lod), before=new Survey(lod);lowTwo.place(d);lowTwo.place(before,"archive");
    const after=d.model(),archive=before.model();
    const main=vertices(after,x=>x===roof+".roof"),high=vertices(after,x=>x===roof+".loft.cover"),support=vertices(after,x=>x===roof+".loft.wall");
    expect(upper(high)).toBeCloseTo(10.4,4);
    expect(upper(main)).toBeCloseTo(8.92,4);
    expect(upper(support)).toBeCloseTo(9.76,4);
    expect(Math.min(...support.map(v=>v[1]))).toBeLessThan(upper(main));
    expect(high.every(p=>inside(p[0],p[2]))).toBe(true);
    expect(support.every(p=>inside(p[0],p[2]))).toBe(true);
    expect(vertices(archive,x=>x.includes("loft"))).toHaveLength(0);
    expect(upper(vertices(archive,x=>x===roof+".roof"))).toBe(6);
    expect(plan(main)).toBeCloseTo(plan(vertices(archive,x=>x===roof+".roof")),3);
  }
 });
});
