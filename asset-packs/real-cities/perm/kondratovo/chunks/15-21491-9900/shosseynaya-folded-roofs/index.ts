import type { Ink,Survey,XYZ,XZ } from "../../../../../construction/observed-model";

type Wall=readonly [number,number,number,number,number,number];
type Profile=readonly [position:number,height:number][];
export const shosseynayaFoldedEvidence={
 gambrel:{id:"1580367334",row:343,refs:[1758789410,1758789404],archiveHeight:0,cap:3.02,ridge:5.76},
 cream:{id:"3904604950",row:345,refs:[1758789416,1758789410],archiveHeight:3,cap:3,ridge:5.18},
 timber:{id:"2001222947",row:352,refs:[1758789410,1758789404],archiveHeight:6},
 render:{id:"2001223307",row:349,refs:[1758789416,1758789410],archiveHeight:3}
} as const;
const {gambrel,cream,timber,render}=shosseynayaFoldedEvidence;
const put=(p:XZ,y:number,o:XZ):XYZ=>[p[0]-o[0],y,p[1]-o[1]];
const blend=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const up:XYZ=[0,1,0];

function wall(s:Survey,key:string,o:XZ,w:Wall){
 const [bottom,top,x,z,X,Z]=w,len=Math.hypot(X-x,Z-z),dx=(X-x)/len,dz=(Z-z)/len,normal:XYZ=[dz,0,-dx];
 const pt=(u:number,h:number,n=0):XYZ=>[x+dx*u+dz*n-o[0],h,z+dz*u-dx*n-o[1]];
 function rect(tag:string,ink:Ink,u:number,v:number,h:number,H:number,n=0){
  if(v-u>.001&&H-h>.001)s.quad(key+"."+tag,tag,ink,pt(u,h,n),pt(v,h,n),pt(v,H,n),pt(u,H,n),normal);
 }
 function window(center:number,y:number,h:number,w:number){
  const u=center-w/2,v=center+w/2;
  rect("windowCasing","sill",u-.052,v+.052,y-.045,y+h+.044,.028);
  rect("glassPane","smokeGlass",u,v,y,y+h,.044);
  if(s.lod!=="far")rect("windowMullion","frame",center-.017,center+.017,y,y+h,.058);
 }
 return {bottom,top,len,pt,rect,window};
}

const creaseA=[[691.115,1286.322],[695.558,1280.571],[709.835,1291.402],[705.392,1297.43]] as const;
const creaseB=[[716.813,1307.903],[721.574,1301.558],[731.409,1309.175],[726.965,1315.203]] as const;
/** Roof parameters describe documented pitch changes across each exact source
 * footprint; shared tessellation produces no approximate roof plate edges. */
function roof(s:Survey,k:string,p:readonly [XZ,XZ,XZ,XZ],q:Profile,o:XZ,ink:Ink,flank:Ink){
 const [a,b,c,e]=p,h=q[0]![1];
 const sideX=b[0]-a[0],sideZ=b[1]-a[1],l=Math.hypot(sideX,sideZ),n:XYZ=[sideZ/l,0,-sideX/l];
 for(let i=0;i<q.length-1;i++){
  const [u,y]=q[i]!,[v,Y]=q[i+1]!,f=blend(a,b,u),g=blend(a,b,v),F=blend(e,c,u),G=blend(e,c,v);
  s.quad(k+".roof","observedFoldedRoof",ink,put(f,y,o),put(F,y,o),put(G,Y,o),put(g,Y,o),up);
  for(const [x,z,no] of [[f,g,n],[F,G,[-n[0],0,-n[2]]]] as const)
   s.quad(k+".gable","observedGableInfill",flank,put(x,h,o),put(z,h,o),put(z,Y,o),put(x,y,o),no);
 }
 // Ridge and verge bands belong to the same material; no arbitrary masses.
 if(s.lod==="near"){
  const i=q.reduce((max,p)=>p[1]>max[1]?p:max,q[0]!);
  s.rod(k+".ridge","ridgeCapping",ink,put(blend(a,b,i[0]),i[1],o),put(blend(e,c,i[0]),i[1],o),.029,.029,5);
 }
}

/** This missing archive height is estimated only in the detailed preview. */
export function drawShosseynayaGambrel(s:Survey,id:string,o:XZ){
 if(id!==gambrel.id)return false;
 const k="kondratovo.shosseynaya.gambrel",p=creaseA,h=gambrel.cap;
 for(let i=0;i<p.length;i++){
  const a=p[i]!,b=p[(i+1)%p.length]!;
  const f=wall(s,k+".wall"+i,o,[0,h,...a,...b]);
  f.rect("warmPaintedWall","mustardPanel",0,f.len,.40,h);
  f.rect("darkPlinth","darkBrick",0,f.len,0,.40);
  if(i===2)f.window(f.len*.65,.82,1.30,1.11);
  if(i===3){f.window(f.len*.70,.9,1.16,1.12);f.window(f.len*.85,.9,1.16,.85);}
 }
 roof(s,k,p,[[0,h],[.16,4.76],[.5,gambrel.ridge],[.84,4.76],[1,h]],o,"agedBrownRibbedMetal","creamSlat");
 return true;
}

/** Replace the existing single residential plate with a pitch, preserving its archive contour. */
export function paintShosseynayaCreamGable(s:Survey,id:string,o:XZ){
 if(id!==cream.id)return false;
 roof(s,"kondratovo.shosseynaya.cream",creaseB,[[0,cream.cap],[.5,cream.ridge],[1,cream.cap]],o,"weatheredAnthraciteRoof","creamSlat");
 return true;
}

/** Local front and side views, indexed against exact source walls. Distinct finish and envelope
 * rules live with each owner; unseen walls keep the base and receive no inferred entrances. */
export function paintShosseynayaFoldedFace(s:Survey,id:string,i:number,a:Wall,o:XZ){
 if(id===cream.id&&(i===0||i===2||i===3)){
  const f=wall(s,"kondratovo.shosseynaya.cream.wall"+i,o,a);
  f.rect("paintedClapboard","creamSlat",0,f.len,.32,f.top);
  f.rect("stoneFoundation","seamConcrete",0,f.len,0,.32);
  if(i!==3||s.lod!=="far")f.window(f.len*(i===3?.67:.51),.94,1.22,1.08);
  if(s.lod==="near")for(let y=.46;y<f.top-.04;y+=.169)f.rect("sidingShadowJoint","panelConcrete",.025,f.len-.025,y,y+.009,.010);
  return true;
 }
 if(id===timber.id&&((a[0]===0&&[4,5].includes(i))||(a[0]===3&&[10,11,12].includes(i)))){
  const f=wall(s,"kondratovo.shosseynaya.timber.wall"+i,o,a),low=a[0]===0;
  f.rect(low?"roundedTimberFinish":"lightUpperCladding",low?"shopWalnut":"creamSlat",0,f.len,f.bottom,f.top);
  if(low&&i===5){f.window(f.len*.24,.78,1.19,1.18);f.window(f.len*.62,.78,1.17,1.22);}
  if(!low&&i===11)f.window(f.len*.51,3.98,1.10,1.22);
  if(s.lod==="near"&&low)
   for(let y=.20;y<f.top-.1;y+=.225)f.rect("roundCourseHighlight","warmBand",.035,f.len-.035,y,y+.047,.013);
  if(!low&&i===11)f.rect("lowerSheetFlashing","fadedZincRoof",.046,f.len-.041,f.bottom+.04,f.bottom+.24,.044);
  return true;
 }
 if(id===render.id&&[7,10,11].includes(i)&&a[0]===0){
  const f=wall(s,"kondratovo.shosseynaya.old-render.wall"+i,o,a);
  f.rect("plasteredFrontage","panelConcrete",0,f.len,.18,2.81);
  f.rect("surfaceBase","seamConcrete",0,f.len,0,.18);
  f.rect("eaveFascia","shopWalnut",0,f.len,2.81,f.top,.02);
  if(i===7)f.window(f.len*.61,.77,1.51,.74);
  if(i===11)f.window(f.len*.28,.87,1.31,.68);
  return true;
 }
 return false;
}

/** A single conifer sighted in both views; the estimate moves 1.2 m into the observed
 * grass pocket to clear the original road (1.25 m) and the original home (2.07 m). */
export const shosseynayaSpruceEvidence={at:[718,1311.3],cell:"x7-z13",refs:[1758789416,1758789410],roadClearance:1.248,buildingClearance:2.065,maxRadius:1.13} as const;
export function drawShosseynayaSpruce(d:Survey,cell?:string){
 const a=shosseynayaSpruceEvidence;
 if(cell!==undefined&&cell!==a.cell)return false;
 const [x,z]=a.at,k="kondratovo.shosseynaya.cream.spruce";
 function v(y:number,r:number,i:number,n:number):XYZ {
  const phi=i/n*Math.PI*2;
  return [x+Math.cos(phi)*r,y,z+Math.sin(phi)*r];
 }
 const count=d.lod==="near"?11:d.lod==="mid"?7:5;
 for(let j=0;j<count;j++){
  const r=.83+.11*Math.cos(j*2.9),R=.83+.11*Math.cos((j+1)*2.9);
  d.tri(k+".grass","observedFrontageTurf","roadsideTurf",[x,.019,z],v(.019,r,j,count),v(.019,R,j+1,count),up);
 }
 d.rod(k+".wood","spruceTrunk","bark",[x,.018,z],[x,4.93,z],.085,.025,d.lod==="near"?6:4);
 // Stagger radial foliage tiers instead of opaque cone rings. Broadleaf stock gives
 // matte near breakup, and the five-point Far silhouette still reads as evergreen.
 const tiers=[[.78,1.03,1.75],[1.39,1.13,2.4],[2.13,.97,3.21],[2.93,.75,3.91],[3.58,.57,4.56],[4.30,.35,5.08],[4.78,.22,5.39]] as const;
 for(const [i,[low,width,high]] of tiers.entries()){
  if(d.lod==="far"&&i%2===1)continue;
  for(let j=0;j<count;j++){
   const off=i*.46,R=width*(.79+.18*Math.abs(Math.sin(j*3.47+i*2.41)));
   const edge=v(low+.13*Math.cos(j*4.25+i),R,j+off,count),edge1=v(low+.103,R*.81,j+off+.48,count);
   const inner=v(low+.31,R*.44,j+off+.18,count),tip:XYZ=[x+.035*i/7,high,z-.057*i/7];
   const ink=j%3===0?"canopyOlive":"canopyCool";
   d.tri(k+".foliage","evergreenNeedleMass",ink,tip,edge,edge1);
   d.tri(k+".foliage","evergreenNeedleMass",ink,edge1,edge,inner);
  }
 }
 return true;
}
