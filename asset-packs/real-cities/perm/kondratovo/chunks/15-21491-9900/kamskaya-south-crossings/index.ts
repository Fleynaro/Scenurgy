import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {roadSign} from "../../../../../signs/public-street-signs";
import generated from "./crossings.generated.json";

type Box=readonly [number,number,number,number];
type Triangle=readonly [XZ,XZ,XZ];
type Fragment={readonly id:string;readonly kind:"white"|"yellow"|"weld";readonly triangles:readonly Triangle[]};
const cells=generated.cells as unknown as Readonly<Record<string,readonly Fragment[]>>;
const ink:Readonly<Record<Fragment["kind"],Ink>>={white:"roadPaintHistoricWhite",yellow:"roadPaintFadedYellow",weld:"roadWingTarmac"};
export const kamskayaSouthCrossingEvidence=generated;
export const kamskayaSouthCrossingBounds=generated.bounds as unknown as Readonly<Record<string,Box>>;

/** Existing asphalt remains at its original elevation. This restores only the
 * source's clipped public bend and native procedural paint/signs at the two
 * positively distinguished crossings. No access through the fenced east lots. */
export function drawKamskayaSouthCrossings(s:Survey,cell?:string,overview=false):number{
 let n=0;
 for(const [owner,fs] of Object.entries(cells)){
  if(cell!==undefined&&owner!==cell)continue;
  for(const f of fs){
   const weld=f.kind==="weld";
   if(overview&&!weld)continue;
   const at=(p:XZ):XYZ=>[p[0],weld?.025:.043,p[1]];
   for(const [a,b,c] of f.triangles)s.tri("kondratovo.southern-kamskaya.crossing."+f.id+"."+owner,weld?"surveyedPublicAsphaltWeld":"publicRoadCrossingPaint",ink[f.kind],at(a),at(b),at(c),[0,1,0]);
   n+=f.triangles.length;
  }
 }
 if(!overview)for(const p of generated.signs){
  if(cell!==undefined&&cell!==p.owner)continue;
  const [x,z]=p.at as [number,number],a=p.yaw*Math.PI/180,key="kondratovo.southern-kamskaya.crossing."+p.crossing+".pole"+p.side;
  roadSign(s,key+".front","crossing",x,z,p.yaw,true,p.estimatedHeightM);
  roadSign(s,key+".reverse","crossing",x-.09*Math.sin(a),z-.09*Math.cos(a),p.yaw+180,false,p.estimatedHeightM);
  n++;
 }
 return n;
}
