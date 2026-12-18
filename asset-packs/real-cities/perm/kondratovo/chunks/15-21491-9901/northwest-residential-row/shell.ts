import {Survey,observedCard,type XZ} from "../../../../../construction/observed-model";

/** A source envelope is compiled once and never reshaped by LOD or the camera. All coordinates are ENU metres. */
export interface Shell { id:string;stitchAreaM2:number; bounds:number[]; sources:{tile:string;index:number;part:string;height:number}[];walls:number[][];tops:number[][]; }
/** Draw only exposed surface strips. Walls point out of a counterclockwise solid (holes reversed).
 * @param d destination; @param data immutable source shell; @param local optional standalone-card origin. */
export function drawShell(d:Survey,data:Shell,local:XZ=[0,0]){
 const [ox,oz]=local,k="kondratovo.northwest.b"+data.id;
 for(const [a,b,x,z,X,Z] of data.walls as [number,number,number,number,number,number][]){
   d.quad(k+".wall","archivedBuildingWall","stone",[x-ox,a,z-oz],[X-ox,a,Z-oz],[X-ox,b,Z-oz],[x-ox,b,z-oz],[Z-z,0,x-X]);
 }
 for(const [h,x,z,X,Z,u,v] of data.tops as [number,number,number,number,number,number,number][]){
   d.tri(k+".roof","archivedBuildingCap","roof",[x-ox,h,z-oz],[X-ox,h,Z-oz],[u-ox,h,v-oz],[0,1,0]);
 }
}
/** Separate frozen builder for a source building, rather than a variant of another house. */
export function sourceEnvelope(data:Shell){
 const [x,z,X,Z]=data.bounds as [number,number,number,number],center:XZ=[(x+X)/2,(z+Z)/2];
 return {data,cell:"x"+Math.floor(center[0]/96)+"-z"+Math.floor(center[1]/96),card:observedCard("perm-kondratovo-archive-"+data.id,"Кондратово · "+data.id,"Пермь / Кондратово / Жилые дома","Архивная оболочка без уточнения фасада",lod=>{const s=new Survey(lod);drawShell(s,data,center);return s.model();})};
}

