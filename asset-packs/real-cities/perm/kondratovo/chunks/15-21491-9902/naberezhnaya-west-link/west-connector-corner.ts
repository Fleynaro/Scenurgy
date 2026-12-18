import type {Survey,XYZ,Ink,XZ} from "../../../../../construction/observed-model";
import source from "./west-connector-corner.json";
export const westConnectorCorner=source;
export const westConnectorCornerCell="x5-z1";
const key="kondratovo.slobCorner.";
const up:XYZ=[0,1,0];
const turfY=.013;

export function drawWestConnectorCorner(s:Survey,activeGameCell?:string,overview=false){
 if(activeGameCell&&activeGameCell!==westConnectorCornerCell)return;
 const at=(p:readonly number[]):XYZ=>[p[0]!,turfY,p[1]!];
 for(const [a,b,c] of source.lawn)
  s.tri(key+"lawn","visibleGrassAtStreetJunction","roadsideTurf",at(a!),at(b!),at(c!),up);
 if(overview||s.lod==="far")return;
 // A ground-rooted row, not curbs floating over or biting into the carriageway.
 for(const [i,[x,z,tx,tz,w,d,h]] of source.wornCurb.entries()){
  const u:XZ=[tx!,tz!],v:XZ=[-tz!,tx!];
  const ink:Ink=i%5===1?"seamConcrete":i%3===0?"stone":"panelConcrete";
  s.box(key+"curb","lowBrokenRoadsideCurb",ink,[x!,turfY+h!/2,z!],u,v,w!,h!,d!);
 }
 for(const [x,z,r,h,i] of source.tufts){
  if(s.lod==="mid"&&i!%5!==0)continue;
  const count=s.lod==="near"?3:2;
  for(let j=0;j<count;j++){
   const a=r!+j*2.39,c=Math.cos(a),r0=Math.sin(a),w=.020-.003*j;
   const p:XYZ=[x!-r0*w,turfY,z!+c*w],q:XYZ=[x!+r0*w,turfY,z!-c*w];
   const m:XYZ=[x!+c*h!*.28,turfY+h!,z!+r0*h!*.28];
   const ink:Ink=(i!+j)%7===0?"canopyFadedOchre":j===1?"leaf2":"leaf3";
   s.tri(key+"grass","shortGroundRootedGrass",ink,p,q,m,[c,.4,r0]);
   if(s.lod==="near")s.tri(key+"grass","shortGroundRootedGrass",ink,q,p,m,[-c,.3,-r0]);
  }
 }
}
