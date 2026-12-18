import type {Survey, XZ, XYZ, Ink} from "../../../../../construction/observed-model";
import source from "./source.json";
export type Owner=keyof typeof source.groups;
const up:XYZ=[0,1,0];
export const sourceCells=Object.keys(source.cells);
export const modelReceipts=source.groups;
const link=(p:readonly number[],h:number):XYZ=>[p[0]!,h,p[1]!];
const cellId=(x:number,z:number)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
export function ownerCell(id:Owner){
 const p=source.groups[id].flatMap(part=>part.rings[0]!);
 return cellId((Math.min(...p.map(a=>a[0]!))+Math.max(...p.map(a=>a[0]!)))*.5,
  (Math.min(...p.map(a=>a[1]!))+Math.max(...p.map(a=>a[1]!)))*.5);
}
/** Verbatim MapToGame parts as height-bearing massing. No invented pitched
 * roofs or inferred extra floors. Full-signed polygon interior rings remain open. */
export function drawSourceEnvelope(d:Survey,id:Owner,body:Ink,cell?:string):boolean{
 if(cell!==undefined&&cell!==ownerCell(id))return false;
 for(const part of source.groups[id]){
  const key="kondratovo.mulyanka."+id+"."+part.src.partId;
  for(const roof of part.roof)d.tri(key+".roof","sourceRoof","roof",link(roof[0]!,part.h),link(roof[1]!,part.h),link(roof[2]!,part.h),up);
  for(const [ringIndex,ring] of part.rings.entries()){
   const winding=Math.sign(ring.reduce((s,p,i)=>{const q=ring[(i+1)%ring.length]!;return s+p[0]!*q[1]!-p[1]!*q[0]!;},0));
   // Winding includes any holes; they face into their own courtyard.
   for(let i=0;i<ring.length;i++){
    const p=ring[i]!,q=ring[(i+1)%ring.length]!,dx=q[0]!-p[0]!,dz=q[1]!-p[1]!,n=Math.hypot(dx,dz);
    if(n<.001)continue;
    const sign=ringIndex===0?winding:-winding,out:XYZ=[sign*dz/n,0,-sign*dx/n];
    d.quad(key+".facade."+i,"sourceWall",body,link(p,0),link(q,0),link(q,part.h),link(p,part.h),out);
   }
  }
 }
 return true;
}
type Key="lane"|"parking"|"walk"|"green";
const ground:Record<Key,readonly[Ink,number]>={lane:["roadWingTarmac",.029],parking:["roadWearDark",.028],walk:["footwayLinkPaving",.032],green:["roadsideTurf",.018]};
export function drawSourceBeds(d:Survey,cell?:string,roadsOnly=false){
 const keys=cell===undefined?sourceCells:[cell];
 for(const c of keys){
  const block=(source.cells as Record<string,Partial<Record<Key,number[][][]>>>)[c];
  if(!block)continue;
  for(const key of (roadsOnly?["lane"] as const:Object.keys(ground) as Key[])){
   const [ink,h]=ground[key];
   for(const t of block[key]??[])d.tri("kondratovo.mulyanka.outer."+c+"."+key,"sourceLocal"+key,ink,link(t[0]!,h),link(t[1]!,h),link(t[2]!,h),up);
  }
 }
}
type Bounds=readonly[number,number,number,number];
const bounds:Record<string,Bounds>={};
const extend=(cell:string,p:readonly number[])=>{const [x,z]=p as XZ,v=bounds[cell];bounds[cell]=v?[Math.min(v[0],x),Math.min(v[1],z),Math.max(v[2],x),Math.max(v[3],z)]:[x,z,x,z];};
for(const [c,b] of Object.entries(source.cells))for(const ts of Object.values(b))for(const triangle of ts)for(const p of triangle)extend(c,p);
for(const id of Object.keys(source.groups) as Owner[]){const c=ownerCell(id);for(const q of source.groups[id])for(const ring of q.rings)for(const p of ring)extend(c,p);}
export const mulyankaOuterCellBounds:Readonly<Record<string,Bounds>>=Object.freeze(bounds);

/** Top-down city diagram only: retain exact footprint topology and road graph,
 * but not walls, parallel pedestrian surfaces, or grass meshes at this height.
 * Per-cell Far keeps complete 3D source owners and public paths. */
export function drawMulyankaOuterOverview(s:Survey,showArchiveShells=true){
 drawSourceBeds(s,undefined,true);
 if(!showArchiveShells)return;
 for(const [id,parts] of Object.entries(source.groups))for(const p of parts)
  for(const t of p.roof)s.tri("overview-mulyanka."+id+"."+p.src.partId,"sourceFootprint","roof",
   link(t[0]!,.042),link(t[1]!,.042),link(t[2]!,.042),up);
}