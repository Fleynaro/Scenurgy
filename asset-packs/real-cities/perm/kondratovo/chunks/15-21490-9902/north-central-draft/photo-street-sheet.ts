import type {XYZ,XZ} from "../../../../../construction/observed-model";
import type {RoughFootprint,RoughProfile} from "../../../construction/rough-owner";
import {exterior} from "./exterior";

interface RoofRead {key:string;eave:number;ridge:number;lip:number;stations:readonly string[]}
/** Common folded-sheet construction, independently frozen readings per owner. The two
 * roofs are in FRONT of a much larger sports building: its profile does not belong to
 * either of these low structures. No access, doors or institutional uses are inferred. */
export function photoStreetSheet(source:RoughFootprint,profile:RoughProfile,r:RoofRead){
 return exterior(source,profile,(s,shift)=>{
  const raw=source.parts[0]!.polys[0]!.rings[0]!,q:XZ[]=raw.map(v=>[v[0]/100-shift[0],v[1]/100-shift[1]]);
  const mid=(a:XZ,b:XZ):XZ=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
  const ax=mid(q[0]!,q[3]!),bx=mid(q[1]!,q[2]!),axis=Math.hypot(ax[0]-bx[0],ax[1]-bx[1]);
  const u:XZ=[(ax[0]-bx[0])/axis,(ax[1]-bx[1])/axis];
  const c0=mid(q[0]!,q[1]!),c1=mid(q[2]!,q[3]!),span=Math.hypot(c0[0]-c1[0],c0[1]-c1[1]);
  const n:XZ=[(c0[0]-c1[0])/span,(c0[1]-c1[1])/span];const {eave:h,ridge:ridge,key}=r;
  const X=(p:XZ,y:number,along=0,across=0):XYZ=>[p[0]+u[0]*along+n[0]*across,y,p[1]+u[1]*along+n[1]*across];
  const e=q.map((p,i)=>X(p,h,(i===0||i===3?1:-1)*r.lip,(i<2?1:-1)*r.lip)),A=X(ax,ridge,r.lip),B=X(bx,ridge,-r.lip);
  s.quad(key+".sheet.front","foldedSheetRoof","weatheredGreenRoof",e[0]!,e[1]!,B,A,[0,1,0]);
  s.quad(key+".sheet.back","foldedSheetRoof","weatheredGreenRoof",A,B,e[2]!,e[3]!,[0,1,0]);
  const tread=(v:XYZ):XYZ=>[v[0],v[1]-.085,v[2]];
  for(let i=0;i<4;i++){const a=e[i]!,b=e[(i+1)%4]!,m=mid([a[0],a[2]],[b[0],b[2]]),center=mid(ax,bx);
   if(i%2===0)s.quad(key+".lip."+i,"metalEaves","weatheredGreenRoof",a,b,tread(b),tread(a),[m[0]-center[0],0,m[1]-center[1]]);}
  s.tri(key+".end.a","gableCladding","warmBand",X(q[0]!,h),X(q[3]!,h),X(ax,ridge),[u[0],0,u[1]]);
  s.tri(key+".end.b","gableCladding","warmBand",X(q[1]!,h),X(q[2]!,h),X(bx,ridge),[-u[0],0,-u[1]]);
  if(s.lod!=="far")s.rod(key+".ridge","ridgeFlashing","weatheredGreenRoof",A,B,.043,.043,5);
  // Fine seams express the observed material at close range, not a counted panel schedule.
  if(s.lod==="near"){const lerp=(a:XYZ,b:XYZ,t:number):XYZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t+.018,a[2]+(b[2]-a[2])*t];
   for(let i=1;i<12;i++){const t=i/12,ridgePoint=lerp(A,B,t);
    s.rod(key+".seam.front."+i,"sheetFold","weatheredGreenRoof",lerp(e[0]!,e[1]!,t),ridgePoint,.016,.016,4);
    s.rod(key+".seam.back."+i,"sheetFold","weatheredGreenRoof",ridgePoint,lerp(e[3]!,e[2]!,t),.016,.016,4);}}
  return {facadeEvidence:"public roof/frieze only; plant screening and unseen parts not interpreted",reviewedStreetCameras:r.stations.length,
   estimatedEaveM:h,estimatedRidgeM:ridge,sourceHeightM:3,roofOverhangEstimateM:r.lip,roofShapeConfidence:"working visual estimate"};
 },r.eave);
}

