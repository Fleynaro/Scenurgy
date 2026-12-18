import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSouthwestMidStreets,southwestMidStreetBounds,southwestMidStreetMetrics} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/surfaces.generated.json";
import survey from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/survey.json";

const area=(t:number[][])=>Math.abs(t.reduce((sum,p,i)=>{const q=t[(i+1)%3]!;return sum+p[0]!*q[1]!-q[0]!*p[1]!;},0))/2;
const segmentDist=(p:number[],a:number[],b:number[])=>{
 const x=b[0]!-a[0]!,z=b[1]!-a[1]!,t=Math.min(1,Math.max(0,((p[0]!-a[0]!)*x+(p[1]!-a[1]!)*z)/(x*x+z*z)));
 return Math.hypot(p[0]!-a[0]!-x*t,p[1]!-a[1]!-z*t);
};
describe("Kondratovo southwest-middle public sources",()=>{
 it("keeps all displayed axis vertices on real source segments, not inferred branches",()=>{
  expect(Object.keys(data.axes)).toHaveLength(15);
  expect(survey.source.length).toBe(16);
  expect(Object.keys(data.axes)).not.toContain(survey.alreadyRendered.mainRoadId);
  for(const [id,a] of Object.entries(data.axes)){
   const r=survey.source.find(x=>x.id===id)!;expect(r.kind).toBe(a.kind);
   expect(r.sourceSha256).toMatch(/^[a-f0-9]{64}$/);expect(r.widthM).toBe(r.kind==="walk"?1.6:r.class==="7"?6.7:4.2);
   for(const p of a.parts.flat())expect(Math.min(...r.lines.flatMap(l=>l.slice(1).map((b,i)=>segmentDist(p,l[i]!,b))))).toBeLessThan(.001);
  }
  expect(Object.values(data.axes).filter(x=>x.kind==="walk")).toHaveLength(4);
  expect(Object.values(data.axes).reduce((a,r)=>a+r.axisM,0)).toBeGreaterThan(1000);
 });
 it("emits separate clipped cell meshes with no repeated triangle and exact north cap geometry",()=>{
  const keys=new Set<string>(),allCorners=new Set<string>();let r=0,w=0,total=0;
  for(const [k,g] of Object.entries(data.cells)){
   const [e,z]=k.slice(1).split("-z").map(v=>96*Number(v));
   const b=southwestMidStreetBounds[k]!,a=new Survey("near");let n=0;
   for(const [kind,tris] of Object.entries(g) as [string,number[][][]][]){
    for(const t of tris){
     const key=t.map(p=>p.join(",")).sort().join("|");expect(keys.has(key)).toBe(false);keys.add(key);
     const m=area(t);expect(m).toBeGreaterThan(.000001);if(kind==="road")r+=m;else w+=m;
     for(const [x,y] of t){
      expect(x!>=e!&&x!<=e!+96&&y!>=z!&&y!<=z!+96).toBe(true);
      expect(x!>=b[0]&&y!>=b[1]&&x!<=b[2]&&y!<=b[3]).toBe(true);
      if(kind==="road")allCorners.add([x,y].join(","));
     }n++;
    }
   }
   expect(drawSouthwestMidStreets(a,k)).toBe(n);total+=n;
  }
  for(const {cap} of Object.values(survey.handovers))for(const p of cap)expect(allCorners.has(p.join(","))).toBe(true);
  expect(Math.abs(r-southwestMidStreetMetrics.roadM2)).toBeLessThan(.15);
  expect(Math.abs(w-southwestMidStreetMetrics.walkM2)).toBeLessThan(.15);
  for(const lod of ["near","mid","far"] as const){
    const s=new Survey(lod);expect(drawSouthwestMidStreets(s)).toBe(total);
    expect(s.model().meshes.reduce((a,m)=>a+m.indices.length/3,0)).toBe(total);
  }
 });
});
