import type {Survey,Ink,XZ,XYZ} from "../../../../../construction/observed-model";
import {bush,crown} from "../../../../../construction/street-plants";
import raw from "./street-detail.generated.json";

type Box=readonly [number,number,number,number];
type Owner<T>={cell:string;object:T};
type F={id:string;points:readonly number[][];finish:string;height:number};
type Plant={id:string;center:readonly number[];height:number;radius:number;kind:string};
type Light={id:string;center:readonly number[];height:number;direction:readonly number[]};
const boxes:Record<string,Box>={};
const key=([x,z]:readonly number[])=>"x"+Math.floor(x!/96)+"-z"+Math.floor(z!/96);
const include=(cell:string,p:readonly number[],r:number)=>{
 const x=p[0]!,z=p[1]!,b=boxes[cell];boxes[cell]=b?[Math.min(b[0],x-r),Math.min(b[1],z-r),Math.max(b[2],x+r),Math.max(b[3],z+r)]:[x-r,z-r,x+r,z+r];
};
const fences:Owner<F>[] = raw.fences.map(f=>{const a=f.points[0]!,b=f.points.at(-1)!;
 const cell=key([(a[0]!+b[0]!)/2,(a[1]!+b[1]!)/2]);for(const p of f.points)include(cell,p,.15);return {cell,object:f};
});
const plants:Owner<Plant>[]=raw.plants.map(f=>{const cell=key(f.center);include(cell,f.center,f.radius*1.14);return {cell,object:f};});
const lights:Owner<Light>[]=raw.lights.map(f=>{const cell=key(f.center);include(cell,f.center,.90);return {cell,object:f};});
export const southwestMidStreetDetailBounds=Object.freeze(boxes);

function fence(s:Survey,f:F){
 const metal=f.finish!=="wood",ink:Ink=f.finish==="blue"?"darkBlue":metal?"zinc":"shopWalnut",id="kondratovo.shosse.fence."+f.id;
 for(const [i,p] of f.points.entries()){
  const x=p[0]!,z=p[1]!,w=metal?.10:.115,h=f.height;
  s.box(id+".post"+i,"fencePost",metal?"baseGray":"bark",[x,h/2+.033,z],[1,0],[0,1],w,h+.066,w);
  const a=f.points[i-1];if(!a)continue;
  const X=a[0]!,Z=a[1]!,len=Math.hypot(x-X,z-Z),u:XZ=[(x-X)/len,(z-Z)/len],n:XZ=[-u[1],u[0]],tag=id+".panel"+i;
  const at=(d:number,y:number,nudge=0):XYZ=>[X+u[0]*d+n[0]*nudge,y,Z+u[1]*d+n[1]*nudge];
  s.box(tag,metal?"corrugatedFencePanel":"boardFencePanel",ink,at(len/2,h*.54),u,n,len-.044,h*.90,.048);
  if(s.lod!=="far")s.box(tag+".top","fenceCap",metal?"baseGray":"bark",at(len/2,h*.989),u,n,len-.05,.055,.085);
  if(s.lod==="near"){
   const count=Math.floor(len/(metal?.30:.23));
   for(let j=1;j<count;j++)s.box(tag+".rib"+j,metal?"corrugation":"verticalBoardJoint",metal?"baseGray":"bark",at(j*len/count,h*.54,.025),u,n,.016,h*.86,.019);
  }
 }
}
function planting(s:Survey,f:Plant){
 const [x,z]=f.center as [number,number],id="kondratovo.public-verge."+f.id,h=f.height,r=f.radius;
 if(f.kind==="shrub"){bush(s,id,x,z,Math.min(h,1.42*r),true);return;}
 const warm=f.id.includes("golden"),seed=id.length;
 s.rod(id+".trunk","treeTrunk","bark",[x,.015,z],[x+.11,h*.72,z-.10],.11,.048);
 if(s.lod!=="far"){
  s.rod(id+".branch","treeBranch","bark",[x+.07,h*.46,z],[x-r*.37,h*.71,z+r*.29],.054,.021);
  s.rod(id+".return","treeBranch","bark",[x+.05,h*.51,z],[x+r*.41,h*.77,z-r*.22],.043,.018);
 }
 crown(s,id+".main",warm?"vergeAutumnLeaf":"leaf",[x,h*.68,z],r*.85,h*.30,r*.84,seed);
 crown(s,id+".left",warm?"leaf3":"leaf2",[x-r*.39,h*.58,z+r*.21],r*.54,h*.18,r*.53,seed+7);
 if(s.lod!=="far")crown(s,id+".rise",warm?"vergeAutumnLeaf":"leaf2",[x+r*.29,h*.84,z-r*.17],r*.57,h*.15,r*.57,seed+19);
}
function light(s:Survey,f:Light){
 const [x,z]=f.center as [number,number],u=f.direction as XZ,v:XZ=[-u[1],u[0]],h=f.height,id="kondratovo.shosse.public-light."+f.id;
 const A=(d:number,y:number):XYZ=>[x+u[0]*d,y,z+u[1]*d];
 s.rod(id+".round-pole","publicStreetLightPole","baseGray",A(0,.01),A(0,h),.085,.057);
 s.rod(id+".small-arm","publicLuminaireArm","zinc",A(0,h-.23),A(.64,h+.10),.026);
 s.box(id+".head","publicLuminaire","baseGray",A(.69,h+.098),u,v,.30,.080,.15);
 if(s.lod!=="far")s.box(id+".glass","luminaireLens","chalk",A(.69,h+.052),u,v,.21,.019,.106);
}
/** Only the grouped vegetation silhouettes and visible public-side details
 * documented in the paired panorama angles. Never adds a new road or an entry. */
export function drawSouthwestMidStreetDetails(s:Survey,cell?:string):number{
 let n=0;for(const {cell:k,object} of fences)if(cell===undefined||cell===k){fence(s,object);n++;}
 for(const {cell:k,object} of plants)if(cell===undefined||cell===k){planting(s,object);n++;}
 for(const {cell:k,object} of lights)if(cell===undefined||cell===k){light(s,object);n++;}
 return n;
}
