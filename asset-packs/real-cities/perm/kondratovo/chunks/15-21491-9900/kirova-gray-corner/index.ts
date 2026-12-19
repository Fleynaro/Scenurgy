import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {wallFrame,type SourceShell} from "../kamskaya-south-frontages/facade-frame";

/** Publicly visible gray building only: two archive fragments, two views of
 * the exterior, no assumption about its use or what is on the other walls. */
export const kirovaGrayCornerEvidence={
 id:"3905253520",source:[["15/21490/9901",1261],["15/21490/9902",1423]],
 stations:[1759222530,1759222534],peakM:3,front:5,clipWalls:[1,7],tileGapM:.04,
 supportedDoorFraction:.16,observedVentFraction:.745,
} as const;

export function drawKirovaGrayCorner(d:Survey,id:string,g:SourceShell,o:XZ):boolean{
 const p=kirovaGrayCornerEvidence;
 if(id!==p.id||g.walls.length!==8||g.tops.length!==4||g.plans.length||
   g.walls.some(([lo,hi])=>lo!==0||hi!==p.peakM)||g.tops.some(([y])=>y!==p.peakM))return false;
 const k="kondratovo.kirova.gray-corner.b"+id;
 const panel=(name:string,seg:readonly number[],front:boolean)=>{
  const {face,len}=wallFrame(d,k+"."+name,seg,o);
  face("plinth","observedKirovaCornerPlinth","seamConcrete",0,len,0,.24);
  face("render","observedKirovaGrayPaintedWall","baseGray",0,len,.24,2.52);
  // Broad flat fascia seen from both pavement-side stations.
  face("fascia-joint","observedKirovaRoofJoint","shopCharcoal",0,len,2.52,2.575);
  face("fascia","observedKirovaBroadGrayFascia","civicFoundation",0,len,2.575,3);
  if(!front||d.lod==="far")return;
  const door=len*p.supportedDoorFraction,vent=len*p.observedVentFraction;
  face("door-opening","observedKirovaBlueUtilityDoorReveal","black",door-.33,door+.33,.022,1.42,.012);
  face("door-leaf","observedKirovaBlueUtilityDoor","darkBlue",door-.268,door+.268,.052,1.35,.023);
  face("vent-frame","observedKirovaVentFrame","civicFoundation",vent-.403,vent+.403,1.61,2.465,.012);
  face("vent-panel","observedKirovaRecessedVent","shopCharcoal",vent-.338,vent+.338,1.665,2.41,.024);
  if(d.lod==="near"){
   face("door-hardware","observedKirovaDoorHandle","zinc",door+.18,door+.21,.56,.655,.033);
   for(let j=0;j<7;j++){
    const y=1.733+j*.093;
    face("vent-blade"+j,"observedKirovaExteriorVentLouver","darkBlue",vent-.326,vent+.326,y,y+.033,.032);
   }
  }
 };
 for(const [i,w] of g.walls.entries())if(i!==p.clipWalls[0]&&i!==p.clipWalls[1])panel("wall"+i,w,i===p.front);
 const [,,A,B,C,D]=g.walls[p.clipWalls[0]]!, [,,E,F,G,H]=g.walls[p.clipWalls[1]]!;
 // Never redraw the two long internal cut edges. These 4cm strips are just
 // the exterior end points of the exact native pair, not switched coordinates.
 panel("wall-east-stitch",[0,3,A!,B!,G!,H!],false);
 panel("wall-west-stitch",[0,3,E!,F!,C!,D!],false);
 const point=(x:number,z:number):XYZ=>[x-o[0],p.peakM,z-o[1]];
 const roof=(tag:string,a:XYZ,b:XYZ,c:XYZ)=>d.tri(k+"."+tag,"observedKirovaFlatCap","weatheredAnthraciteRoof",a,b,c,[0,1,0]);
 for(const [,a,b,e,f,c,h] of g.tops)roof("roof",point(a!,b!),point(e!,f!),point(c!,h!));
 roof("roof-stitch",point(A!,B!),point(C!,D!),point(E!,F!));
 roof("roof-stitch",point(A!,B!),point(E!,F!),point(G!,H!));
 return true;
}