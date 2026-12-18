import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Fixture=Readonly<{x:number;z:number}>;
function local(p:Fixture,u:XZ){
 const n:XZ=[-u[1],u[0]];
 return {n,at:(a:number,h:number,b:number):XYZ=>[p.x+u[0]*a+n[0]*b,h,p.z+u[1]*a+n[1]*b]};
}
export function drawObservedSlideTower(s:Survey,p:Fixture,u:XZ){
 const {at,n}=local(p,u),id="kondratovo.vodoprovodnaya.playcourt.6981965960.tower";
 for(const [i,a] of [-.68,.68].entries())for(const [j,b] of [-.81,.49].entries())
  s.box(id+".post"+i+"."+j,"playTowerPost","shopWalnut",at(a,1.52,b),u,n,.102,2.96,.102);
 s.box(id+".platform","playDeck","bark",at(.03,2.068,-.15),u,n,1.55,.14,1.46);
 for(const [i,b] of [-.82,.52].entries())
  s.box(id+".platformRail"+i,"playGuardRail","bark",at(-.04,2.72,b),u,n,1.47,.085,.081);
 s.box(id+".endRail","playGuardRail","bark",at(-.66,2.71,-.15),n,u,1.25,.085,.065);
 const aw=at(-.91,2.99,-1.03),bw=at(.91,2.99,-1.03),ae=at(-.91,2.99,.74),be=at(.91,2.99,.74);
 const crestW=at(-.91,3.54,-.15),crestE=at(.91,3.54,-.15);
 s.quad(id+".roofLong","smallPlayTowerRoof","weatheredAnthraciteRoof",aw,bw,crestE,crestW,[0,1,0]);
 s.quad(id+".roofReturn","smallPlayTowerRoof","weatheredAnthraciteRoof",ae,be,crestE,crestW,[0,1,0]);
 s.tri(id+".roofgableNorth","smallRoofGable","shopWalnut",aw,ae,crestW,[-u[0],0,-u[1]]);
 s.tri(id+".roofgableSouth","smallRoofGable","shopWalnut",bw,be,crestE,[u[0],0,u[1]]);
 for(const [i,b] of [-.55,.13].entries())s.rod(id+".stairRail"+i,"timberStairStringer","bark",at(-2.01,.050,b),at(-.68,2.05,b),.046,.043,5);
 const stairs=s.lod==="far"?5:9;
 for(let i=1;i<=stairs;i++)s.box(id+".stair"+i,"openWoodenStep","bark",at(-2.0+1.32*i/stairs,2.02*i/stairs,-.21),u,n,.187,.076,.75);

 // Continuous sweep with a flattened exit and a genuine open rim. Use
 // analytic radial normals so tube turns still read in the cheap LOD.
 const K=s.lod==="near"?29:s.lod==="mid"?17:10,J=s.lod==="near"?10:s.lod==="mid"?8:6,R=.36;
 const center=(t:number):XYZ=>{
  const a=t*8.15,l=t>.88?1+(t-.88)*1.13:1,fall=t<.86?2.16*t:1.858+(t-.86)*.51;
  return at(.86+Math.cos(a)*.81*l,2.38-fall,.49+Math.sin(a)*.92*l);
 };
 const H=(k:number,j:number,r:number)=>{
  const t=k/K,c=center(t),g=center(Math.max(0,t-.002)),h=center(Math.min(1,t+.002));
  const dx=h[0]-g[0],dy=h[1]-g[1],dz=h[2]-g[2],q=Math.hypot(dx,dy,dz),xz=Math.hypot(dx,dz);
  const a:XYZ=[-dz/xz,0,dx/xz],b:XYZ=[dy*a[2]/q,(dz*a[0]-dx*a[2])/q,-dy*a[0]/q];
  const f=(j%J)*Math.PI*2/J;
  const w:XYZ=[Math.cos(f)*a[0]+Math.sin(f)*b[0],Math.cos(f)*a[1]+Math.sin(f)*b[1],Math.cos(f)*a[2]+Math.sin(f)*b[2]];
  const v:XYZ=[c[0]+r*w[0],c[1]+r*w[1],c[2]+r*w[2]];
  return {v,w};
 };
 for(let i=0;i<K;i++)for(let j=0;j<J;j++){
  const a=H(i,j,R),b=H(i,j+1,R),c=H(i+1,j+1,R),d=H(i+1,j,R);
  s.tri(id+".tube.outer","creamTubeSlide","shutterBuff",a.v,b.v,c.v,a.w,[a.w,b.w,c.w]);s.tri(id+".tube.outer","creamTubeSlide","shutterBuff",a.v,c.v,d.v,a.w,[a.w,c.w,d.w]);
  if(i>=K-2){
   const ia=H(i,j,R-.046),ib=H(i,j+1,R-.046),ic=H(i+1,j+1,R-.046),id0=H(i+1,j,R-.046);
   s.quad(id+".tube.darkInner","slideInnerWall","shopWalnut",ia.v,ib.v,ic.v,id0.v,[-ia.w[0],-ia.w[1],-ia.w[2]]);
  }
  if(i===K-1){
   const e=H(i+1,j,R-.046),f=H(i+1,j+1,R-.046),v=center(1),w=center(.998);
   s.quad(id+".tube.rim","slideRim","chalk",d.v,c.v,f.v,e.v,[v[0]-w[0],v[1]-w[1],v[2]-w[2]]);
  }
 }
 if(s.lod!=="far")for(const [i,t] of [.26,.54,.79].entries()){
  const [x,y,z]=center(t);
  s.rod(id+".tube.mount"+i,"slideSupport","seamConcrete",[x,.049,z],[x,y-.26,z],.05,.05,6);
 }
 s.box(id+".tube.entry","tubeEntryCollar","shutterBuff",at(1.34,2.38,.49),u,n,.50,.66,.70);
}
export function drawObservedTwinSwings(s:Survey,p:Fixture,u:XZ){
 const {at,n}=local(p,u),id="kondratovo.vodoprovodnaya.playcourt.6981965960.swings";
 for(const a of [-1.52,1.52]){
  for(const b of [-.79,.79])s.rod(id+".aFrame"+a+"."+b,"woodSwingAFrame","bark",at(a,.043,b),at(a,2.25,0),.059,.061,6);
  if(s.lod!=="far")s.rod(id+".tie"+a,"swingSideBrace","seamConcrete",at(a,.95,-.46),at(a,.95,.46),.044,.044,5);
 }
 s.rod(id+".beam","swingTopBeam","shopWalnut",at(-1.68,2.27,0),at(1.68,2.27,0),.071,.071,7);
 for(const [i,a] of [-.69,.69].entries()){
  for(const [j,b] of [a-.19,a+.19].entries())s.rod(id+".chain"+i+"."+j,"swingHanger","seamConcrete",at(b,.49,0),at(b,2.23,0),.012,.013,4);
  s.box(id+".seat"+i,"rubberSwingSeat","black",at(a,.48,0),u,n,.419,.042,.212);
 }
}
