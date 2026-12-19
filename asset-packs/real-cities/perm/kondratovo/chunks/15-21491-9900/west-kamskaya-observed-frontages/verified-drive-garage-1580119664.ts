import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";

export const garageGroup="1580119664";
export const garageFront=[[-331.109,1189.059],[-326.984,1183.981]] as const;
const a=garageFront[0],b=garageFront[1],L=Math.hypot(b[0]-a[0],b[1]-a[1]);
const u:XZ=[(b[0]-a[0])/L,(b[1]-a[1])/L],n:XZ=[u[1],-u[0]];
export const garageDoor={startM:1.41,endM:4.29,heightM:2.08} as const;
const eave=2.58;
type Wall=readonly [number,number,number,number,number,number];
type Top=readonly [number,number,number,number,number,number,number];
const tag="kondratovo.west-kamskaya.observed.b"+garageGroup+".verified-drive.";

/** Station 2618's near garage matches this one front ring in XY. Keep the
 * neighboring 3 m and the rear 6 m surfaces archival rather than attributing
 * the dark door or window slits to their obscured geometry. */
export function drawVerifiedGarageWall(s:Survey,id:string,wall:number,w:Wall,o:XZ):boolean{
 if(id!==garageGroup||wall<4||wall>7||w[0]!==0||w[1]!==3)return false;
 const [,,x,z,X,Z]=w,dx=X-x,dz=Z-z,l=Math.hypot(dx,dz),out:XYZ=[dz,0,-dx];
 const eu:XZ=[dx/l,dz/l],en:XZ=[eu[1],-eu[0]];
 const pt=(t:number,y:number,d=0):XYZ=>[x+t*eu[0]+d*en[0]-o[0],y,z+t*eu[1]+d*en[1]-o[1]];
 const k=tag+"face"+wall;
 const masonry=(p:number,q:number,y:number,h:number)=>s.quad(k+".masonry","observedBuffGarageMasonry","warmBrick",pt(p,y),pt(q,y),pt(q,h),pt(p,h),out);
 if(wall===6&&x===a[0]&&z===a[1]&&X===b[0]&&Z===b[1]){
  const {startM:l,endM:r,heightM:h}=garageDoor;
  masonry(0,l,0,eave);masonry(r,L,0,eave);masonry(l,r,h,eave);
  const inner=(p:number,q:number,y:number,h:number,d:number)=>s.quad(k+".door","observedDarkGarageDoor","garageRollSteel",pt(p,y,d),pt(q,y,d),pt(q,h,d),pt(p,h,d),out);
  inner(l,r,.028,h,-.086);
  s.quad(k+".left-jamb","recessedGarageReveal","warmBrick",pt(l,0),pt(l,0,-.09),pt(l,h,-.09),pt(l,h),[eu[0],0,eu[1]]);
  s.quad(k+".right-jamb","recessedGarageReveal","warmBrick",pt(r,0,-.09),pt(r,0),pt(r,h),pt(r,h,-.09),[-eu[0],0,-eu[1]]);
  s.quad(k+".lintel","recessedGarageLintel","deepBrick",pt(l,h,-.09),pt(r,h,-.09),pt(r,h),pt(l,h),[0,-1,0]);
  if(s.lod==="near")for(let i=1;i<=16;i++)s.box(k+".slat"+i,"formedRollingDoorSlat","garageRollSteel",pt((l+r)/2,.035+i*.12,-.077),u,n,r-l-.055,.016,.028);
  s.box(k+".threshold","observedGarageThreshold","stone",pt((l+r)/2,.032,-.015),u,n,r-l,.063,.20);
 }else{
  masonry(0,l,0,eave);
  // Only the visible southeast side carries two high slits; the north and
  // rear face cannot be recovered from this image and remain unadorned.
  if(wall===7&&s.lod!=="far")for(const [i,t] of [.16,.31].entries()){
   s.box(k+".frame"+i,"observedGarageSideFrame","deepBrick",pt(l*t,1.93,.009),eu,en,.70,.38,.034);
   s.box(k+".window"+i,"observedGarageSideGlazing","glass2",pt(l*t,1.93,.029),eu,en,.61,.29,.020);
  }
 }
 s.quad(k+".cap","observedGarageParapetEdge","weatheredAnthraciteRoof",pt(0,eave-.09,.008),pt(l,eave-.09,.008),pt(l,eave,.008),pt(0,eave,.008),out);
 return true;
}
export function drawVerifiedGarageCap(s:Survey,id:string,index:number,t:Top,o:XZ):boolean{
 if(id!==garageGroup||(index!==2&&index!==3)||t[0]!==3)return false;
 const [,x,z,X,Z,U,V]=t,p=(x:number,z:number):XYZ=>[x-o[0],eave+.004,z-o[1]];
 s.tri(tag+".roof","observedGarageSheetRoof","weatheredAnthraciteRoof",p(x,z),p(X,Z),p(U,V),[0,1,0]);return true;
}
