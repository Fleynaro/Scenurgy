import type {Survey,Ink,XYZ} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import type {AreaTile} from "../../../area/types";
import data from "./eight-west-frontage.generated.json";

const surveyTile="15/21490/9902";
export const eightWestFrontageCells=new Set(Object.keys(data.cells));
export const eightWestFrontageStations=data.stations;
export const eightWestFrontageAreas=data.areaM2;
type Category=keyof typeof data.areaM2;
const floor:Record<Category,readonly [string,Ink,number]>={
 islandLips:["parkingIslandCurb","stone",.102],westLips:["publicWalkCurb","seamConcrete",.084],
 shopWalk:["shopfrontSidewalk","pavement",.072],parkWalk:["publicWalk","footwayLinkPaving",.061],
 northVerge:["photographedPublicVerge","roadsideTurf",.012],
 "pocket.2073059":["unmarkedParkingPocket","roadWingTarmac",.025],
 "pocket.3873101":["unmarkedParkingPocket","roadWingTarmac",.025],
 "pocket.4708161":["unmarkedParkingPocket","roadWingTarmac",.025],
 eastShoulder:["publicRoadShoulder","roadWingTarmac",.025],westShoulder:["publicRoadShoulder","roadWingTarmac",.025]
};
const up:XYZ=[0,1,0],v=(a:readonly number[],h:number):XYZ=>[a[0]!/1000,h,a[1]!/1000];
const cellAt=(e:number,n:number)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);
// The western strip from the commercial crossing to the next public junction
// visibly has differently aged deciduous crowns instead of equally spaced prefabs.
// Plan is an approximate fit to the six road viewpoints. The large fork and
// two narrow stems close to station 5 have independently visible ground contacts
// in both its west-facing crops; another street station corroborates the group.
// Crown extents and the branches themselves are estimates, not the original mesh.
export const eightWestPublicTrees=[
 {at:[2.06,152.52],h:3.72,r:.64,t:.027,lean:.12,az:.6},
 {at:[2.36,157.82],h:4.15,r:.80,t:.031,lean:-.14,az:1.9},
 {at:[2.31,163.13],h:4.41,r:.95,t:.033,lean:.08,az:3.3},
 {at:[3.02,167.82],h:8.52,r:2.55,t:.163,lean:.38,az:2.3},
 {at:[4.90,188.17],h:7.79,r:2.14,t:.135,lean:-.49,az:.8},
 {at:[4.72,189.14],h:6.42,r:1.47,t:.067,lean:.32,az:3.0},
 {at:[5.27,191.43],h:9.75,r:2.92,t:.211,lean:-.28,az:1.48}
] as const;
const shrubs=[
 // Juniper-like and low branching shrub silhouettes on the broad green island
 // next to the alternating crossing. Do not copy its conspicuous but uncertain
 // red triangular cover as a road sign or any other functional object.
 [12.93,129.03,1.08,1.85],[12.10,127.13,.64,.78],[11.79,125.16,.60,.71],
 [11.63,122.41,.63,.88],[11.92,119.78,.44,.60],[16.77,117.34,.80,1.39],
 [15.18,189.94,1.18,1.66],[15.19,192.34,.86,1.22]
] as const;
const benches=[[.07,146.83,-2.5],[1.45,196.61,2.7]] as const;
function tree(s:Survey,key:string,t:typeof eightWestPublicTrees[number]){
 const [x,n]=t.at,h=t.h,young=t.t<.04,branch=young?.51:.38,top:XYZ=[x+t.lean,h*.81,n+.16*t.lean];
 s.rod(key+".trunk","publicStreetTreeTrunk","bark",[x,.01,n],top,t.t,t.t*.42,young?5:s.lod==="near"?8:6);
 const levels=s.lod==="far"?3:young?4:6;
 for(let j=0;j<levels;j++){const az=t.az+j*2.39,q=j/(levels-1),offset=young?.20:.44,
   bx=top[0]+Math.cos(az)*t.r*offset,bz=top[2]+Math.sin(az)*t.r*offset,
   by=h*(branch+.11+.38*q),w=t.r*(1-.38*q);
  if(s.lod!=="far"&&!young){s.rod(key+".fork."+j,"publicStreetTreeBranch","bark",[x+t.lean*.38,h*(.28+q*.17),n],[bx,by+.7,bz],t.t*(.35-q*.14),t.t*.08,6);}
  deciduousCrown(s,key+".crown."+j,[bx,by,bz],[w,h*(young?.165:.19),w*.87],az,j%3===0?"canopyFadedOchre":"canopyOlive",true);
 }
}
function seat(s:Survey,key:string,p:typeof benches[number]){
 const [x,n,a]=p,r=a*Math.PI/180,u=[Math.sin(r),Math.cos(r)] as const,out=[Math.cos(r),-Math.sin(r)] as const;
 const at=(w:number,y:number,d:number):XYZ=>[x+u[0]*w+out[0]*d,y,n+u[1]*w+out[1]*d];
 for(const side of [-.68,.68]){
  s.box(key+".support","benchLeg","seamConcrete",at(side,.21,.03),u,out,.095,.41,.42);
  s.rod(key+".upright","benchBackSupport","black",at(side,.37,.14),at(side,.80,.22),.025,.022,5);
 }
 const boards=s.lod==="far"?1:4;
 for(let i=0;i<boards;i++)s.box(key+".seat","benchSeatSlat","shopWalnut",at(0,.438,boards===1?-.036:-.205+.113*i),u,out,1.72,.048,boards===1?.44:.102);
 const backs=s.lod==="far"?1:3;
 for(let i=0;i<backs;i++)s.box(key+".back","benchBackSlat","shopWalnut",at(0,backs===1?.68:.569+i*.102,.188+i*.012),u,out,1.72,backs===1?.28:.082,.04);
}
type Pt=readonly number[];
type Geo={areaM2:number;triangles:readonly (readonly Pt[])[];sides?:readonly (readonly Pt[])[]};
export function drawEightWestFrontage(s:Survey,tiles:readonly Pick<AreaTile,"key"|"available">[],gameCell?:string){
 let ground=0,trees=0,shrubClumps=0,seats=0;
 const stats=()=>({area:+ground.toFixed(3),trees,shrubClumps,seats});
 if(!tiles.some(t=>t.available&&t.key===surveyTile)||gameCell&&!eightWestFrontageCells.has(gameCell))return stats();
 for(const [cell,f] of Object.entries(data.cells)){if(gameCell&&gameCell!==cell)continue;
  for(const [kind,batch] of Object.entries(f) as [Category,Geo][]){
   const [label,ink,h]=floor[kind],id="nc8.westFront."+cell+"."+kind;
   for(const [a,b,c] of batch.triangles)if(a&&b&&c)s.tri(id,label,ink,v(a,h),v(b,h),v(c,h),up);
   for(const [a,b] of batch.sides??[])if(a&&b)s.quad(id+".edge","publicCurbFace",ink,v(a,.003),v(b,.003),v(b,h),v(a,h),[(b[1]!-a[1]!)/1000,0,(a[0]!-b[0]!)/1000]);
   ground+=batch.areaM2;
  }
 }
 const owns=(e:number,n:number)=>!gameCell||gameCell===cellAt(e,n);
 for(const [i,t] of eightWestPublicTrees.entries())if(owns(t.at[0],t.at[1])){tree(s,"nc8.westFront.tree."+i,t);trees++;}
 for(const [i,[x,n,r,h]] of shrubs.entries())if(owns(x,n)){const key="nc8.westFront.shrub."+i;
  const count=s.lod==="far"?2:4;for(let j=0;j<count;j++){
   const a=j*2.43+i*.62,k=j/(count-1),xx=x+Math.sin(a)*r*.33,nn=n+Math.cos(a)*r*.35;
   deciduousCrown(s,key+".tip."+j,[xx,h*(.38+.14*k),nn],[r*(.78-k*.24),h*(.36+k*.06),r*.62],a,i%3===0?"canopyCool":"canopyOlive",true);}
  shrubClumps++;
 }
 for(const [i,b] of benches.entries())if(owns(b[0],b[1])){seat(s,"nc8.westFront.bench."+i,b);seats++;}
 return stats();
}
