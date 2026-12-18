import {Survey,type XYZ,type XZ,type Ink} from "../../../../../construction/observed-model";
import {vodLowerCabinet,vodLowerCabinetSource} from "./g6763973854";
import source from "./source.json";
export {vodLowerCabinet,vodLowerCabinetSource};
export const vodLowerVisibleSource=source;
export const vodLowerVisibleCards=[vodLowerCabinet.card] as const;

const ownerCell="x4-z3";
type Bounds=readonly [number,number,number,number];
const bounds:Record<string,Bounds>={[ownerCell]:[385.13,289.98,441.01,307.13]};
const regions:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=source.triangles;
const pts=(p:number[]):XYZ=>[p[0]!/1000,.018,p[1]!/1000];
for(const [id,layers] of Object.entries(regions)){
 for(const ts of Object.values(layers))for(const t of ts)for(const p of t){
  const [x,,z]=pts(p),b=bounds[id]??[Infinity,Infinity,-Infinity,-Infinity];
  bounds[id]=[Math.min(x,b[0]),Math.min(z,b[1]),Math.max(x,b[2]),Math.max(z,b[3])];
 }
}
export const vodLowerVisibleCellBounds:Readonly<Record<string,Bounds>>=Object.freeze(bounds);

/** One visible external span only. Approximate photos, not a reconstruction
 * of an operational utility route or the closed roadway behind it. */
function drawPipe(s:Survey){
 const [p,q]=source.photoPipe.supports.map(([x,z])=>[x!,z!] as XZ) as [XZ,XZ];
 const {heightM:h,radiusM:r}=source.photoPipe;
 const dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz),u:XZ=[dx/l,dz/l],n:XZ=[-u[1],u[0]];
 const near=s.lod==="near",far=s.lod==="far";
 const at=(d:number,y:number,num=0):XYZ=>[p[0]+d*u[0]+num*n[0],y,p[1]+d*u[1]+num*n[1]];
 const k="kondratovo.vodLowerVisible.externalSpan.";
 for(const [i,d] of [0,l].entries()){
  s.box(k+"support"+i,"observedSupport","deepBrick",at(d,(h-.36)*.5),u,n,.29,h-.36,.31);
  s.box(k+"cap"+i,"observedSupportTop","umber",at(d,h-.355),u,n,.51,.17,.89);
  if(!far){
   s.box(k+"base"+i,"observedFooting","seamConcrete",at(d,.115),u,n,.66,.23,.63);
   if(near)s.rod(k+"collar"+i,"pipeSeam","zinc",at(d-.035,h),at(d+.035,h),r+.028,r+.028,10);
  }
 }
 s.rod(k+"pipe","visibleExternalPipe","fadedZincRoof",at(-.52,h),at(l+.13,h),r,r,near?12:far?6:8);
 s.rod(k+"drop","observedDownturn","baseGray",at(l+.13,1.10),at(l+.13,h-.02),r*.85,r*.9,near?10:6);
}
export function drawVodLowerVisible(s:Survey,activeGameCell?:string,overview=false,panorama=true){
 let owners=0,vergeTriangles=0,pipes=0;
 const use=(id:string)=>!activeGameCell||activeGameCell===id;
 if(use(ownerCell)){
  vodLowerCabinet.place(s,panorama&&!overview?"panorama":"archive");owners++;
  if(!overview){drawPipe(s);pipes++;}
 }
 for(const [id,layers] of Object.entries(regions)){
  if(!use(id))continue;
  for(const [key,ts] of Object.entries(layers)){
   const ink:Ink=key==="grass"?"roadsideTurf":"vergeDirtTread";
   for(const [a,b,c] of ts){
    s.tri("kondratovo.vodLowerVisible.shoulder."+key+"."+id,"observedRoadShoulder",ink,pts(a!),pts(b!),pts(c!),[0,1,0]);
    vergeTriangles++;
   }
  }
 }
 return {owners,vergeTriangles,pipes};
}