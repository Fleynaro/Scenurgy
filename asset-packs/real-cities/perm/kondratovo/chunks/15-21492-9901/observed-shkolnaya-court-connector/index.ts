import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export const shkolnayaCourtConnectorSource=source;
export const shkolnayaCourtConnectorBounds=baked.bounds;
export const shkolnayaCourtConnectorInfo={
 paths:baked.paths,joins:baked.sourceJoins,areaM2:baked.groundM2,
 overlapExistingM2:baked.overlapExistingM2,jointGapM2:baked.jointGapM2,
};
const layers:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=baked.cells;

export function drawShkolnayaCourtConnector(s:Survey,cell?:string):number{
 let count=0;
 const p=(a:number[]):XYZ=>[a[0]!/1000,.054,a[1]!/1000];
 for(const [id,lots] of Object.entries(layers)){
  if(cell!==undefined&&cell!==id)continue;
  // Worn matte asphalt in the public views; dimensions of the axis are from
  // the source, not a reconstruction of parking or a new access right.
  for(const [src,tris] of Object.entries(lots))for(const [a,b,c] of tris){
   s.tri("kondratovo.shkolnaya.courtConnector."+src+"."+id,"surveyedCourtyardFootway","pavement",p(a!),p(b!),p(c!),[0,1,0]);
   count++;
  }
 }
 return count;
}