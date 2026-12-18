import type {Survey,XZ,XYZ} from "../../../../construction/observed-model";
import {trafficCrossingPole} from "../../../../signs/public-signal";
import {kamskayaVergeAxis} from "../15-21491-9902/northeast-kamskaya-verges/observations";
import {guidanceOffset,kamskayaGuidancePoles,kamskayaGuidanceRuns} from "./evidence";
export {guidanceWitness,kamskayaGuidanceRoad,kamskayaGuidancePoles,kamskayaGuidanceRuns} from "./evidence";
const up:XYZ=[0,1,0];
const prefix="kondratovo.ne.kamskayaLead.";
const y=.039;
const grid=96;
export const northeastKamskayaGuidanceCells:ReadonlySet<string>=new Set(["x2-z1","x2-z2"]);
const station=(z:number,axis:readonly (readonly [number,number])[],by:0|1):number=>{
 const other=1-by as 0|1, at=axis.findIndex(v=>v[by]>z);
 if(at===0)return axis[0]![other];if(at<0)return axis.at(-1)![other];
 const a=axis[at-1]!,b=axis[at]!,t=(z-a[by])/(b[by]-a[by]);
 return a[other]+t*(b[other]-a[other]);
};
function w(z:number,offset:number):XYZ {
 return [station(z,kamskayaVergeAxis,1)+station(z,guidanceOffset,0)+offset,y,z];
}
const cutlines=[...new Set([...kamskayaVergeAxis.map(q=>q[1]),...guidanceOffset.map(q=>q[0])])].sort((a,b)=>a-b);
function drawRun(d:Survey,cell?:string):number{
 let segments=0;
 for(const run of kamskayaGuidanceRuns)for(const [i,[start,end]] of run.ranges.entries()){
  const x=2,z=Math.floor(start/grid),key="x"+x+"-z"+z;
  if(cell!==undefined&&key!==cell)continue;
  // Split on source/paint control stations to follow the real bends.
  // All confirmed sections sit wholly on one side of the game-cell seam.
  const breaks=[start,...cutlines.filter(v=>v>start&&v<end),end];
  const half=run.appearance==="solid"?.061:.054,ink=run.appearance==="solid"?"roadPaintHistoricWhite":"roadPaintFadedWhite";
  const part=prefix+"white."+run.id+"."+i;
  for(let n=1;n<breaks.length;n++){
   const a=breaks[n-1]!,b=breaks[n]!;
   if(d.lod==="near"&&run.appearance==="dash"&&n===1){
    const c=w(a+.046,half),e=w(a,-half),f=w(a,half-.019);
    d.tri(part,"publicLongitudinalPaint",ink,e,f,c,up);
    d.quad(part,"publicLongitudinalPaint",ink,e,c,w(b,half),w(b,-half),up);
   }else d.quad(part,"publicLongitudinalPaint",ink,w(a,-half),w(a,half),w(b,half),w(b,-half),up);
  }
  segments++;
 }
 return segments;
}
export function drawNortheastKamskayaGuidance(d:Survey,cell?:string):{whiteSpans:number;poles:number}{
 if(cell!==undefined&&!northeastKamskayaGuidanceCells.has(cell))return {whiteSpans:0,poles:0};
 let poles=0;
 const whiteSpans=drawRun(d,cell);
 for(const p of kamskayaGuidancePoles){
  if(cell!==undefined&&p.cell!==cell)continue;
  const [e,n]=p.enu,id=prefix+"pole."+p.id;
  // The mapped outer side is not necessarily the same curb setback on
  // both sides. A small buried sleeve fixes the vertical contact of the
  // visible standard public mast; no plot, fence or walk is repositioned.
  d.rod(id+".footing","signalPoleFooting","panelConcrete",[e,-.135,n],[e,.034,n],.148,.130,d.lod==="near"?8:6);
  trafficCrossingPole(d,id,{east:e,north:n,vehicleYaw:p.vehicleYaw,pedestrianYaw:p.pedestrianYaw,
   signHeight:p.signHeight,greenHeight:p.greenHeight,pedRedHeight:p.pedRedHeight},false,{reverseVehicle:true});
  poles++;
 }
 return {whiteSpans,poles};
}
