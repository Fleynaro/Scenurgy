import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import data from "./generated.json";

export const shkolnayaCrossingSource=source;
export const shkolnayaCrossingMetrics=data.metrics;

const [a,b]=source.crossing.points,len=Math.hypot(b![0]!-a![0]!,b![1]!-a![1]!);
const ux=(b![0]!-a![0]!)/len,uz=(b![1]!-a![1]!)/len;
const height=(name:string,x:number,z:number)=>{
 if(name.startsWith("stripe-"))return .036;
 if(name!=="signed-edge-pad"&&name!=="signed-edge-joint")return .12;
 // The archived crossing reaches beyond the existing asphalt deck. Only
 // the real crossing axis is ramped from the deck to the existing walk.
 const along=(x-a![0]!)*ux+(z-a![1]!)*uz,{pavingRampStartM,pavingRampEndM}=data.metrics;
 const f=Math.max(0,Math.min(1,(along-pavingRampStartM)/(pavingRampEndM-pavingRampStartM)));
 return .026+.094*f;
};

export function drawObservedShkolnayaCrossing(s:Survey,cell?:string):number{
 if(cell!==undefined&&cell!==source.cell)return 0;
 let faces=0;
 for(const [name,triangles] of Object.entries(data.triangles)){
  const stripe=name.startsWith("stripe-"),n=+name.slice(7);
  const p=(a:number[]):XYZ=>{const x=a[0]!/1000,z=a[1]!/1000;return [x,height(name,x,z),z];};
  const tag="kondratovo.shkolnaya.crossing."+source.crossing.id+"."+name;
  // White is pigment from the observed crossing, not a copied photo or a new road.
  const ink=stripe?n===1||n===4?"roadPaintHistoricWhite":"roadPaintFadedWhite":"footwayLinkPaving";
  for(const [a,b,c] of triangles){
   s.tri(tag,stripe?"observedStreetZebra":"signedCrossingApproach",ink,p(a!),p(b!),p(c!),[0,1,0]);
   faces++;
  }
 }
 return faces;
}
