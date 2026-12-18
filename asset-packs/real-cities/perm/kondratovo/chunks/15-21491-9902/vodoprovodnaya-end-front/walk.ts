import type {Survey,XYZ,XZ as P} from "../../../../../construction/observed-model";

/** Existing pedestrian axis, immediately south of the previously rendered
 * 9902 cut. The archiving process provided the centreline, not a survey of
 * sidewalk width. This uses the neighbouring ribbon's nominal width and end. */
export const terminalFrontSidewalk={
 id:"1681789",tile:"15/21491/9902",widthM:1.55,
 axis:[[429.953,320.077],[468.035,363.286],[502.664,399.789]],
 nextOriginalPoint:[583.623,486.801],
 evidence:["1408452669_648964070_23_1758789073","1408453981_648962599_23_1758789071",
  "1408458330_648957815_23_1758789065","1408460364_648955647_23_1758789062"],
} as const;
type Box=readonly [number,number,number,number];
const [a,b,c]=terminalFrontSidewalk.axis,W=terminalFrontSidewalk.widthM/2;
const offset=(a:P,b:P):P=>{const len=Math.hypot(b[0]-a[0],b[1]-a[1]);return [-(b[1]-a[1])*W/len,(b[0]-a[0])*W/len];};
const n0=offset(a,b),n1=offset(b,c),end=offset(c,terminalFrontSidewalk.nextOriginalPoint);
const mid:P=[(n0[0]+n1[0])/2,(n0[1]+n1[1])/2];
const shift=(p:P,d:P,sign:number):P=>[p[0]+d[0]*sign,p[1]+d[1]*sign];
const faces=[
 [shift(a,n0,-1),shift(b,mid,-1),shift(b,mid,1),shift(a,n0,1)],
 [shift(b,mid,-1),shift(c,end,-1),shift(c,end,1),shift(b,mid,1)],
] as const;
const crop=(poly:readonly P[],dim:0|1,bar:number,sign:number)=>{
 const here:P[]=[];
 for(const [i,p] of poly.entries()){
  const q=poly[(i+1)%poly.length]!,dp=(p[dim]-bar)*sign,dq=(q[dim]-bar)*sign;
  if(dp>=0)here.push(p);
  if((dp>=0)!==(dq>=0)){
   const t=dp/(dp-dq);
   here.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);
  }
 }
 return here;
};
const pieces:Record<string,P[][]>={},bounds:Record<string,Box>={};
for(const face of faces)for(let i=4;i<=5;i++)for(let j=3;j<=4;j++){
 const clip=crop(crop(crop(crop(face,0,96*i,1),0,96*(i+1),-1),1,96*j,1),1,96*(j+1),-1);
 if(clip.length<3)continue;
 const cell=`x${i}-z${j}`; (pieces[cell]??=[]).push(clip);
 const old=bounds[cell]??[Infinity,Infinity,-Infinity,-Infinity];
 bounds[cell]=[Math.min(old[0],...clip.map(v=>v[0])),Math.min(old[1],...clip.map(v=>v[1])),
  Math.max(old[2],...clip.map(v=>v[0])),Math.max(old[3],...clip.map(v=>v[1]))];
}
export const terminalFrontWalkBounds=Object.freeze(bounds);
export function drawTerminalFrontWalk(s:Survey,cell?:string){
 const at=(p:P):XYZ=>[p[0],.047,p[1]];
 for(const [id,p] of Object.entries(pieces)){
  if(cell!==undefined&&cell!==id)continue;
  for(const poly of p)for(let j=1;j<poly.length-1;j++)
   s.tri("kondratovo.vodoprovodnaya.terminal-walk.1681789."+id,"sourceFootway","footwayLinkPaving",at(poly[0]!),at(poly[j]!),at(poly[j+1]!),[0,1,0]);
 }
}