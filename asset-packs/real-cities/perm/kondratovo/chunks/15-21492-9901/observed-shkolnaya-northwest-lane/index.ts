import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export const shkolnayaNorthwestLaneSource=source;
export const shkolnayaNorthwestLaneBounds=baked.bounds;
export const shkolnayaNorthwestLaneMetrics={
 sourceRoadId:baked.sourceRoadId,roadLengthM:baked.roadLengthM,roadM2:baked.roadM2,
 westJoin:baked.westJoin,walks:baked.walks,otherEndpointLateralM:baked.otherEndpointLateralM,
 overlapExistingM2:baked.overlapExistingM2,
};
const layers:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=baked.cells;

export function drawShkolnayaNorthwestLane(s:Survey,cell?:string){
 let road=0,walk=0;
 for(const [id,lots] of Object.entries(layers)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [src,tris] of Object.entries(lots)){
   const driving=src.startsWith("lane-"),y=driving?.028:.061;
   const p=(a:number[]):XYZ=>[a[0]!/1000,y,a[1]!/1000];
   for(const [a,b,c] of tris){
    s.tri("kondratovo.shkolnaya.northwestLane."+src+"."+id,
      driving?"observedStreetDriveSurface":"signedOutdoorFootway",driving?"roadWingTarmac":"footwayLinkPaving",p(a!),p(b!),p(c!),[0,1,0]);
    if(driving)road++;else walk++;
   }
  }
 }
 return {road,walk};
}