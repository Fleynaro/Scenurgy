import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import source from "./west-connector-verge.json";

export const westConnectorVerge=source;
export const westConnectorVergeCell="x5-z1";
const key="kondratovo.slobGreen.";
const up:XYZ=[0,1,0];
const layer=(p:readonly number[],y:number):XYZ=>[p[0]!,y,p[1]!];
const grassLevel=.015;

/** The public grass shoulder remains outside the installed road and visible fence.
 * The stem scatter is small-scale surface texture; it does not place individual
 * source trees, routes, or access points. */
export function drawWestConnectorVerge(s:Survey,activeGameCell?:string,overview=false){
 if(activeGameCell&&activeGameCell!==westConnectorVergeCell)return;
 for(const [tris,t,y,ink] of [[source.dirt,"weatheredUnpavedEdge",.009,"vergeDirtTread"],
    [source.turf,"seenGreenRoadside",grassLevel,"roadsideTurf"]] as const){
  for(const [a,b,c] of tris)s.tri(key+t,t,ink,layer(a!,y),layer(b!,y),layer(c!,y),up);
 }
 if(overview||s.lod==="far")return;
 for(const [x,z,rot,h,k] of source.tufts){
  if(s.lod==="mid"&&k!%4!==0)continue;
  const count=s.lod==="near"?3:2,material:Ink=k!%11<3?"canopyFadedOchre":k!%3?"leaf2":"leaf3";
  for(let j=0;j<count;j++){
   const a=rot!+j*2.39,c=Math.cos(a),r=Math.sin(a),w=.021-.003*j,H=h!*(1+j*.077);
   const p:XYZ=[x!-r*w,grassLevel,z!+c*w],q:XYZ=[x!+r*w,grassLevel,z!-c*w];
   const m:XYZ=[x!+c*H*.24,grassLevel+H,z!+r*H*.24];
   s.tri(key+"grass","smallGroundedGrassBlade",material,p,q,m,[c,.4,r]);
   if(s.lod==="near")s.tri(key+"grass","smallGroundedGrassBlade",material,q,p,m,[-c,.3,-r]);
  }
 }
}
