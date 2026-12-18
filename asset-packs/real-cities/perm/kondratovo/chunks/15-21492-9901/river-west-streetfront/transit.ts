import type {Ink,Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import source from "./transit.source.json";
import baked from "./transit.generated.json";

type Kind="road"|"platform"|"curb"|"stripe";
const cells:Readonly<Record<string,Readonly<Partial<Record<Kind,readonly number[][][]>>>>>=baked.cells;
const inks={
 road:["observedTurnaround","roadWingTarmac",.033],
 platform:["boardingFootway","footwayLinkPaving",.051],
 curb:["islandAndBoardingCurb","panelConcrete",.109],
 stripe:["archivedCrosswalkPaint","roadPaintHistoricWhite",.042]
} as const satisfies Record<Kind,readonly [string,Ink,number]>;
const owner="kondratovo.expansion.yablokova.transitTurnaround.";
export const transitEdgeBounds=baked.bounds;
export const transitMetrics=baked.metrics;
export const transitSource=source;

/** Source turning loop, its retained grass island, and the photographed public
 * boarding edge. Marked dimensions are in the standard ENU frame, never local
 * to a house or an authoring page. No gameplay, parked vehicles or road signs
 * charging on a separate route are assumed here. */
export function drawTransitEdge(s:Survey,cell?:string):void{
 for(const [id,p] of Object.entries(cells)){
  if(cell!==undefined&&id!==cell)continue;
  for(const kind of ["road","platform","curb","stripe"] as const){
   const [label,ink,h]=inks[kind],at=(p:number[]):XYZ=>[p[0]!/1000,h,p[1]!/1000];
   for(const [a,b,c] of p[kind]??[])s.tri(owner+kind+"."+id,label,ink,at(a!),at(b!),at(c!),[0,1,0]);
  }
 }
 if(s.lod==="far"||s.baseFacadeLod==="far")return;
 // Two observed poles; pictograms and text aren't legible across both views.
 const dir:XZ=[.54,.84],inward:XZ=[-.84,.54];
 for(const [i,[e,n]] of source.signPosts.entries()){
  const x=e!,z=n!,id="x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
  if(cell!==undefined&&id!==cell)continue;
  const key=owner+"post."+i;
  s.rod(key,"trafficSignPole","zinc",[x,.055,z],[x,2.1,z],.024);
  s.box(key,"unreadableSignPlate","zinc",[x,2.03,z],dir,inward,.27,.25,.024);
 }
}
