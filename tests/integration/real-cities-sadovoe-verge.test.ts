import {expect,it} from "vitest";
import {readFileSync} from "node:fs";import {createHash} from "node:crypto";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import type {AreaTile,CM} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {roadFoliageBands,ringFoliageEvidence,drawRingFoliage} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-verge-foliage";
import {greenContains} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/kama-public-planting";
import {southRoadsideCells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/reviewed-crossing-owners";
const get=(l:LOD,tiles:AreaTile[]=areaTiles as AreaTile[],id?:string)=>{const s=new Survey(l),f=drawRingFoliage(s,tiles,id);return {model:s.model(),count:f.observedSadovoeFoliageBands};};
const tile=(id:string):AreaTile[]=>JSON.parse(readFileSync("asset-packs/real-cities/perm/kondratovo/stream-data/cells/"+id+".json","utf8")).tiles;
function signatures(model:ReturnType<typeof get>["model"]){
 const hits=new Map<string,ReturnType<typeof createHash>>();for(const mesh of model.meshes)for(const s of mesh.surfaces??[]){const name=s.part+"|"+mesh.material;
  const h=hits.get(name)??createHash("sha256");hits.set(name,h);
  for(let i=s.firstIndex;i<s.firstIndex+s.indexCount;i++){const j=mesh.indices[i]!*3;h.update(Buffer.from(mesh.positions.buffer,mesh.positions.byteOffset+j*4,12));}
 }return new Map(Array.from(hits,([id,h])=>[id,h.digest("hex")]));
}
it("keeps the two sides independently source-owned with exactly equal full and streamed foliage at all LODs",()=>{
 expect(new Set(ringFoliageEvidence.stations).size).toBe(3);for(const l of ["near","mid","far"] as const){
  const all=get(l),slices=["x3-z-4","x3-z-5"].map(id=>{expect(southRoadsideCells.has(id)).toBe(true);const r=get(l,tile(id),id);expect(r.count).toBe(2);return signatures(r.model);});
  expect(all.count).toBe(4);const both=new Map([...slices[0]!,...slices[1]!]);expect(both.size).toBe(slices[0]!.size+slices[1]!.size);expect(both).toEqual(signatures(all.model));
  expect(get(l,tile("x3-z-4"),"x2-z-4").count).toBe(0);
 }
});
function distanceXY(e:number,n:number,a:CM,b:CM){const x=a[0]/100,z=a[1]/100,dx=b[0]/100-x,dz=b[1]/100-z,t=Math.max(0,Math.min(1,((e-x)*dx+(n-z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(e-x-t*dx,n-z-t*dz);}
it("keeps existing street, pavement and building volume clear, while leaving visible gaps instead of a solid wall",()=>{
 const t=areaTiles.find(t=>t.key===ringFoliageEvidence.tile)!;
 const pedestrian=t.streets.filter(f=>f.kind==="walk"&&["17840231","18383425","10020421"].includes(f.id)).flatMap(f=>f.lines??[]);
 const roads=t.streets.filter(f=>f.kind==="road"&&["11852634","2709689","18978027"].includes(f.id)).flatMap(f=>f.lines??[]);
 const exclusions=t.buildings.flatMap(g=>g.parts.flatMap(p=>p.polys.map(f=>f.rings))).filter(r=>r[0]?.some(p=>p[0]>32200&&p[0]<38600&&p[1]>-40500&&p[1]<-35000));
 const m=get("near").model;let low=99,high=0,overWalk=0,overTraffic=0,insideFacade=0,tris=0;
 for(const mesh of m.meshes){tris+=mesh.indices.length/3;for(let i=0;i<mesh.positions.length;i+=3){
 const e=mesh.positions[i]!,n=mesh.positions[i+2]!,y=mesh.positions[i+1]!;if(!Number.isFinite(e+n+y))throw Error("invalid plant point");
 if(pedestrian.some(l=>l.slice(1).some((b,j)=>distanceXY(e,n,l[j]!,b)<.80)))overWalk++;
 if(roads.some(l=>l.slice(1).some((b,j)=>distanceXY(e,n,l[j]!,b)<1.9)))overTraffic++;
 if(exclusions.some(r=>greenContains(r,e,n)))insideFacade++;low=Math.min(low,y);high=Math.max(high,y);
 }expect(mesh.surfaces?.some(s=>/trunk|collider/.test(s.part))).toBe(false);}
 expect([overWalk,overTraffic,insideFacade]).toEqual([0,0,0]);expect(high).toBeGreaterThan(4.5);expect(high).toBeLessThan(7.1);expect(low).toBeGreaterThan(0);
 expect(tris).toBeLessThan(7500);const far=get("far").model.meshes.reduce((n,m)=>n+m.indices.length/3,0);expect(far).toBeLessThan(tris/6);
 const noGreen=areaTiles.map(t=>({...t,streets:t.streets.filter(f=>!roadFoliageBands.some(b=>b.green===f.id))}));expect(get("near",noGreen).count).toBe(0);
});