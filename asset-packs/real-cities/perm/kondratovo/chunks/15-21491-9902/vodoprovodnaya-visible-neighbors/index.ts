import {Survey,type XYZ} from "../../../../../construction/observed-model";
import {vodBlueWhiteVolume,vodBlueWhiteVolumeSource} from "./g6798536654";
import {vodMutedBrickVolume,vodMutedBrickVolumeSource} from "./g1562720929";
import parking from "./parking.source.json";

export const vodVisibleNeighborsSource=[vodBlueWhiteVolumeSource,vodMutedBrickVolumeSource] as const;
export const vodVisibleNeighborsParking=parking;
export const vodVisibleNeighborsOwners=[vodBlueWhiteVolume,vodMutedBrickVolume] as const;
export const vodVisibleNeighborsCards=[vodBlueWhiteVolume.card,vodMutedBrickVolume.card] as const;
const occupants={"x7-z5":[vodBlueWhiteVolume],"x5-z5":[vodMutedBrickVolume]} as const;
export const vodVisibleNeighborsCellBounds={
 "x5-z5":[464.20,462.65,500.77,503.31],
 "x7-z5":[682.70,547.77,703.59,576.00],
 "x7-z6":[680.44,576.00,716.00,588.43],
} as const;
const covering:Readonly<Record<string,number[][][]>>=parking.triangles;
const pts=(p:number[]):XYZ=>[p[0]!/1000,.025,p[1]!/1000];
/** Render the two confirmed owners and the source parking polygon. No cars,
 * paint from 2025 roadworks, curb opening or route beyond the surveyed lot. */
export function drawVodVisibleNeighbors(s:Survey,activeGameCell?:string,overview=false,panorama=true){
 let owners=0,parkingTriangles=0;
 for(const [cell,list] of Object.entries(occupants)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const o of list){o.place(s,panorama&&!overview?"panorama":"archive");owners++;}
 }
 for(const [cell,tris] of Object.entries(covering)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [a,b,c] of tris){
   s.tri("kondratovo.vodParking210717."+cell,"observedParkingSurface","roadWingTarmac",pts(a!),pts(b!),pts(c!),[0,1,0]);
   parkingTriangles++;
  }
 }
 return {owners,parkingTriangles};
}