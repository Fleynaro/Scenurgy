import type {Survey,XYZ} from "../../../../../../construction/observed-model";
import {measuredFoliage,type CrownKnot} from "../../../../../../construction/foliage-envelope";
import {multiStemDeciduous} from "../../../../../../construction/multi-stem-deciduous";
import {lamp} from "../../street-furniture";
import data from "./karl-marx-west-link.json";

export const southCentralWestCells=["x-1-z-3","x-1-z-4","x0-z-3","x0-z-4"] as const;
export const scWestLinkEvidence={
 road:data.roads[0]!,joins:data.roads.slice(1),lawns:data.lawn,building:data.house,
 stations:data.stations,lengthM:90.416,detail:"Footprint retains boundaries of the two source lawns. Deposited silt on branch approaches and individual limb geometry approximate.",
} as const;
const key="sc.westLink11852634";
type Surface={v:number[][];ix:number[]};
function ground(s:Survey,surface:Surface,branch=false){
 const v=(i:number):XYZ=>{const [e,n]=surface.v[i]!,z=n!/1000;
  // Drop only the final 1.45 m to the driving grade; no floating pedestrian slab.
  const blend=Math.max(0,Math.min(1,(z+306.61)/1.45,(-216.48-z)/1.44));
  return [e!/1000,.025+(branch?.015:.023)*blend,z];};
 for(let i=0;i<surface.ix.length;i+=3)s.tri(key+(branch?".link":".path"),
   branch?"observedStreetFootLink":"observedPublicFootway",branch?"vergeDirtTread":"pavement",
   v(surface.ix[i]!),v(surface.ix[i+1]!),v(surface.ix[i+2]!),[0,1,0]);
}
export function drawScWestLinkGround(s:Survey,onlyCell?:string) {
 for(const id of southCentralWestCells)if(!onlyCell||id===onlyCell){const p=data.cells[id];ground(s,p.walk);ground(s,p.approach,true);}
}
const owner=(x:number,z:number)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
const noise=(t:number)=>{const a=Math.sin(t*56.697+20.1)*61479.307;return a-Math.floor(a);};
const understory:readonly (readonly CrownKnot[])[]=[
 [[.73,-220.6,1.08,1.73,.14],[.63,-224.7,1.22,2.1,.10],[.45,-228.2,1.06,1.99,.18],[.32,-231.36,.71,1.18,.19]],
 [[-1.6,-242.53,.81,1.08,.12],[-.64,-246.2,1.36,2.2,.12],[-1.42,-249.94,1.19,2.35,.20],[-2.2,-253.35,.93,1.24,.22]],
 [[-4.4,-261.41,.7,1.14,.20],[-4.31,-264.25,1.1,2.26,.14],[-4.83,-268.33,1.39,2.36,.08],[-5.23,-271.57,.96,1.82,.13],[-5.82,-274.5,.87,1.16,.22]],
 [[-6.63,-279.2,.86,1.58,.12],[-5.98,-284.19,1.23,1.86,.14],[-6.38,-287.17,.73,1.2,.19]],
 [[-6.02,-294.1,.8,1.04,.08],[-4.05,-295.7,1.26,1.73,.12],[-2.18,-297.30,1.30,1.44,.09],[-.95,-299.75,.9,.95,.18]],
 [[2.74,-299.16,.9,1.21,.12],[5.41,-301.53,1.32,1.79,.19],[8.49,-304.0,1.03,1.61,.14],[11.3,-306.59,.66,.92,.16]],
];
function groundStems(s:Survey,axis:readonly CrownKnot[],id:string,n:number){
 for(let i=0;i<axis.length;i++){
  const [x,z,r,h]=axis[i]!;
  // The photographic shrubs are composited understories, not unsupported ellipsoids.
  // Three shoots start in the mapped lawn and end within the visible envelope.
  const shoots=s.lod==="near"?3:s.lod==="mid"?2:1;
  for(let j=0;j<shoots;j++){const k=n*29+i*7+j,side=(j%2?1:-1)*.14*noise(k);
   s.rod(id+".base","groundedDeciduousShoot","bark",[x+side,.008,z],[x+side+r*.19*(noise(k+8)-.5),h*(.38+.12*noise(k+4)),z+.3*r*(noise(k+7)-.45)],.018,.006,s.lod==="near"?5:4);
  }
 }
}
export function drawSouthCentralWestLink(s:Survey,onlyCell?:string) {
 drawScWestLinkGround(s,onlyCell);
 data.trees.forEach(([x,z,height,rx,rz,low,stems,seed],i)=>{
  if(onlyCell&&onlyCell!==owner(x!,z!))return;
  multiStemDeciduous(s,key+".tree"+i,{at:[x!,z!],spread:[rx!,rz!],height:height!,crownBase:low!,stems:stems!,phase:.30*seed!,seed:seed!,drift:[.27*(noise(seed!)-.5),.38*(noise(seed!+4)-.5)]});
 });
 for(const [i,p] of understory.entries()){
  // Anchor the entire contiguous band once; a branch sticking across a cell seam
  // is not a second group. These are isolated clusters, not an all-around hedge.
  const a=p[Math.floor(p.length/2)]!;
  if(onlyCell&&onlyCell!==owner(a[0],a[1]))continue;
  const id=key+".understory"+i;groundStems(s,p,id,i);measuredFoliage(s,id,p,i===2||i===4?"warm":"cool");
 }
 if(!onlyCell||onlyCell==="x-1-z-4")lamp(s,key+".lamp",data.lamp[0]!,data.lamp[1]!,.945,.84);
}
