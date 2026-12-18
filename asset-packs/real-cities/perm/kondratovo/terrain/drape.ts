import type {GalleryMesh} from "@scenurgy/asset-sdk";
import {barycentric,finiteGridCandidates,planeHeight,type XYZ} from "./field";
export type Box=readonly [number,number,number,number];
/** Clip in plan but interpolate the mapped layer's own height too, preserving a curb and the
 * relative paint lift. Every resulting face sits on ONE DEM triangle; long streets don't cut
 * through a hill or hang along the line between their distant endpoints. */
function cut(r:readonly XYZ[],side:(p:XYZ)=>number):XYZ[]{const out:XYZ[]=[];let a=r.at(-1);if(!a)return out;
 let s=side(a);for(const b of r){const t=side(b);if((s<0)!==(t<0)){const u=s/(s-t);out.push([a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1]),a[2]+u*(b[2]-a[2])]);}
 if(t>=0)out.push(b);a=b;s=t;}return out;}
export function drape(mesh:GalleryMesh,box:Box):GalleryMesh|undefined{
 const data:number[]=[],ns:number[]=[],idx:number[]=[],ranges:NonNullable<GalleryMesh["surfaces"]>[number][]=[];
 const vertex=(i:number):XYZ=>[mesh.positions[i*3]!,mesh.positions[i*3+1]!,mesh.positions[i*3+2]!];
 let rindex=0;for(let k=0;k<mesh.indices.length;k+=3){
  const r=mesh.surfaces;while(r&&rindex+1<r.length&&k>=r[rindex]!.firstIndex+r[rindex]!.indexCount)rindex++;
  const range=r?.[rindex],start=idx.length;
  let poly:XYZ[]=[vertex(mesh.indices[k]!),vertex(mesh.indices[k+1]!),vertex(mesh.indices[k+2]!)];
  if(poly.every(p=>p[0]<box[0])||poly.every(p=>p[0]>box[2])||poly.every(p=>p[2]<box[1])||poly.every(p=>p[2]>box[3]))continue;
  for(const bound of [(p:XYZ)=>p[0]-box[0],(p:XYZ)=>box[2]-p[0],(p:XYZ)=>p[2]-box[1],(p:XYZ)=>box[3]-p[2]])poly=cut(poly,bound);
  if(poly.length<3)continue;
  const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[2]);
  for(const cell of finiteGridCandidates([Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)])){
   let part=poly;for(const j of [0,1,2] as const){part=cut(part,p=>barycentric(cell,p[0],p[2])[j]);if(part.length<3)break;}
   const at=(p:XYZ):XYZ=>[p[0],p[1]+planeHeight(cell,p[0],p[2]),p[2]];
   if(part.length<3)continue;const a=at(part[0]!);
   for(let n=1;n<part.length-1;n++){let b=at(part[n]!),c=at(part[n+1]!);
    const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2],x=c[0]-a[0],y=c[1]-a[1],z=c[2]-a[2];
    let nx=v*z-w*y,ny=w*x-u*z,nz=u*y-v*x;const l=Math.hypot(nx,ny,nz);if(l<1e-7)continue;if(ny<0){[b,c]=[c,b];nx=-nx;ny=-ny;nz=-nz;}
    const i=data.length/3;data.push(...a,...b,...c);idx.push(i,i+1,i+2);for(let n=0;n<3;n++)ns.push(nx/l,ny/l,nz/l);
   }}
  if(range&&idx.length>start){const old=ranges.at(-1);if(old&&old.part===range.part)ranges[ranges.length-1]={...old,indexCount:old.indexCount+idx.length-start};
    else ranges.push({...range,firstIndex:start,indexCount:idx.length-start});}
 }
 if(!idx.length)return;return {...mesh,positions:new Float32Array(data),normals:new Float32Array(ns),indices:data.length/3>65535?new Uint32Array(idx):new Uint16Array(idx),...(mesh.surfaces?{surfaces:ranges}:{})};
}
/** Rigid translation is done per authored building BEFORE different houses can be batched. */
export function onFoundation(mesh:GalleryMesh,lift:number):GalleryMesh{const positions=mesh.positions.slice();for(let i=1;i<positions.length;i+=3)positions[i]=positions[i]!+lift;return {...mesh,positions};}
