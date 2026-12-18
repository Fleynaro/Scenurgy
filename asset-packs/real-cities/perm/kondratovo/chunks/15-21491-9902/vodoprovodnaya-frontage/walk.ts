
import type {Survey,XYZ} from "../../../../../construction/observed-model";
export const vodoprovodnayaWalkSource={id:"1681789",tile:"15/21491/9902",widthM:1.55,
  // This is the southern, publicly visible fragment only; the already
  // authored northern continuation from row 9901 is not emitted again.
  axis:[[623.924,527.113],[677.591,576.988],[688.855,588.416]],
  reference:"1408477979_648938640_23_1788420610"} as const;
type Box=readonly [number,number,number,number];
type P=readonly [number,number];
const W=vodoprovodnayaWalkSource.widthM/2;
const offset=(a:P,b:P)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1]);return [-(b[1]-a[1])*W/l,(b[0]-a[0])*W/l] as const;};
const [a,b,c]=vodoprovodnayaWalkSource.axis,n0=offset(a,b),n1=offset(b,c);
const avg:P=[(n0[0]+n1[0])/2,(n0[1]+n1[1])/2];
const shift=(p:P,d:P,sign:number):P=>[p[0]+d[0]*sign,p[1]+d[1]*sign];
const faces=[
 [shift(a,n0,-1),shift(b,avg,-1),shift(b,avg,1),shift(a,n0,1)],
 [shift(b,avg,-1),shift(c,n1,-1),shift(c,n1,1),shift(b,avg,1)],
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
for(const face of faces)for(let i=6;i<=7;i++)for(let j=5;j<=6;j++){
 const clip=crop(crop(crop(crop(face,0,96*i,1),0,96*(i+1),-1),1,96*j,1),1,96*(j+1),-1);
 if(clip.length<3)continue;
 const cell=`x${i}-z${j}`; (pieces[cell]??=[]).push(clip);
 const old=bounds[cell]??[Infinity,Infinity,-Infinity,-Infinity];
 bounds[cell]=[Math.min(old[0],...clip.map(v=>v[0])),Math.min(old[1],...clip.map(v=>v[1])),
  Math.max(old[2],...clip.map(v=>v[0])),Math.max(old[3],...clip.map(v=>v[1]))];
}
export const vodoprovodnayaWalkBounds=Object.freeze(bounds);
export function drawVodoprovodnayaWalk(s:Survey,cell?:string){
 const at=(p:P):XYZ=>[p[0],.047,p[1]];
 for(const [id,p] of Object.entries(pieces)){
  if(cell!==undefined&&cell!==id)continue;
  for(const poly of p)for(let j=1;j<poly.length-1;j++)
   s.tri("kondratovo.vodoprovodnaya.walk.1681789."+id,"sourceFootway","footwayLinkPaving",at(poly[0]!),at(poly[j]!),at(poly[j+1]!),[0,1,0]);
 }
}
