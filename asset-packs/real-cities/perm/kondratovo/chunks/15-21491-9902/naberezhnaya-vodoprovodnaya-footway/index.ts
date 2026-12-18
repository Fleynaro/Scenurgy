import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import {redRoadsideShed} from "./g6799074874";
import {darkRoadsideShed} from "./g6985986880";
import source from "./source.json";

export const vodNabFootwaySource=source;
export const vodNabFootwayCards=[redRoadsideShed.card,darkRoadsideShed.card] as const;
export const vodNabFootwayOwners=[redRoadsideShed,darkRoadsideShed] as const;

const [a,b,c]=source.axes.map(([x,z])=>[x!,z!] as XZ) as [XZ,XZ,XZ];
const t0:XZ=[(b[0]-a[0])/Math.hypot(b[0]-a[0],b[1]-a[1]),(b[1]-a[1])/Math.hypot(b[0]-a[0],b[1]-a[1])];
const t1:XZ=[(c[0]-b[0])/Math.hypot(c[0]-b[0],c[1]-b[1]),(c[1]-b[1])/Math.hypot(c[0]-b[0],c[1]-b[1])];
// The rail is on the parcel-facing edge of the separate existing sidewalk.
// Its run limits and rail/terrain widths are visual estimates, not archive lines.
const path=(m:number,v:number):XZ=>{
 const t=m<0?t0:t1;
 return [b[0]+m*t[0]+v*t[1],b[1]+m*t[1]-v*t[0]];
};
const W=.96;
export const vodNabFootwayGuardRuns=[[-46,-5.7],[5.3,25.9]] as const;
export const vodNabFootwayWidthM=1.55;
const xyz=([x,z]:XZ,h:number):XYZ=>[x,h,z];
const key=([x,z]:XZ)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
const midpoint=([x,z]:XZ,[y,w]:XZ):XZ=>[(x+y)*.5,(z+w)*.5];
const sourceCell="x5-z3";
type Panel={p:XZ,q:XZ,cell:string,begin:boolean};
const rails:Panel[]=[];
for(const [start,end] of vodNabFootwayGuardRuns){
 const n=Math.ceil((end-start)/2.67);
 for(let i=0;i<n;i++){
  const p=path(start+(end-start)*i/n,W),q=path(start+(end-start)*(i+1)/n,W);
  rails.push({p,q,cell:key(midpoint(p,q)),begin:i===0});
 }
}
export const vodNabFootwayRailPanels=rails;
type Strip={pts:readonly [XZ,XZ,XZ,XZ],cell:string,ink:Ink};
const strips:Strip[]=[];
// Smaller turf islands behind the southwest guard; no drive or parking geometry.
const profile=[[-44,2.5],[-37,4.7],[-30,5.20],[-23,5.85],[-17,4.50],[-11,3.8],[-6.05,2.03]] as const;
for(let i=1;i<profile.length;i++){
 const [l,lw]=profile[i-1]!,[r,rw]=profile[i]!;
 const zone=key(path((l+r)/2,1.3));
 strips.push({pts:[path(l,1.06),path(r,1.06),path(r,rw*.8),path(l,lw*.81)],cell:zone,ink:"roadsideTurf"});
 strips.push({pts:[path(l,lw*.81),path(r,rw*.8),path(r,rw),path(l,lw)],cell:zone,ink:"vergeDirtTread"});
}
type Bounds=[number,number,number,number];
const bounds:Record<string,Bounds>={[sourceCell]:[509.30,368.04,517.94,379.84]};
function take(cell:string,[x,z]:XZ,pad=0){
 const r=bounds[cell]??[Infinity,Infinity,-Infinity,-Infinity];
 bounds[cell]=[Math.min(r[0],x-pad),Math.min(r[1],z-pad),Math.max(r[2],x+pad),Math.max(r[3],z+pad)];
}
for(const {p,q,cell} of rails){take(cell,p,.07);take(cell,q,.07);}
for(const {pts,cell} of strips)for(const p of pts)take(cell,p);
export const vodNabFootwayCellBounds:Readonly<Record<string,readonly number[]>>=Object.freeze(bounds);

/** Only the guard, verge and two reviewed structures. Do not remake the footway
 * or add the private approach behind the separately authored mouth. */
export function drawVodNabFootway(s:Survey,activeGameCell?:string,overview=false,panorama=true){
 let guardPanels=0,vergePatches=0,owners=0;
 const use=(id:string)=>!activeGameCell||activeGameCell===id;
 const prefix="kondratovo.vodoprovodnayaNaberezhnayaGuard.";
 for(const [i,{pts,cell,ink}] of strips.entries()){
  if(!use(cell))continue;
  const [p,q,r,t]=pts.map(v=>xyz(v,.019)) as [XYZ,XYZ,XYZ,XYZ];
  s.quad(prefix+"verge."+i,"observedVerge",ink,p,q,r,t,[0,1,0]);vergePatches++;
 }
 if(!overview)for(const [i,{p,q,cell,begin}] of rails.entries()){
  if(!use(cell))continue;
  const n=prefix+"panel."+i,ink="fadedZincRoof",top=.86,low=.36;
  if(begin)s.rod(n+".first","guardPost",ink,xyz(p,.045),xyz(p,top+.035),.031,.031,5);
  s.rod(n+".post","guardPost",ink,xyz(q,.045),xyz(q,top+.035),.031,.031,5);
  s.rod(n+".top","guardBeam",ink,xyz(p,top),xyz(q,top),.026,.026,5);
  if(s.lod!=="far"){
   s.rod(n+".lower","guardBeam",ink,xyz(p,low),xyz(q,low),.019,.019,4);
   const m=midpoint(p,q),rev=i%2===0;
   s.rod(n+".brace0","guardDiagonal",ink,xyz(p,rev?top:low),xyz(m,rev?low:top),.014,.014,4);
   s.rod(n+".brace1","guardDiagonal",ink,xyz(m,rev?low:top),xyz(q,rev?top:low),.014,.014,4);
  }
  guardPanels++;
 }
 if(use(sourceCell))for(const owner of vodNabFootwayOwners){owner.place(s,panorama&&!overview?"panorama":"archive");owners++;}
 return {guardPanels,vergePatches,owners};
}