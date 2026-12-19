import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import {garageFront} from "../west-kamskaya-observed-frontages/verified-drive-garage-1580119664";
import source from "./link.generated.json";

export const garageRoadsideOwner="x-4-z12";
const k="kondratovo.kamskaya.garage-roadside.";
// Mapped garage's street edge and the photographed straight run of dark
// panels with exposed buff brick piers (station 2618). The gravel and worn
// grass blend into the signed road, not across it. No made-up back fence.
// The last photo ray falls within the archived carriageway: it is not a
// valid coordinate for a fence base. Stop at the last unambiguous verge.
const [a,b]=garageFront;
const fence:XZ[]=[b,[-328.35,1183.53],[-327.76,1182.74],[-327.30,1182.48],[-326.40,1180.12],[-325.36,1178.76]];
const road=Object.values(source.cells).flat();
const edges=road.flatMap(t=>t.map((a,i)=>[a,t[(i+1)%3]!] as const));
const axis:XZ=[-.759,-.651];
const reachedWidth=([x,z]:XZ)=>{
 let best=Infinity;
 for(const [a,b] of edges){
  const ex=b[0]!-a[0]!,ez=b[1]!-a[1]!,det=axis[0]*ez-axis[1]*ex;if(Math.abs(det)<1e-10)continue;
  const dx=a[0]!-x,dz=a[1]!-z,t=(dx*ez-dz*ex)/det,f=(dx*axis[1]-dz*axis[0])/det;
  if(t>0&&f>=0&&f<=1)best=Math.min(best,t);
 }
 return Number.isFinite(best)?Math.max(0,Math.min(best-.09,13)):0;
};
export function drawGarageRoadside(s:Survey,cell?:string):void{
 if(cell!==undefined&&cell!==garageRoadsideOwner)return;
 const near=s.lod==="near",far=s.lod==="far";
 const run=(P:XZ,Q:XZ,i:number)=>{
  const dx=Q[0]-P[0],dz=Q[1]-P[1],L=Math.hypot(dx,dz),u:XZ=[dx/L,dz/L],n:XZ=[u[1],-u[0]];
  const pt=(m:number,y:number,d=0):XYZ=>[P[0]+u[0]*m+axis[0]*d,y,P[1]+u[1]*m+axis[1]*d];
  if(i>=0){
   const H=i>2?1.67:1.55,mid=pt(L/2,H/2+.033),color=i===3?"agedBrownRibbedMetal":"kamskayaFenceShade";
   s.box(k+"sheet"+i,"observedGarageParcelSheet",color,mid,u,n,L-.025,H,.055);
   if(near)for(let t=.13;t<L-.08;t+=.25)s.box(k+"sheet"+i+".rib"+Math.round(100*t),"observedGarageSheetRib",color,pt(t,H/2+.022,.028),u,n,.024,H-.05,.021);
   if(i===1||i===2||i===4){
    s.box(k+"pier"+i,"observedGarageBrickPier","warmBrick",pt(0,.92),u,n,.23,1.84,.27);
    if(!far)s.box(k+"coping"+i,"observedGaragePierCoping","stone",pt(0,1.865),u,n,.29,.05,.33);
   }
  }
  const M=Math.ceil(L/.5);
  for(let j=0;j<M;j++){
   const t=L*j/M,T=L*(j+1)/M,p=pt(t,0),q=pt(T,0),D=reachedWidth([p[0],p[2]]),E=reachedWidth([q[0],q[2]]);
   if(Math.min(D,E)<.06)continue;
   const gap=(m:number,w:number)=>i<0?0:Math.min(w-.015,.25+.14*Math.sin(i+m*.9));
   const g=gap(t,D),h=gap(T,E);
   const patch=(part:string,ink:"roadsideTurf"|"vergeDirtTread"|"weatheredGaragePaving",l:number,L:number,r:number,R:number)=>s.quad(k+part+i+"."+j,"observedGarageRoadsidePaving",ink,pt(t,.024,l),pt(T,.024,L),pt(T,.024,R),pt(t,.024,r),[0,1,0]);
   if(i>=0)patch("grass","roadsideTurf",0,0,g,h);
   if(i<0){
    // Worn slab pavement survives by the threshold; the farther part is
    // unsealed, not a lane or parking slab inserted onto the road network.
    const d=Math.min(D,1.65),e=Math.min(E,1.65);
    patch("threshold-apron","weatheredGaragePaving",0,0,d,e);
    patch("approach","vergeDirtTread",d,e,D,E);
   }else patch("verge","vergeDirtTread",g,h,D,E);
  }
 };
 run(a,b,-1);
 for(let i=1;i<fence.length;i++)run(fence[i-1]!,fence[i]!,i-1);
 // Foliage beside the northwest garage jamb, seen in the near panorama;
 // keep it clear of the rolling door and no invented shrubs behind the fence.
 for(const [i,[x,z,y]] of [[-331.25,1189.67,1.80],[-331.29,1190.30,2.52],[-330.76,1190.69,1.18]].entries()){
  if(x===undefined||z===undefined||y===undefined)continue;
  deciduousCrown(s,k+"shrub"+i,[x,y*.62,z],[.67,y*.62,.58],1.4+i*2.15,i===1?"canopyFadedOchre":"canopyOlive",far);
 }
}
