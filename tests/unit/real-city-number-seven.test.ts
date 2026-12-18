import { describe, expect, it } from "vitest";
import { placeSeven, houseSeven } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-seven/builder";
import { Survey, type XYZ } from "../../asset-packs/real-cities/construction/observed-model";

type Model=ReturnType<Survey["model"]>;
const shell=(s:Survey)=>s.model().meshes.find(m=>m.material==="real-cities:stone")!.positions;
const XZ=(pos:Float32Array)=>[...pos].filter((_,i)=>i%3!==1);
const facts=(m:Model)=>m.meshes.flatMap(t=>t.surfaces??[]);
const selective=(m:Model,use:(id:string)=>boolean)=>m.meshes.flatMap(b=>(b.surfaces??[]).filter(s=>use(s.part)).flatMap(s=>
 Array.from({length:s.indexCount},(_,i):XYZ=>{const k=b.indices[s.firstIndex+i]!*3;
 return [b.positions[k]!,b.positions[k+1]!,b.positions[k+2]!];})));
const geom=(v:XYZ[])=>v.reduce((z,p,i)=>{if(i%3)return z;const q=v[i+1]!,r=v[i+2]!;
 return z+Math.abs((q[0]-p[0])*(r[2]-p[2])-(r[0]-p[0])*(q[2]-p[2]))*.5;},0);
const sortedY=(v:XYZ[])=>[...new Set(v.map(p=>p[1]))].sort((a,b)=>a-b);

describe("Kondratovo memorial residence No. 7 with verified zinc gables",()=>{
 it("keeps the original source outline, 12m archive roof and exactly the same entrance geometry",()=>{
  for(const lod of ["near","mid","far"] as const){
   const archive=new Survey(lod),photo=new Survey(lod);
   const a=placeSeven(archive,"archive"),b=placeSeven(photo,"panorama");
   expect(a).toMatchObject({sourceGroup:"105887807",sourceOutlineVertices:8,renderedRoofMaxM:12,doorCount:1});
   expect(b).toMatchObject({sourceGroup:"105887807",sourceOutlineVertices:8,renderedRoofMaxM:21.6,doorCount:1});
   expect(XZ(shell(archive))).toEqual(XZ(shell(photo)));
   const app=archive.model(),pix=photo.model();
   const rr=selective(app,id=>id.endsWith(".slope")||id.endsWith(".hip"));
   const pp=selective(pix,id=>id.endsWith(".surveyed.roof"));
   // The old comparison uses fan-shaped hips that overlapped at the
   // northern recess; ground triangulation is the plan of record.
   const exactPlan=selective(app,id=>id==="kondratovo.numberSeven.base");
   expect(geom(pp)).toBeCloseTo(geom(exactPlan),3);
   expect(sortedY(rr)).toEqual([10.25,12]);
   expect(sortedY(pp)[0]).toBeCloseTo(16.4,4);
   expect(sortedY(pp).at(-1)).toBeCloseTo(21.6,4);
   expect(selective(app,id=>id.includes(".entry."))).toEqual(selective(pix,id=>id.includes(".entry.")));
  }
 });
 it("extends both closed pale gables to the very same ridge and supports every vent",()=>{
  const d=new Survey("near");placeSeven(d);
  const a=d.model(),west=selective(a,id=>id.includes(".west.6.gableClosure")),
   east=selective(a,id=>id.includes(".east.4.gableClosure"));
  for(const t of [west,east]){
   expect(sortedY(t)[0]).toBeCloseTo(16.4,4);
   expect(sortedY(t).at(-1)).toBeCloseTo(21.6,4);
  }
  expect(Math.max(...west.map(p=>p[0]))).toBeLessThan(Math.min(...east.map(p=>p[0]))-16);
  const roof=selective(a,id=>id.endsWith(".surveyed.roof"));
  function height(x:number,z:number){
   const vals=[];
   for(let j=0;j<roof.length;j+=3){
    const p=roof[j]!,q=roof[j+1]!,r=roof[j+2]!;
    const det=(q[0]-p[0])*(r[2]-p[2])-(q[2]-p[2])*(r[0]-p[0]);
    const v=((x-p[0])*(r[2]-p[2])-(z-p[2])*(r[0]-p[0]))/det;
    const w=((q[0]-p[0])*(z-p[2])-(q[2]-p[2])*(x-p[0]))/det;
    if(v>=-.00001&&w>=-.00001&&v+w<=1.00001)vals.push(p[1]+(q[1]-p[1])*v+(r[1]-p[1])*w);
   }
   return Math.max(...vals);
  }
  for(const k of [0,1,2]){
   const vent=selective(a,id=>id.endsWith(".vent."+k));
   const y=sortedY(vent),base=vent.filter(p=>p[1]===y[0]);
   expect(base.length).toBeGreaterThan(0);
   for(const p of base){
    const above=height(p[0],p[2])-p[1];
    expect(above).toBeGreaterThan(.005);
    expect(above).toBeLessThan(y[1]!-y[0]!-.1);
   }
  }
 });
 it("keeps the localized south column, east cheek, north glazing and four corner balconies at each LOD",()=>{
  const v=(["near","mid","far"] as const).map(lod=>houseSeven.build({lod}));
  const tris=v.map(m=>m.meshes.reduce((s,b)=>s+b.indices.length/3,0));
  expect(tris[0]).toBeLessThan(2600);expect(tris[0]).toBeGreaterThan(tris[1]!);
  expect(tris[1]).toBeGreaterThan(tris[2]!);
  for(const m of v){
   expect(m.facts?.balconies).toBe(4);expect(m.facts?.doorCount).toBe(1);expect(m.facts?.roofFacets).toBeGreaterThan(7);
   const f=facts(m);
   for(const [name,count] of [["observedSouthSash",5],["observedEastCheek",5],["observedWestCorner",4],["observedNorthGallery",3]] as const){
    const ids=new Set(f.filter(s=>s.part.includes(name)).map(s=>s.part.split(name+".")[1]?.split(".")[0]));
    expect(ids.size).toBe(count);
   }
   expect(f.filter(s=>s.part.startsWith("kondratovo.numberSeven.south.")&&s.part.includes(".light.")).length).toBe(0);
   expect(f.map(s=>s.part).filter(s=>/^kondratovo.numberSeven.vent.[0-2]$/.test(s))).toHaveLength(3);
  }
 });
});
