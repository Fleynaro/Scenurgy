import type { Ink,Survey,XYZ,XZ } from "../../../../../construction/observed-model";

/** MapToGame residential source walls and two public ground views; no catalogue address assignment. */
export const shosseynayaCottageEvidence={
  clad:{id:"2001223577",j:[351,355],refs:[1758789423,1758789416],walls:[0,19],archivedPlate:6,observedRidgeEstimate:7.18},
  gable:{id:"1580367384",j:[344],refs:[1758789416,1758789423],archivedHeight:null,observedPlateEstimate:3.18,observedRidgeEstimate:5.82}
} as const;
type W=readonly [number,number,number,number,number,number];
const roofInk:Ink="wineSheetRoof";
const v=(p:XZ,y:number,o:XZ):XYZ=>[p[0]-o[0],y,p[1]-o[1]];
const lerp=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const up:XYZ=[0,1,0];
const clad=shosseynayaCottageEvidence.clad, gable=shosseynayaCottageEvidence.gable;

function panel(d:Survey,k:string,w:W,o:XZ){
 const [lo,hi,x,z,X,Z]=w,len=Math.hypot(X-x,Z-z),dx=(X-x)/len,dz=(Z-z)/len,normal:XYZ=[dz,0,-dx];
 const pos=(u:number,y:number,n:number):XYZ=>[x+dx*u+n*dz-o[0],y,z+dz*u-n*dx-o[1]];
 function rect(tag:string,ink:Ink,u:number,r:number,b:number,t:number,n=0){
  if(r-u>.001&&t-b>.001)d.quad(k+"."+tag,tag,ink,pos(u,b,n),pos(r,b,n),pos(r,t,n),pos(u,t,n),normal);
 }
 if(lo===0) {
  rect("pitchedHousePlinth","wineSheetRoof",0,len,lo,hi);
  if(d.lod!=="far")rect("baseFlashing","agedBrownRibbedMetal",0,len,hi-.07,hi,.022);
 }else{
  const log=len*.23,joint=len*.25;
  rect("darkTimberBays","shopWalnut",0,log,lo,hi);
  rect("paleHorizontalCladding","creamSlat",log,len,lo,hi);
  rect("projectingCornerTrim","sill",log,joint,lo,hi,.030);
  const a=len*.50,b=len*.68,y=lo+.65,t=hi-.86;
  rect("windowCasing","frame",a-.062,b+.062,y-.063,t+.063,.027);
  rect("windowPane","smokeGlass",a,b,y,t,.038);
  if(d.lod!=="far")for(let i=1;i<3;i++){const u=a+(b-a)*i/3;rect("windowMullion","frame",u-.019,u+.019,y,t,.060);}
  if(d.lod==="near"){
   for(let p=lo+.148;p<hi-.05;p+=.148){
    rect("timberCourse","agedBrownRibbedMetal",.018,log-.013,p,p+.018,.025);
    if(p<y-.071||p>t+.067)rect("sidingCourse","panelConcrete",joint,len-.014,p,p+.008,.017);
    else {
     rect("sidingCourse","panelConcrete",joint,a-.09,p,p+.008,.017);
     rect("sidingCourse","panelConcrete",b+.09,len-.014,p,p+.008,.017);
    }
   }
  }
 }
}
/** Only the two documented lower/upper walls; generic surface at this exact wall is replaced. */
export function paintShosseynayaCottageFace(d:Survey,id:string,index:number,a:W,o:XZ){
 if(id!==clad.id||!clad.walls.some(x=>x===index))return false;
 panel(d,"kondratovo.shosseynaya.red-hip.wall"+index,a,o);
 return true;
}

/** Replace the flat six-metre top with the observed low hip, retaining the exact
 * source perimeter. Split the longer north edge at the original surveyed corner. */
export function paintShosseynayaCladHip(d:Survey,id:string,o:XZ){
 if(id!==clad.id)return false;
 const a:XZ=[749.807,1339.323],b:XZ=[745.364,1345.033],c:XZ=[754.921,1352.651],f:XZ=[755.556,1352.968],e:XZ=[760.317,1346.623],g:XZ=[750.125,1338.688];
 const tail=lerp(b,g,.5),head=lerp(f,e,.5),m=lerp(tail,head,.24),n=lerp(tail,head,.76);
 const z=clad.archivedPlate,top=clad.observedRidgeEstimate,k="kondratovo.shosseynaya.red-hip.roof";
 const lift=(p:XZ)=>v(p,p===m||p===n?top:z,o);
 for(const [x,y,t] of [[b,a,m],[a,g,m],[g,e,n],[g,n,m],[e,f,n],[f,c,n],[c,m,n],[c,b,m]] as const)
  d.tri(k,"observedHippedRoof",roofInk,lift(x),lift(y),lift(t),up);
 if(d.lod!=="far")d.rod(k+".ridge","ridgeCapping",roofInk,lift(m),lift(n),.044,.044,5);
 return true;
}

const gablePlan = [[732.677,1317.108],[739.024,1308.542],[750.129,1317.429],[743.781,1325.677]] as const;

/** This signed footprint has no source height. Both archived views show the
 * same pitched roof and warm masonry. Estimates affect only this fully identified
 * house; neither the original survey plan nor neighbouring assets are altered. */
export function drawShosseynayaObservedGable(d:Survey,id:string,o:XZ){
 if(id!==gable.id)return false;
 const [a,b,c,e]=gablePlan,h=gable.observedPlateEstimate,rise=gable.observedRidgeEstimate,k="kondratovo.shosseynaya.gable";
 // The fronts face Shosseynaya along the original northwest edge, with a large
 // gable and a lower adjacent gable. The two slopes meet at a genuine valley.
 const sections=[[0,.64,rise],[.64,1,4.87]] as const;
 for(const [low,high,crest] of sections){
  const u=lerp(e,a,low),U=lerp(c,b,low),w=lerp(e,a,high),W=lerp(c,b,high),r=lerp(u,w,.5),R=lerp(U,W,.5);
  for(const [p,q,t,y,yy,ty] of [[u,U,R,h,h,crest],[u,R,r,h,crest,crest],[r,R,W,crest,crest,h],[r,W,w,crest,h,h]] as const)
   d.tri(k+".roof","observedGabledRoof","weatheredAnthraciteRoof",v(p,y,o),v(q,yy,o),v(t,ty,o),up);
  if(d.lod!=="far")d.rod(k+".ridge","ridgeCapping","weatheredAnthraciteRoof",v(r,crest,o),v(R,crest,o),.037,.037,5);
 }
 const ring=[a,b,c,e] as const;
 for(let i=0;i<4;i++){
  const p=ring[i]!,q=ring[(i+1)%4]!,l=Math.hypot(q[0]-p[0],q[1]-p[1]),tx=(q[0]-p[0])/l,tz=(q[1]-p[1])/l,n:XYZ=[tz,0,-tx];
  const pt=(u:number,y:number,nudge=0):XYZ=>[p[0]+tx*u-o[0]+nudge*tz,y,p[1]+tz*u-o[1]-nudge*tx];
  const strip=(tag:string,ink:Ink,u:number,v:number,s:number,t:number,m=0)=>d.quad(k+"."+tag,tag,ink,pt(u,s,m),pt(v,s,m),pt(v,t,m),pt(u,t,m),n);
  strip("masonryFacade","warmBrick",0,l,.24,h);
  strip("foundationCourse","seamConcrete",0,l,0,.24);
  if(i===3||i===1)for(const [low,high,crest] of sections){
   const u=(i===3?low:1-high)*l,v=(i===3?high:1-low)*l;
   d.tri(k+".gable","gableCladding","creamSlat",pt(u,h),pt(v,h),pt((u+v)/2,crest),n);
  }
  // Only the west-facing public gable is documented square-on; the side exposure is
  // mostly plain brick, and set-back bays are not invented on rear faces.
  if(i===3){
   const u=l*.29,b=h*.31,t=h*.77;
   strip("windowReveal","shopWalnut",u-.88,u+.88,b-.09,t+.08,.031);
   strip("windowPane","smokeGlass",u-.80,u+.80,b,t,.046);
   if(d.lod!=="far"){
    strip("windowFrame","frame",u-.022,u+.022,b,t,.061);
    strip("windowSill","sill",u-.91,u+.91,b-.10,b-.053,.059);
   }
   strip("gableVent","shopWalnut",l*.265,l*.375,h+.60,h+1.44,.033);
  }
  if(d.lod!=="far")strip("eaveFascia","agedBrownRibbedMetal",0,l,h-.08,h+.07,.029);
 }
 return true;
}
