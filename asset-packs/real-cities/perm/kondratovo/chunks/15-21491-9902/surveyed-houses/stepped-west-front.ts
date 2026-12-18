import type {Ink} from "../../../../../construction/observed-model";
import {bank,field} from "../../../construction/registered-openings";
import type {ReviewedWall} from "../../../construction/surveyed-house";

export const steppedWestStreetWitnesses=[
 "1408443542_648995665_23_1789969490", // Opposite public walk: broad terraces and grey risers.
 "1408437237_648998385_23_1759222412",
 "1408437839_649000474_23_1759222410",
 "1408438185_649001293_23_1759222408",
] as const;
export const steppedWestFrontEdges=[1,3,5,7,9,11] as const;
interface Stack {
 readonly at:number;readonly width:number;readonly apron:Ink;readonly depth:number;
}
interface WestWall {
 readonly galleries:readonly Stack[];readonly narrow:readonly number[];readonly ownsBlueBase:boolean;
 readonly riser?:readonly [start:number,end:number];
}
const sections:Readonly<Record<number,WestWall>>={
  1:{galleries:[{at:.66,width:.54,apron:"russet",depth:.38}],narrow:[.21],ownsBlueBase:true},
  3:{galleries:[{at:.43,width:.77,apron:"russet",depth:.47}],narrow:[.89],ownsBlueBase:true},
  5:{galleries:[],narrow:[.16,.82],ownsBlueBase:true,riser:[.33,.68]},
  7:{galleries:[{at:.51,width:.82,apron:"russet",depth:.49}],narrow:[],ownsBlueBase:false},
  9:{galleries:[],narrow:[.18,.74],ownsBlueBase:false,riser:[.29,.60]},
 11:{galleries:[
     {at:.24,width:.36,apron:"russet",depth:.45},
     {at:.74,width:.34,apron:"warmBand",depth:.40}],narrow:[.49,.95],ownsBlueBase:false},
};
const levels=[2.19,4.87,7.63,10.43,13.21,16.02,18.77,21.49,24.26];
const accents:readonly Ink[]=["darkBlue","baseGray","pale","storefrontGreen","mustardPanel","russet","warmBrick","pale","baseGray"];
const windowGlass=["glass2","skyGlass","curtain","glass3"] as const;
export function reviewSteppedWestFront(w:ReviewedWall):number|undefined{
 const e=w.edgeIndex,L=w.length;
 if(w.base>0){
  // The lifted grey stair-cap projection is observed at the west skyline;
  // the existing original support height and back faces stay untouched.
  if((w.partId==="6986036070"||w.partId==="6986036170")&&e===2){
   field(w,"kamaWestGreyRoofCap","baseGray",0,L,w.base+.18,w.h-.34,.038);
   field(w,"kamaWestRoofCapEdge","pale",0,L,w.h-.34,w.h,.042);
   return 0;
  }
  return;
 }
 if(w.partId!=="3908350440")return;
 if([2,4,6,8,10].includes(e)){
   field(w,"kamaWestRecessReturn","chalk",0,L,w.plinth,w.h-.46,.035);
   return 0;
 }
 const s=sections[e];if(!s)return;
 field(w,"kamaWestPlaster","chalk",0,L,w.plinth,w.h,.030);
 if(s.ownsBlueBase)field(w,"kamaWestBlueLowerBand","darkBlue",0,L,w.plinth,e===5?7.95:e===3?5.39:3.85,.042);
 let n=0;
 if(s.riser){
  const [a,b]=s.riser,u=L*(a+b)*.50,dx=Math.min(.52,L*(b-a)*.28);
  field(w,"kamaWestGreyRiser","baseGray",L*a,L*b,3.54,w.h-.46,.052);
  for(const [row,y] of levels.entries()){
   if(row===0)continue;
   n+=bank(w,{id:"kamaWestStairWindow."+row,centre:u,centreY:y+.66,
    width:Math.min(1.05,L*(b-a)*.64),height:.92,panes:2,glass:windowGlass});
   // The colour strip sits below the stair light rather than touching
   // glazing. Keep the vertical chronology distinct from the flat banks.
   field(w,"kamaWestRiserToken."+row,accents[row]!,u-dx,u+dx,y-.55,y+.06,.061);
  }
 }
 for(const [row,y] of levels.entries()){
  if(row>0)for(const [i,k] of s.galleries.entries())n+=bank(w,{id:"kamaWestTerraGallery."+i+"."+row,centre:L*k.at,centreY:y,
   width:L*k.width,height:1.64,panes:e===11?7:6,depth:k.depth,apron:k.apron,lowerPanelH:.48,glass:windowGlass});
  for(const [k,p] of s.narrow.entries())n+=bank(w,{id:"kamaWestWhiteBay."+k+"."+row,centre:L*p,centreY:y,
   width:1.26,height:1.31,panes:2,glass:windowGlass});
 }
 return n;
}