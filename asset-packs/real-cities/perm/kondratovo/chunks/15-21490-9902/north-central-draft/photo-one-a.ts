import {type XYZ,type XZ} from "../../../../../construction/observed-model";
import {exterior,frontage} from "./exterior";
import type {RoughFootprint,RoughProfile} from "../../../construction/rough-owner";
/** No source height exists at this address. Tree crowns obscure both of the closest
 * street cameras. Two *different* 2025 obliques (41 and 68 m) see the same south
 * gable, hip break and chimney. Independent bearing intersections land on #1A,
 * not on the adjacent 3 m outbuilding. Dimensions below are working estimates. */
export const oneAStreetEvidence=[
 {station:"1408406307_648975243_23_1759223483",at:[-32.83758,213.73311],yaw:42.21545,pitch:2.80658,hfov:27,gable:[364,101],hip:[122,78],stack:[65,91]},
 {station:"1408415768_648973783_23_1759223469",at:[61.00076,228.21249],yaw:-75.02219,pitch:1.71601,hfov:27,gable:[447,111],hip:[524,117],stack:[575,116]},
] as const;
export function photoOneA(source:RoughFootprint,profile:RoughProfile){
 return exterior(source,profile,(s,shift)=>{
  const raw=source.parts[0]!.polys[0]!.rings[0]!,P:XZ[]=raw.map(p=>[p[0]/100,p[1]/100]);
  const f=frontage(s,shift,P[4]!,P[3]!,"nc1a"),h=4.75;
  // Actual L-shaped source edges, not a bounding rectangle with a roof spilling over its notch.
  const loc=(p:XZ,y:number):XYZ=>[p[0]-shift[0],y,p[1]-shift[1]];
  const plan=(u:number,v:number,y:number):XYZ=>f.at(u,y,-v);
  const corners=P.map(p=>loc(p,h)),[p0,p1,p2,p3,p4,p5]=corners as [XYZ,XYZ,XYZ,XYZ,XYZ,XYZ];
  const G=plan(8.42,0,8.85),T=plan(7.43,8.35,9.12),left=plan(2.40,6.88,8.33),right=plan(13.45,7.05,8.30),valley=plan(3.20,3.8,6.04);
  const roof=(id:string,a:XYZ,b:XYZ,c:XYZ)=>s.tri("nc1a.roof."+id,"compoundPitchedRoof","brownSlateRoof",a,b,c,[0,1,0]);
  roof("backA",p5,p0,T);roof("backB",p0,right,T);roof("backC",p5,T,left);roof("hipWest",p4,p5,left);
  roof("valleyA",p4,left,valley);roof("valleyB",left,T,valley);roof("valleyC",valley,T,G);roof("valleyD",p4,valley,G);
  roof("southEast",G,T,p2);roof("notch",p3,G,p2);roof("east",T,right,p2);roof("return",p2,right,p1);roof("hipEast",p1,right,p0);
  s.tri("nc1a.face.gable","brickGable","rust",p4,p3,G,[f.n[0],0,f.n[1]]);
  if(s.lod!=="far")for(const [i,t] of [p4,p3].entries())s.rod("nc1a.gable.trim."+i,"gableFascia","sill",t,G,.044,.044,5);
  // The two bearings hit the outer face at the rear eave: place the 0.8 m stack a half-width inward.
  const cx=-7.79-shift[0],cz=254.86-shift[1];
  // Stack is close to the back eave. Embed the masonry in the volume instead of
  // dangling it from the nominal ridge height; only the outer silhouette is modelled.
  s.box("nc1a.chimney","roofStack","rust",[cx,7.00,cz],f.u,f.n,.77,4.65,.71);
  s.box("nc1a.chimney.cap","stackCap","darkBrick",[cx,9.35,cz],f.u,f.n,.88,.13,.82);
  function glass(front:typeof f,key:string,u:number,cy:number,w:number,hh:number){
   front.pane(key+".frame","sill",u-w/2-.055,u+w/2+.055,cy-hh/2-.065,cy+hh/2+.065,.027,"windowFrame");
   front.pane(key+".glass","curtain",u-w/2,u+w/2,cy-hh/2,cy+hh/2,.045,"windowPane");
   if(s.lod==="near")front.pane(key+".mullion","sill",u-.027,u+.027,cy-hh/2,cy+hh/2,.051,"windowMullion");}
  glass(f,"upper",8.22,3.72,1.08,1.27);
  f.pane("gableVent","deepBrick",8.29,8.55,7.19,7.50,.032,"gableVent");
  const west=frontage(s,shift,P[5]!,P[4]!,"nc1aw");glass(west,"first",west.len*.54,3.36,1.46,1.27);
  return {facadeEvidence:"public obliques from 41 and 68 metres resolve reddish brick, intersecting dark pitched roof, gable and chimney; unobserved facades neutral",
   photoEstimated:1,sourceHeights:0,inferredHeights:1,footprintsOnly:0,sourceHeight:"not recorded",reviewedStreetCameras:2,estimatedEaveM:h,estimatedRidgeM:9.12,estimatedRoofTipM:9.415,maxHeightM:9.415};
 },4.75);
}

