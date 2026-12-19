import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import relation from "./relation.generated.json";

export const kamskayaBlueFrontageEvidence=relation;
type Bounds=readonly [number,number,number,number];
export const kamskayaBlueFrontageBounds:Readonly<Record<string,Bounds>>={
 [relation.owner]:relation.bounds as unknown as Bounds,
};

function streetTree(d:Survey){
 const {at,heightM:h,crownRadiusM:r,trunkRadiusM:t}=relation.tree;
 const [x,z]=at as unknown as XZ,k="kondratovo.kamskaya.blue-frontage.tree";
 // The fork and a low dense crown are observed; details and season are
 // procedural. No generic auto-spacing along this whole street.
 const trunk0:XYZ=[x,.012,z],trunk1:XYZ=[x+.11,h*.58,z-.09],trunk2:XYZ=[x+.32,h*.79,z+.05];
 const rn=d.lod==="near"?8:6;
 d.rod(k+".trunk","observedKamskayaTreeTrunk","bark",trunk0,trunk1,t,t*.59,rn);
 d.rod(k+".leader","observedKamskayaTreeBranch","bark",trunk1,trunk2,t*.58,t*.20,rn);
 const tufts=d.lod==="near"?10:d.lod==="mid"?6:3;
 for(let j=0;j<tufts;j++){
  const q=j/(tufts-1),az=j*2.39+1.23,s=r*(.67-.29*q),spread=.34-.12*q;
  const center:XYZ=[x+.16+Math.cos(az)*r*spread,h*(.55+.265*q),z-.07+Math.sin(az)*r*spread];
  if(d.lod!=="far")d.rod(k+".twig"+j,"observedKamskayaTreeBranch","bark",[x+.075,h*(.26+.26*q),z],center,t*(.35-.13*q),t*.065,rn);
  deciduousCrown(d,k+".tuft"+j,center,[s,h*(.225-.037*q),s*.88],az,j%4===0?"canopyLeafTip":j%3===0?"canopyCool":"canopyOlive",d.lod==="far");
 }
}

export function drawKamskayaBlueFrontage(d:Survey,cell?:string):number{
 if(cell!==undefined&&cell!==relation.owner)return 0;
 const [a,b]=relation.fence.axis as unknown as readonly [XZ,XZ],h=relation.fence.heightM;
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),u:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],n:XZ=[u[1],-u[0]];
 const at=(t:number,y:number,v=0):XYZ=>[a[0]+u[0]*t+n[0]*v,y,a[1]+u[1]*t+n[1]*v];
 const k="kondratovo.kamskaya.blue-frontage.fence",bays=4;
 // A planar light painted sheet fence with skinny exposed uprights.
 // The cutoff is a confirmed partial run, never an inferred gate.
 for(let i=0;i<bays;i++){
  const s=l/bays,mid=(i+.5)*s;
  d.box(k+".sheet"+i,"observedKamskayaPaintedFenceSheet","shutterBuff",at(mid,h*.5+.047),u,n,s-.040,h-.132,.045);
  d.box(k+".cap"+i,"observedKamskayaFenceFold","shutterJoint",at(mid,h-.011),u,n,s-.047,.033,.059);
  if(d.lod==="near")for(let j=1;j<=4;j++)
   d.box(k+".rib"+i+"-"+j,"observedKamskayaFenceSeam","shutterBuff",at((i+j/5)*s,h*.50+.043,.025),u,n,.019,h-.14,.008);
 }
 for(let i=0;i<=bays;i++)d.box(k+".post"+i,"observedKamskayaFencePost","shutterJoint",at(i*l/bays,h/2),u,n,.066,h+.056,.088);
 streetTree(d);
 return 2;
}