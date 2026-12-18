import {describe,expect,it} from "vitest";
import {Survey,type XYZ} from "../../asset-packs/real-cities/construction/observed-model";
import {shopThreeBWood} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/shop-three-b-wood";

type M=ReturnType<Survey["model"]>;
const prefix="kondratovo.1580620244.",main=prefix+"3303643065",small=prefix+"1580621274";
const lods=["near","mid","far"] as const;
const points=(m:M,use:(p:string)=>boolean)=>m.meshes.flatMap(b=>(b.surfaces??[]).filter(s=>use(s.part)).flatMap(s=>
 Array.from({length:s.indexCount},(_,i):XYZ=>{const k=b.indices[s.firstIndex+i]!*3;return [b.positions[k]!,b.positions[k+1]!,b.positions[k+2]!];})));
const cap=(m:M,p:string)=>points(m,id=>id===p+".roof");
const height=(a:XYZ[])=>[...new Set(a.map(p=>p[1]))].sort((a,b)=>a-b);
const footprint=(a:XYZ[])=>a.map(p=>[p[0],p[2]]);

describe("two commercial Kondratovo 3B source pavilions",()=>{
 it("selectively adds one longitudinal roof pitch without moving any source part or changing the archive",()=>{
  for(const lod of lods){
   const a=shopThreeBWood.card.build({lod,heightMode:"archive"}),b=shopThreeBWood.card.build({lod});
   expect(a.facts).toMatchObject({sourceVolumes:2,facadeObservations:3,sourceDoorAnchors:0,renderedRoofMaxM:3});
   expect(b.facts).toMatchObject({sourceVolumes:2,facadeObservations:3,anchoredDoors:0,renderedRoofMaxM:3.92});
   expect(height(cap(a,main))).toEqual([3]);
   expect(height(cap(a,small))).toEqual([3]);
   expect(cap(a,small)).toEqual(cap(b,small));
   expect(footprint(cap(b,main))).toEqual(footprint(cap(a,main)));
   expect(footprint(points(b,p=>p.endsWith(".base")))).toEqual(footprint(points(a,p=>p.endsWith(".base"))));
   const range=height(cap(b,main));
   expect(range[0]).toBeCloseTo(3.37,4);expect(range.at(-1)).toBeCloseTo(3.92,4);
   const fit=cap(b,main);
   // Upper roof projection lies further along the original pavilion (north),
   // not spun across its width or replaced with a symmetrical ridge.
   const hi=fit.filter(p=>p[1]>3.83),lo=fit.filter(p=>p[1]<3.45);
   expect(Math.min(...hi.map(p=>p[2]))).toBeGreaterThan(Math.max(...lo.map(p=>p[2]))+10);
  }
 });
 it("keeps dark corrugated panels on the identified sides and both roof fascias supported at each LOD",()=>{
  const counts:number[]=[];
  for(const lod of lods){
   const m=shopThreeBWood.card.build({lod});
   const surfaces=m.meshes.flatMap(b=>b.surfaces??[]),names=surfaces.map(s=>s.part);
   expect(names.filter(p=>p.endsWith(".standingBrownWall"))).toEqual([
     main+".wall.0.0.standingBrownWall",main+".wall.0.1.standingBrownWall",
   ]);
   expect(names.filter(p=>p.endsWith(".creamCornerSheet"))).toEqual([main+".wall.0.1.creamCornerSheet"]);
   expect(names.filter(p=>p.endsWith(".shedVerge"))).toHaveLength(4);
   expect(names.some(p=>p.startsWith(main)&&/display|entry|door/i.test(p))).toBe(false);
   expect(m.meshes.some(b=>b.part==="realcity.agedBrownRibbedMetal"&&b.stock==="metal")).toBe(true);
   const lowTrim=points(m,id=>id.startsWith(main)&&id.endsWith(".shedFascia"));
   expect(lowTrim.every(p=>p[1]>3.26&&p[1]<3.96)).toBe(true);
   expect(names.some(p=>p.startsWith(small)&&p.includes("northSmallDisplay"))).toBe(true);
   counts.push(names.filter(p=>p.includes(".paintedSheetRib.")).length);
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(0);
  expect(counts[2]).toBe(0);
 });
});
