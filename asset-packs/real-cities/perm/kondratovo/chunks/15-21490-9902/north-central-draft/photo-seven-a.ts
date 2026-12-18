import type {XYZ,XZ} from "../../../../../construction/observed-model";
import type {RoughFootprint,RoughProfile} from "../../../construction/rough-owner";
import {exterior,frontage} from "./exterior";
/** Only the visible white lower mass, public end-wall apertures and its dominant grey gable.
 * The far greenery conceals the more complex upper silhouette, which is deliberately not copied
 * from another church. Small side wings retain their independent archive silhouette. */
export function photoSevenA(source:RoughFootprint,profile:RoughProfile){
 return exterior(source,profile,(s,shift)=>{
  const raw=source.parts[0]!.polys[0]!.rings[0]!;
  // Full main span from the actual south edge, and the two real north exterior corners.
  const pt=(i:number):XZ=>[raw[i]![0]/100,raw[i]![1]/100];
  const front=frontage(s,shift,pt(6),pt(5),"nc7a"),back=frontage(s,shift,pt(0),pt(7),"nc7ab");
  const ed=(f:typeof front):[XYZ,XYZ,XYZ]=>[f.at(0,6),f.at(f.len/2,8.85),f.at(f.len,6)];
  const a=ed(front),b=ed(back);
  s.tri("nc7a.gable.s","gable","chalk",...a,[front.n[0],0,front.n[1]]);
  s.tri("nc7a.gable.n","gable","chalk",...b,[back.n[0],0,back.n[1]]);
  s.quad("nc7a.slope.w","pitchedRoof","fadedZincRoof",a[0],b[2],b[1],a[1],[0,1,0]);
  s.quad("nc7a.slope.e","pitchedRoof","fadedZincRoof",a[1],b[1],b[0],a[2],[0,1,0]);
  // One small round-headed end window is legible on the south view. No entry or approach route is reconstructed.
  const x=front.len*.5,r=.63,c=6.01,steps=s.lod==="near"?12:s.lod==="mid"?7:4;
  front.pane("light.panel","smokeGlass",x-r,x+r,5.63,c,.028,"archedWindow");
  for(let k=0;k<steps;k++){
   const ta=Math.PI*k/steps,tb=Math.PI*(k+1)/steps;
   s.tri("nc7a.arch","archedWindow","smokeGlass",front.at(x,c,.028),front.at(x+r*Math.cos(ta),c+r*Math.sin(ta),.028),front.at(x+r*Math.cos(tb),c+r*Math.sin(tb),.028),[front.n[0],0,front.n[1]]);}
  if(s.lod!=="far")front.block("sill","sill",x,5.61,.062,1.52,.11,.14,"windowSill");
  return {facadeEvidence:"public south gable in two street views; upper landmark silhouette and hidden sides not resolved",reviewedStreetCameras:2,gableRidgeEstimateM:8.85,maxHeightM:8.85};
 });}
