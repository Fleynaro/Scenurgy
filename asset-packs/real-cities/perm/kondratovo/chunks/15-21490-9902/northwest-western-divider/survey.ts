import type {XYZ,XZ} from "../../../../../construction/observed-model";
import {geoPoint} from "../../../coords";
import {solveParkingCentre} from "../../../construction/parking-observation";

/** These four centrelines are the original centimetre survey in metres. Only the verge,
 * metalwork and the missing gap between existing paved edges are new. Never render our
 * own road, pedestrian centreline, junction or inferred property entrance. */
export const dividerEvidence={
 tile:"15/21490/9902",cell:"x-3-z-1",road:"3495268",footway:"6378654",service:"6492848",spur:"14683355",
 startZ:-59.20,endZ:-2.50,
 main:[[-232.50,-61.62],[-233.09,-43.52],[-232.14,-34.63],[-229.81,0]],
 walk:[[-228.65,-61.62],[-228.65,-55.27],[-227.69,-43.84],[-225.43,0]],
 inner:[[-223.93,-61.62],[-223.25,-56.22],[-219.74,0]],
 cross:[[-233.09,-43.52],[-227.69,-43.84]],
 westPhotos:[
  {station:"1408386210_648997970_23_1759223533",lon:56.099137,lat:57.977379,yaw:91,pitch:-1,hfov:101,size:[480,250],
   curb:[[80,215],[240,216],[465,217]],fenceToe:[[290,183],[379,184],[459,184]],treeFoot:[[188,181],[148,179]]},
  {station:"1408386067_649000912_23_1759223539",lon:56.099113,lat:57.977117,yaw:82,pitch:-10,hfov:92,size:[480,250],
   curb:[[20,178],[105,187],[232,200],[350,207]],fenceToe:[[63,147],[126,154],[209,156],[298,166],[405,171]]},
  {station:"1408385983_649003034_23_1759223544",lon:56.099099,lat:57.976928,yaw:47,pitch:-9,hfov:100,look:"Southern fence run and termination before the connecting drive"}
 ],
 eastPhotos:["1408387254_648999710_23_1691910177","1408387129_649001653_23_1691910184","1408387463_648996364_23_1691910168"],
 accuracy:"Roads and footway follow archived axes. Panel spacing, growth, curb height and sign facing are estimates, not ground control. Northern end is the end of this measured reach, not a closed gate.",
} as const;
const signViews=[
 {station:"1408386067_649000912_23_1759223539",lon:56.099113,lat:57.977117,yaw:54,pitch:-.2,hfov:32,w:390,h:220,x:194,y:132},
 {station:"1408387129_649001653_23_1691910184",lon:56.099291,lat:57.977051,yaw:339,pitch:-.4,hfov:25,w:265,h:151,x:228,y:71},
 {station:"1408385983_649003034_23_1759223544",lon:56.099099,lat:57.976928,yaw:14,pitch:0,hfov:18,w:265,h:151,x:150,y:83},
] as const;
export const dividerSign={...solveParkingCentre(signViews.map(p=>({
 view:{...p,at:geoPoint(p.lon,p.lat)},px:(p.x+.5)*784/p.w-.5,py:239.5+(p.y-(p.h-1)*.5)*784/p.w}))),
 faceYaw:185,centreHeightM:2.12,heightToleranceM:.30,facingToleranceDegrees:14} as const;
/** At a fixed northing, perpendicular line offset projects to sqrt(1+slope²) in X.
 * The two millimetre margin avoids tiny inside-turn overlaps with a bevelled source. */
export function edgeAt(axis:readonly XZ[],z:number,normalOffset=0){
 let i=1;while(i<axis.length-1&&axis[i]![1]<z)i++;
 const a=axis[i-1]!,b=axis[i]!,slope=(b[0]-a[0])/(b[1]-a[1]);
 return a[0]+(z-a[1])*slope+normalOffset*Math.hypot(1,slope);
}
export function dividerSection(z:number){
 const e=dividerEvidence,a=edgeAt(e.main,z,3.252),b=edgeAt(e.walk,z,-.802),c=edgeAt(e.walk,z,.802),d=edgeAt(e.inner,z,-2.102);
 return{roadEast:a,walkWest:b,walkEast:c,serviceWest:d,fenceX:c+.22+.10*Math.sin((z+49)*.043)};
}
export const dividerStation=(z:number,side:keyof ReturnType<typeof dividerSection>,y:number,dx=0):XYZ=>
 [dividerSection(z)[side]+dx,y,z];
