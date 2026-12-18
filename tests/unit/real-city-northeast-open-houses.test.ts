import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {openNortheastIds,openNortheastByGroup,openNortheastCards,drawOpenNortheast}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-northeast-open-houses";
import fortyOne from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/surveyed-houses/northeast-forty-one-ochre-hip.json";
import fortyFive from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/surveyed-houses/northeast-forty-five-pale-gable.json";

type Model=ReturnType<Survey["model"]>;
type XYZ=readonly [number,number,number];
const lods=["near","mid","far"] as const;
const vertices=(m:Model,match:(x:string)=>boolean):XYZ[]=>m.meshes.flatMap(q=>
 (q.surfaces??[]).filter(s=>match(s.part)).flatMap(s=>Array.from({length:s.indexCount},(_,i)=>{
   const k=q.indices[s.firstIndex+i]!*3;return [q.positions[k]!,q.positions[k+1]!,q.positions[k+2]!] as const;
 })));
const area=(v:XYZ[])=>v.reduce((a,p,i)=>{if(i%3)return a;const q=v[i+1]!,r=v[i+2]!;
 return a+Math.abs((q[0]-p[0])*(r[2]-p[2])-(r[0]-p[0])*(q[2]-p[2]))/2;},0);
const top=(v:XYZ[])=>Math.max(...v.map(x=>x[1]));
describe("two independently matched northeast houses",()=>{
 it("keeps each substantial visible owner and no invented blocked facade, access or boundary building",()=>{
  expect(openNortheastIds).toEqual([fortyOne.group,fortyFive.group]);
  expect(openNortheastCards.map(s=>s.id)).toEqual([fortyOne.id,fortyFive.id]);
  for(const n of ["1580394574","6799224764","1580394794","1580486064"])expect(openNortheastByGroup[n]).toBeUndefined();
  for(const lod of lods){
   const d=new Survey(lod);
   expect(drawOpenNortheast(d)).toEqual({openNortheastHouses:2,openNortheastParts:4,openNortheastObservations:4,openNortheastDoors:0});
   expect(d.model().meshes.flatMap(m=>m.surfaces??[]).some(s=>/entry|person|vehicle|yardFence/.test(s.part))).toBe(false);
  }
 });
 it("preserves original six-metre forms and the exact horizontal roof in both comparisons",()=>{
  for(const [i,s] of [fortyOne,fortyFive].entries())for(const lod of lods){
    const main="kondratovo."+s.group+"."+s.parts[0]!.id,card=openNortheastByGroup[s.group]!.card;
    const archived=card.build({lod,heightMode:"archive"}),refined=card.build({lod});
    const a=vertices(archived,x=>x===main+".roof"),b=vertices(refined,x=>x===main+".roof");
    expect(top(a)).toBe(6);
    expect(area(a)).toBeGreaterThan(95);
    expect(area(a)).toBeCloseTo(area(b),3);
    expect(top(b)).toBeCloseTo([13.56,7.83][i]!,4);
    for(const piece of s.parts.slice(1)){
      expect(top(vertices(refined,x=>x==="kondratovo."+s.group+"."+piece.id+".roof"))).toBe(3);
    }
    expect(vertices(archived,x=>x.endsWith(".roofStack"))).toHaveLength(0);
  }
 });
 it("supports the one observed exterior stack below its roof line and omits it on the other house",()=>{
  for(const lod of lods){
    const a=openNortheastByGroup[fortyOne.group]!.card.build({lod});
    const b=openNortheastByGroup[fortyFive.group]!.card.build({lod});
    const v=vertices(a,x=>x.endsWith(".roofStack"));
    expect(v.length).toBeGreaterThan(0);
    expect(Math.min(...v.map(x=>x[1]))).toBeLessThan(13.56);
    expect(top(v)).toBeCloseTo(14.72,4);
    expect(vertices(b,x=>x.endsWith(".roofStack"))).toHaveLength(0);
  }
 });
});
