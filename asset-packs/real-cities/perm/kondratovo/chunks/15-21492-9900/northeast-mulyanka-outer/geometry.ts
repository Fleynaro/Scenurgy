import {drawPodlesnayaSurveyCross,podlesnayaSurveyCrossBounds} from "../../15-21493-9900/podlesnaya-surveyed-crossing";
import {drawStroiteleyCourtTriangle,stroiteleyCourtTriangleBounds} from "../stroiteley-court-triangle";
import {drawPodlesnayaEastCrest,podlesnayaEastCrestBounds} from "../../15-21493-9899/podlesnaya-east-crest-walk";
import {drawPodlesnayaPedestrianSeam,podlesnayaPedestrianSeamBounds} from "../../15-21493-9900/podlesnaya-pedestrian-seam";
import {drawGreySouthWalk,greySouthWalkBounds} from "../../15-21493-9899/podlesnaya-grey-south-walk";
import {drawGreyPanelGround,greyPanelBounds} from "../../15-21493-9899/podlesnaya-paired-grey-west";
import {drawPodlesnayaWestGround,podlesnayaWestBounds} from "../../15-21493-9899/podlesnaya-west-residence-public";
import {drawPodlesnayaLongSouthGround,podlesnayaLongSouthBounds} from "../../15-21493-9899/podlesnaya-long-south-front";
import {podlesnayaNorthPanelBounds} from "../../15-21493-9899/podlesnaya-north-paired-panels";
import {drawKufoninaNorthCrossPageStreet,kufoninaNorthCrossPageBounds} from "../../15-21493-9899/kufonina-north-crosspage-homes";
import {drawNorthPhotoFieldGround,northPhotoFieldBounds} from "../northeast-photo-field-edge";
import {drawYablokovaNorthForkSurfaces,yablokovaNorthForkBounds} from "../../15-21492-9899/northeast-yablokova-north-fork";
import {drawKufoninaWoodland,kufoninaWoodlandBounds} from "../../15-21493-9900/northeast-kufonina-woodland-walk";
import {drawEastResidentialGround,eastResidentialBounds} from "../../15-21493-9900/northeast-mulyanka-east-residential";
import {drawEastOriginalFootway,eastOriginalFootwayBounds} from "../northeast-mulyanka-east-footway";
import {drawNorthCorridorRoads,northCorridorBounds} from "../northeast-mulyanka-boundary-extension";
import {baseFacadeStyle,paintBaseFacade,type BaseFacadeEvidence} from "../../../construction/base-facade";
import type {Survey, XZ, XYZ, Ink} from "../../../../../construction/observed-model";
import {drawShkolnayaEdgeFace,drawShkolnayaEdgeApproaches,shkolnayaEdgeWalkBounds} from "./observed-shkolnaya-edge";
import {drawMulyankaWestWall,drawMulyankaWestObservedGround,mulyankaWestObservedBounds} from "./observed-mulyanka-west";
import {drawMulyankaNorthPublicEdge,mulyankaNorthVergeBounds,roofInkAtNorthVerge} from "./observed-mulyanka-north-verge";
import {drawNorthBoundaryArchiveRoads,northBoundaryArchiveBounds} from "../northeast-mulyanka-boundary-extension";
import source from "./source.json";
import {drawKrasavinskayaInnerCourt,krasavinskayaInnerCourtBounds} from "../observed-krasavinskaya-inner-court";
import {drawKrasavinskayaWestWalks,krasavinskayaWestWalkBounds} from "../observed-krasavinskaya-west-crosswalks";
import {drawKrasavinskayaParkSeam,drawKrasavinskayaWalkLawn,krasavinskayaWalkLawnBounds} from "../observed-krasavinskaya-walk-lawn";
import {drawKrasavinskayaConstructionFence,krasavinskayaConstructionFenceBounds} from "../observed-krasavinskaya-construction-front/fence";
import {drawKrasavinskayaNorthParcelPaths,krasavinskayaNorthParcelPathBounds} from "../observed-krasavinskaya-north-parcels";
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
export function drawSourceEnvelope(d:Survey,id:Owner,body:Ink,cell?:string,detail=true):boolean{
 if(cell!==undefined&&cell!==ownerCell(id))return false;
 for(const part of source.groups[id]){
  const key="kondratovo.mulyanka."+id+"."+part.src.partId;
  const observed:Readonly<Record<string,BaseFacadeEvidence>>={
   "5413008086":{wall:"chalk",accent:"yablokovaMuralOlive",accentPattern:"vertical-bays",glass:"glass3",basis:"1408538750,1408532792"},
   "5413011396":{wall:"chalk",accent:"terra",accentPattern:"vertical-bays",glass:"glass3",basis:"1408530533,1408528974"},
   "5170197746":{wall:"chalk",accent:"weatheredGreenRoof",accentPattern:"vertical-bays",glass:"glass3",basis:"1408535829,1408537723"},
  };
  const style=baseFacadeStyle(id,part.h,undefined,part.h<3.25?"urban-structure":undefined,observed[id]);
  for(const roof of part.roof)d.tri(key+".roof","sourceRoof",detail?(roofInkAtNorthVerge(id)??style.roof):"roof",link(roof[0]!,part.h),link(roof[1]!,part.h),link(roof[2]!,part.h),up);
  for(const [ringIndex,ring] of part.rings.entries()){
   const winding=Math.sign(ring.reduce((s,p,i)=>{const q=ring[(i+1)%ring.length]!;return s+p[0]!*q[1]!-p[1]!*q[0]!;},0));
   // Winding includes any holes; they face into their own courtyard.
   for(let i=0;i<ring.length;i++){
    const p=ring[i]!,q=ring[(i+1)%ring.length]!,dx=q[0]!-p[0]!,dz=q[1]!-p[1]!,n=Math.hypot(dx,dz);
    if(n<.001)continue;
    const sign=ringIndex===0?winding:-winding,out:XYZ=[sign*dz/n,0,-sign*dx/n];
    const a=link(p,0),b=link(q,0),face=key+".facade."+i;
    if(detail){
     const wall={a:[a[0],a[2]] as XZ,b:[b[0],b[2]] as XZ,n:[out[0],out[2]] as XZ,h:part.h};
     if(!drawShkolnayaEdgeFace(d,id,part.src.partId,face,wall)&&!drawMulyankaWestWall(d,id,part.src.partId,face,wall))
      paintBaseFacade(d,{id:face,a:[a[0],a[2]],b:[b[0],b[2]],outward:[out[0],out[2]],top:part.h,blank:part.h<3.2},style);
    }
    else d.quad(face,"sourceWall",body,a,b,link(q,part.h),link(p,part.h),out);
   }
  }
 }
 return true;
}
type Key="lane"|"parking"|"walk"|"green";
const ground:Record<Key,readonly[Ink,number]>={lane:["roadWingTarmac",.029],parking:["roadWearDark",.028],walk:["footwayLinkPaving",.032],green:["roadsideTurf",.018]};
export function drawSourceBeds(d:Survey,cell?:string,roadsOnly=false){
 if(!roadsOnly)drawStroiteleyCourtTriangle(d,cell);
 if(!roadsOnly)drawYablokovaNorthForkSurfaces(d,cell);
 if(!roadsOnly)drawNorthBoundaryArchiveRoads(d,cell);
 if(!roadsOnly)drawNorthPhotoFieldGround(d,cell);
 if(!roadsOnly){drawShkolnayaEdgeApproaches(d,cell);drawMulyankaWestObservedGround(d,cell);drawMulyankaNorthPublicEdge(d,cell);}
 if(!roadsOnly){drawNorthCorridorRoads(d,cell);drawEastOriginalFootway(d,cell);}
 if(!roadsOnly){drawEastResidentialGround(d,cell);drawKufoninaWoodland(d,cell);drawKufoninaNorthCrossPageStreet(d,cell);drawPodlesnayaLongSouthGround(d,cell);}
 if(!roadsOnly)drawPodlesnayaWestGround(d,cell);
 if(!roadsOnly)drawGreyPanelGround(d,cell);
 if(!roadsOnly)drawGreySouthWalk(d,cell);
 if(!roadsOnly)drawPodlesnayaPedestrianSeam(d,cell);
 if(!roadsOnly)drawPodlesnayaEastCrest(d,cell);
 if(!roadsOnly)drawPodlesnayaSurveyCross(d,cell);
 if(!roadsOnly)drawKrasavinskayaNorthParcelPaths(d,cell);
 if(!roadsOnly)drawKrasavinskayaInnerCourt(d,cell);
 if(!roadsOnly)drawKrasavinskayaWestWalks(d,cell);
 if(!roadsOnly){drawKrasavinskayaWalkLawn(d,cell);drawKrasavinskayaParkSeam(d,cell);}
 if(!roadsOnly)drawKrasavinskayaConstructionFence(d,cell);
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
for(const [id,b] of Object.entries(shkolnayaEdgeWalkBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(mulyankaWestObservedBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(mulyankaNorthVergeBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(northBoundaryArchiveBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(northCorridorBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(eastOriginalFootwayBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(eastResidentialBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(kufoninaWoodlandBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(yablokovaNorthForkBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(krasavinskayaNorthParcelPathBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(krasavinskayaInnerCourtBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(krasavinskayaWestWalkBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(krasavinskayaWalkLawnBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(krasavinskayaConstructionFenceBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(northPhotoFieldBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(kufoninaNorthCrossPageBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(podlesnayaNorthPanelBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(podlesnayaSurveyCrossBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(podlesnayaEastCrestBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(podlesnayaPedestrianSeamBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(greySouthWalkBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(greyPanelBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(podlesnayaWestBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(podlesnayaLongSouthBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
for(const [id,b] of Object.entries(stroiteleyCourtTriangleBounds)){extend(id,b.slice(0,2));extend(id,b.slice(2));}
export const mulyankaOuterCellBounds:Readonly<Record<string,Bounds>>=Object.freeze(bounds);

/** Top-down city diagram only: retain exact footprint topology and road graph,
 * but not walls, parallel pedestrian surfaces, or grass meshes at this height.
 * Per-cell Far keeps complete 3D source owners and public paths. */
export function drawMulyankaOuterOverview(s:Survey,showArchiveShells=true){
 drawSourceBeds(s,undefined,true);
 // The complete north fork stays in actual LOD cells, not the global framing mesh.
 if(!showArchiveShells)return;
 for(const [id,parts] of Object.entries(source.groups))for(const p of parts)
  for(const t of p.roof)s.tri("overview-mulyanka."+id+"."+p.src.partId,"sourceFootprint","roof",
   link(t[0]!,.042),link(t[1]!,.042),link(t[2]!,.042),up);
}