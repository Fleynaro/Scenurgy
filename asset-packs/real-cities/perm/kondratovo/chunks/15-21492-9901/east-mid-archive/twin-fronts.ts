import {paintYablokovaMintTower} from "./observed-yablokova-mint-tower";
import {paintYablokovaHighCourt} from "./observed-yablokova-high-court";

import type {Ink,Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import {paintBaseFacade,type BaseFacadeWall,type BaseFacadeStyle} from "../../../construction/base-facade";

type R=readonly [number,number,number,number];
const palette:readonly Ink[]=["mint","mint","mint","yablokovaMuralGold","mustardPanel","mint","yablokovaMuralGold"];
const sourceWall={
 "4622394713":1, "4622388573":0, "4622393774":0,
} as const;
const mix=(s:number)=>Math.imul(s^17,1597334677)^Math.imul(s+57,943051);
function clip(poly:readonly XZ[],a:number,b:number,c:number,d:number):XZ[]{
 let shape=[...poly];
 for(const [axis,k,sign] of [[0,a,1],[0,b,-1],[1,c,1],[1,d,-1]] as const){
  const next:XZ[]=[];
  for(const [i,p] of shape.entries()){
   const q=shape[(i+1)%shape.length]!,dp=(p[axis]-k)*sign,dq=(q[axis]-k)*sign;
   if(dp>=0)next.push(p);
   if((dp>=0)!==(dq>=0)){
    const t=dp/(dp-dq); next.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);
   }
  }
  shape=next;
 }
 return shape;
}

/** Street-facing elevations only, matched to station 1408534249 for No.3
 * and 1408536468/1408531633 for No.3k2. The mural is stylized physical paint,
 * not copied pixels or a claim that every hexagon was surveyed.
 */
export function paintYablokovaTwinFront(
 s:Survey,g:string,part:string,poly:number,ring:number,edge:number,w:BaseFacadeWall,style:BaseFacadeStyle,
):{windowCount:number;schematicEntrances:number}|undefined{
 const observedCourt=paintYablokovaHighCourt(s,g,part,poly,ring,edge,w);
 if(observedCourt)return observedCourt;
 const mintTower=paintYablokovaMintTower(s,g,part,poly,ring,edge,w);
 if(mintTower)return mintTower;
 const rear=g==="4622394713"&&part==="4622394713"&&edge===3;
 if(s.lod==="far"||poly||ring||(g!=="4622388623"&&g!=="4622394713")||(!rear&&sourceWall[part as keyof typeof sourceWall]!==edge))return;
 const [x0,z0]=w.a,[x1,z1]=w.b,L=Math.hypot(x1-x0,z1-z0),Y=w.bottom??0,H=w.top-Y;
 if(L<3||H<6)return;
 const U:XZ=[(x1-x0)/L,(z1-z0)/L],N=w.outward,NO:XYZ=[N[0],0,N[1]];
 const at=(u:number,y:number,d=0):XYZ=>[x0+U[0]*u-N[0]*d,y,z0+U[1]*u-N[1]*d];
 const name=w.id+".twin";
 const box=(key:string,ink:Ink,[a,b,c,d]:R,depth=0)=>{
  if(b-a<1e-5||d-c<1e-5)return;
  s.quad(name+"."+key,key,ink,at(a,c,depth),at(b,c,depth),at(b,d,depth),at(a,d,depth),NO);
 };
 let count=0;
 const windows=(key:string,a:number,b:number,c:number,d:number,split:number,depth:number)=>{
  if(b-a<.25||d-c<.18)return;
  if(depth>0){
   s.quad(name+".jamb","twinJamb","baseGray",at(a,c),at(a,c,depth),at(a,d,depth),at(a,d),[U[0],0,U[1]]);
   s.quad(name+".jamb","twinJamb","baseGray",at(b,c,depth),at(b,c),at(b,d),at(b,d,depth),[-U[0],0,-U[1]]);
   s.quad(name+".lintel","twinLintel","baseGray",at(a,d),at(b,d),at(b,d,depth),at(a,d,depth),[0,-1,0]);
   s.quad(name+".sill","twinSill","sill",at(a,c,depth),at(b,c,depth),at(b,c),at(a,c),[0,1,0]);
  }
  const pad=.053,di=(b-a-2*pad)/split;
  box(key+"Frame","frame",[a,b,c,c+pad],depth);
  box(key+"Frame","frame",[a,b,d-pad,d],depth);
  box(key+"Frame","frame",[a,a+pad,c+pad,d-pad],depth);
  for(let i=0;i<split;i++){
   const l=a+pad+di*i,r=l+di;
   const mixInk:Ink=(i+Math.round(c))%5===0?"glass3":(i+Math.round(c))%4===0?"smokeGlass":"glass";
   box(key+"Pane",mixInk,[l,r-.042,c+pad,d-pad],depth);
   box(key+"Frame","frame",[r-.042,i===split-1?b:r,c+pad,d-pad],depth);
   count++;
  }
 };

 const h0=Y+3.45;
 const official=[...(w.entriesAt??(w.entryAt==null?[]:[w.entryAt]))].sort((a,b)=>a-b);
 const portal=g==="4622394713"?(rear?[]:official):part==="4622393774"?[15.5]:[];
 let entranceCount=0;
 if(portal.length){
  let x=0;
  for(const center of portal){
   const a=Math.max(x,center-2.95),b=Math.min(L,center+2.95), doorA=center-.62,doorB=center+.62;
   if(doorA<a||doorB>b)continue;
   box("twinGroundWall","panelConcrete",[x,a,Y,h0]);
   const paint=g==="4622394713"?"weatheredTealRoof":"shopCharcoal";
   box("twinEntryCanopy","weatheredTealRoof",[a,b,Y+2.85,h0]);
   box("twinEntryLeft",paint,[a,a+.40,Y,Y+2.85]);
   box("twinEntryRight",paint,[b-.40,b,Y,Y+2.85]);
   const left=a+.40,right=b-.40;
   windows("twinVestibule",left,doorA,Y+.17,Y+2.84,s.lod==="near"?3:1,.11);
   windows("twinVestibule",doorB,right,Y+.17,Y+2.84,s.lod==="near"?3:1,.11);
   windows("twinDoor",doorA,doorB,Y+.17,Y+2.29,2,.19);
   windows("twinTransom",doorA,doorB,Y+2.29,Y+2.84,2,.19);
   box("twinDoorThreshold","seamConcrete",[left,right,Y,Y+.17]);
   entranceCount+=g==="4622394713"?1:0;
   x=b;
  }
  box("twinGroundWall","panelConcrete",[x,L,Y,h0]);
 }else{
  const c=paintBaseFacade(s,{...w,id:name+".low",top:h0},{...style,wall:"baseGray",floors:1,accentPattern:"none"});
  count+=c.windowCount; entranceCount+=c.schematicEntrances;
 }

 box("twinCoping","baseGray",[0,L,w.top-.19,w.top]);
 const slices=H>35?15:8,dy=(w.top-.19-h0)/slices;
 const tile=(a:number,b:number,c:number,d:number,axisX:number,seed:number)=>{
  if(b-a<1e-5||d-c<1e-5)return;
  if(g!=="4622394713"){box("mintStairPier","mint",[a,b,c,d]);return;}
  const radius=s.lod==="near"?.97:1.55,sy=Math.sqrt(3)*radius;
  for(let ix=Math.floor((a-axisX-radius)/(1.5*radius));ix<=Math.ceil((b-axisX+radius)/(1.5*radius));ix++)
   for(let iy=Math.floor(c/sy)-2;iy<=Math.ceil(d/sy)+1;iy++){
    const cx=axisX+ix*1.5*radius,cy=(iy+((ix&1)===0?0:.5))*sy;
    const hex=Array.from({length:6},(_,j):XZ=>[cx+radius*Math.cos(j*Math.PI/3),cy+radius*Math.sin(j*Math.PI/3)]);
    const q=clip(hex,a,b,c,d),ink=palette[(mix(seed+ix*37+iy*109)>>>0)%palette.length]!;
    if(q.length<3)continue;
    for(let i=1;i<q.length-1;i++)s.tri(name+".hexPaint","hexPaint",ink,at(...q[0]!),at(...q[i]!),at(...q[i+1]!),NO);
   }
 };
 const mural=g==="4622394713"?(rear?[]:official):part==="4622393774"?[13.4,19.5]:[];
 const zones= mural.map(m=>[Math.max(0,m-2.4),Math.min(L,m+2.4)] as const);
 const ordinary=(left:number,right:number,y:number,k:number)=>{
  if(right-left<1e-5)return;
  const n=Math.max(1,Math.round((right-left)/3.2));
  for(let j=0;j<n;j++){
   const a=left+(right-left)*j/n,b=left+(right-left)*(j+1)/n,span=b-a;
   const narrow=(k+j)%7===3; const inset=Math.min(.59,span*(narrow?.30:.12)),p=a+inset,q=b-inset;
   const sill=y+dy*.40,head=y+dy*.79;
   box("twinApron",rear?"pale":"baseGray",[a,b,y,sill]);
   box("twinPanel","chalk",[a,p,sill,head]);
   box("twinPanel","chalk",[q,b,sill,head]);
   box("twinPanel","chalk",[a,b,head,y+dy]);
   windows("twinStrip",p,q,sill,head,narrow?1:s.lod==="near"?3:2,.04);
  }
 };
 for(let i=0;i<slices;i++){
  const y=h0+i*dy, end=y+dy;
  let left=0;
  for(const [j,[lo0,hi]] of zones.entries()){
   const lo=Math.max(left,lo0);if(hi-lo<.15)continue;
   ordinary(left,lo,y,i);
   const cx=(lo+hi)/2, p=Math.max(lo+.12,cx-.44),q=Math.min(hi-.12,cx+.44);
   const sill=y+dy*.40,head=y+dy*.77;
   tile(lo,hi,y,sill,cx,j);
   tile(lo,p,sill,head,cx,j);
   tile(q,hi,sill,head,cx,j);
   tile(lo,hi,head,end,cx,j);
   windows("twinStairWindow",p,q,sill,head,1,.072);
   left=hi;
  }
  ordinary(left,L,y,i);
 }
 return {windowCount:count,schematicEntrances:entranceCount};
}
