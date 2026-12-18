import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {roadSign} from "../../../../../signs/public-street-signs";
import generated from "./crossings.generated.json";

type Box=readonly [number,number,number,number];
type Triangle=readonly [XZ,XZ,XZ];
type Fragment={readonly id:string;readonly kind:"white"|"yellow"|"walk";readonly triangles:readonly Triangle[]};
const cells=generated.cells as unknown as Readonly<Record<string,readonly Fragment[]>>;
const ink:Readonly<Record<Fragment["kind"],Ink>>={white:"roadPaintHistoricWhite",yellow:"roadPaintFadedYellow",walk:"footwayLinkPaving"};
export const westKamskayaCrossingEvidence=generated;
export const westKamskayaCrossingBounds=generated.bounds as unknown as Readonly<Record<string,Box>>;

/** Two rendered paints, four registered shared signs, and one short western
 * public approach. It never replaces existing asphalt or generates a route
 * beyond the three original approach traces. */
export function drawWestKamskayaCrossings(d:Survey,cell?:string):number{
 let owners=0;
 for(const [owner,fs] of Object.entries(cells)){
  if(cell!==undefined&&owner!==cell)continue;
  for(const f of fs){
   const walk=f.kind==="walk",at=(p:XZ):XYZ=>[p[0],walk?.029:.047,p[1]];
   for(const [a,b,c] of f.triangles)d.tri("kondratovo.west-kamskaya.crossing."+f.id,walk?"signedWesternCrossingApproach":"publicRoadCrossingPaint",ink[f.kind],at(a),at(b),at(c),[0,1,0]);
   owners++;
  }
 }
 for(const s of generated.signs){
  if(cell!==undefined&&cell!==s.owner)continue;
  const [x,z]=s.at as [number,number],k="kondratovo.west-kamskaya.crossing."+s.crossing+".pole."+s.side,a=s.yaw*Math.PI/180;
  roadSign(d,k+".front","crossing",x,z,s.yaw,true,s.estimatedHeightM);
  // The return plate clears the single post cylinder and sleeve. At .06m
  // the cylinder reaches through the back artwork at street level.
  const rear=.090;
  roadSign(d,k+".reverse","crossing",x-rear*Math.sin(a),z-rear*Math.cos(a),s.yaw+180,false,s.estimatedHeightM);
  owners++;
 }
 return owners;
}
