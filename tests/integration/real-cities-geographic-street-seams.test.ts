import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe,expect,it,vi} from "vitest";
import type {GalleryModel} from "@scenurgy/asset-sdk";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import {sourceSeams} from "../../asset-packs/real-cities/perm/kondratovo/area/source-seam";
import type {AreaFeature,AreaTile,CM} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {nativeModel} from "../../asset-packs/real-cities/perm/kondratovo/native-frame";
import {cell} from "../../asset-packs/real-cities/perm/kondratovo/stream/provider";

const sourceTiles={NW:"15/21490/9902",SW:"15/21490/9903",NE:"15/21491/9902",SE:"15/21491/9903"} as const;
const probes=[
 ["10644969","road","NW","SW",-110.41,-61.64,"x-2-z-1","near"],
 ["6492848","road","NW","NE",243.57,-38.52,"x2-z-1","mid"],
 ["2293416","road","SW","SE",243.58,-232.51,"x2-z-3","far"],
 ["10667617","road","NE","SE",271.17,-61.63,"x2-z-1","mid"],
 ["6312814","walk","NW","NE",243.57,-28.92,"x2-z-1","mid"],
] as const;
const read=(k:keyof typeof sourceTiles)=>areaTiles.find(v=>v.key===sourceTiles[k])!;
const region=(pages:readonly AreaTile[])=>nativeModel(archiveDistrict(pages,new Set(),false));
function coverage(model:GalleryModel,id:string,kind:string,e:number,n:number){
 const shape="f"+id+"."+kind+".",cross=(x:number,z:number,X:number,Z:number)=>x*Z-z*X;
 const hits=new Set<string>();
 for(const m of model.meshes)for(const r of m.surfaces??[]){
  if(!r.part.includes("."+shape))continue;
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
   const x=m.indices[i]!*3,y=m.indices[i+1]!*3,z=m.indices[i+2]!*3,p=m.positions;
   if((m.normals?.[x+1]??0)<.99)continue;
   const a=cross(p[y]!-p[x]!,p[y+2]!-p[x+2]!,e-p[x]!,-n-p[x+2]!),
    b=cross(p[z]!-p[y]!,p[z+2]!-p[y+2]!,e-p[y]!,-n-p[y+2]!),
    c=cross(p[x]!-p[z]!,p[x+2]!-p[z+2]!,e-p[z]!,-n-p[z+2]!);
   if(Math.min(a,b,c)>=-1e-6||Math.max(a,b,c)<=1e-6){hits.add(r.part);break;}
  }
 }
 return [...hits].sort();
}
const noBuilding=(t:AreaTile,streets:readonly AreaFeature[]):AreaTile=>({...t,buildings:[],streets});
const firstRoad=probes[0];
const [A,B]=[read(firstRoad[2]),read(firstRoad[3])];
const source=(t:AreaTile)=>t.streets.find(f=>f.id==="10644969"&&f.kind==="road")!;
const stitchCount=(a:AreaFeature,b:AreaFeature)=>
 [...sourceSeams([noBuilding(A,[a]),noBuilding(B,[b])]).values()].flat().length;
describe("Kondratovo source seam coverage without changing the four-page area",()=>{
 it("has exactly one geometric bridge only when both genuine clipped halves are available",()=>{
  const unchanged=JSON.stringify(areaTiles);
  for(const [id,kind,a,b,e,n] of probes){
   const [left,right]=[read(a),read(b)],
    pair=region([left,right]),flipped=region([right,left]),mine=sourceTiles[a].replaceAll("/",".");
   expect(coverage(region([left]),id,kind,e,n)).toEqual([]);
   expect(coverage(region([right]),id,kind,e,n)).toEqual([]);
   const filled=coverage(pair,id,kind,e,n);
   expect(filled).toHaveLength(1);expect(filled[0]).toMatch(/\.geoSeam$/u);expect(filled[0]).toContain(mine);
   expect(coverage(flipped,id,kind,e,n)).toEqual(filled);
  }
  expect(JSON.stringify(areaTiles)).toBe(unchanged);
 });
 it("does not join different surfaces, purposeful gaps or ends away from a true archive edge",()=>{
  const a=source(A),b=source(B);
  expect(stitchCount(a,b)).toBe(1);
  for(const kind of ["green","parking","crossing","water"]){
   const line={...b,kind} as AreaFeature; // unknown water kind must never masquerade as an implicit road
   expect(stitchCount(a,line)).toBe(0);
  }
  expect(stitchCount(a,{...b,id:b.id+"1"})).toBe(0);
  expect(stitchCount(a,{...b,cls:"7"})).toBe(0);
  const translated=(f:AreaFeature)=>({...f,lines:f.lines?.map(l=>l.map(([e,n]):CM=>[e,n+100]))!});
  expect(stitchCount(translated(a),translated(b))).toBe(0);
  const apart={...b,lines:b.lines!.map(l=>l.map(([e,n]):CM=>[e,n-25]))};
  expect(stitchCount(a,apart)).toBe(0);
 });
 it("never draws an archival stitch when a detailed replacement owns either side",()=>{
  const a={...source(A),id:"11852634",ref:1},b={...source(B),id:"11852634",ref:0};
  const inputs=[noBuilding(A,[a]),noBuilding(B,[b])];
  expect([...sourceSeams(inputs).values()].flat()).toHaveLength(1);
  const actual=nativeModel(archiveDistrict(inputs,new Set(),false,undefined,true,true));
  expect(coverage(actual,a.id,"road",firstRoad[4],firstRoad[5])).toEqual([]);
  expect(actual.meshes.flatMap(m=>m.surfaces??[]).some(r=>r.part.endsWith(".geoSeam"))).toBe(false);
 });
 it("leaves the already authored Sadovoe join to its single detailed owner",async()=>{
  const full=region([read("SW"),read("SE")]);
  // The same source pair is legitimate without the authored corridor.
  expect(coverage(full,"11852634","road",243.59,-370.24)[0]).toMatch(/\.geoSeam$/u);
  const dir=resolve("asset-packs/real-cities/perm/kondratovo/stream-data/cells");
  vi.stubGlobal("fetch",async()=>Response.json(JSON.parse(readFileSync(resolve(dir,"x2-z-4.json"),"utf8"))));
  try{
   const values={view:"sadovoeSouth",archiveBuildings:"on",northContext:"off",heightMode:"panorama"};
   const actual=await cell(values,"x2-z-4","mid"),parts=actual.meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
   expect(parts.filter(p=>p==="sadovoe.link.sourceJoin")).toHaveLength(1);
   expect(parts.some(p=>p.includes(".f11852634.road.")&&p.endsWith(".geoSeam"))).toBe(false);
  }finally{vi.unstubAllGlobals();}
 });
 it("keeps the same seams in the real runtime cell provider under mixed LOD",async()=>{
  const dir=resolve("asset-packs/real-cities/perm/kondratovo/stream-data/cells"),sets=new Map<string,GalleryModel>();
  vi.stubGlobal("fetch",async (raw:string)=>{
   const name=decodeURIComponent(new URL(raw,"http://localhost").pathname).split("/").at(-1)!;
   if(!probes.some(t=>t[6]+".json"===name))throw Error("Unexpected nonlocal tile "+name);
   return Response.json(JSON.parse(readFileSync(resolve(dir,name),"utf8")));
  });
  try{
   const values={view:"eastBlock",archiveBuildings:"on",northContext:"off",heightMode:"panorama"};
   for(const [id,kind,,,e,n,owner,lod] of probes){
    if(!sets.has(owner))sets.set(owner,await cell(values,owner,lod));
    const part=coverage(sets.get(owner)!,id,kind,e,n);
    expect(part).toHaveLength(1);expect(part[0]).toMatch(/\.geoSeam$/u);
   }
  }finally{vi.unstubAllGlobals();}
 });
});
