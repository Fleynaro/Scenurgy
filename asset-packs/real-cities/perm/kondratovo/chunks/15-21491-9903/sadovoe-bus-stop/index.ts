import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {busStopFlag} from "../../../../../signs/public-transit-sign";
import type {AreaTile} from "../../../area/types";
import geometry from "./platform.generated.json";
import survey from "./survey.json";

export const sadovoeBusEvidence=survey;
export const sadovoeBusStopCell="x4-z-3";
export const sadovoeBusPart="sadovoe.busStop.1543158382.";
const pavementY=.052,bayY=.025;
const a=survey.assembly.axis*Math.PI/180;
const right:XZ=[Math.sin(a),Math.cos(a)],front:XZ=[right[1],-right[0]];
const local=(u:number,y:number,n:number):XYZ=>[
 survey.center[0]!+u*right[0]+n*front[0],y,survey.center[1]!+u*right[1]+n*front[1],
];
const plank=(d:Survey,id:string,kind:string,ink:Ink,u:number,y:number,n:number,w:number,h:number,depth:number)=>
 d.box(sadovoeBusPart+id,kind,ink,local(u,y,n),right,front,w,h,depth);

function paved(d:Survey,k:string,kind:string,ink:Ink,triangles:readonly (readonly number[][])[],h:number){
 const p=(v:readonly number[]):XYZ=>[v[0]!/1000,h,v[1]!/1000];
 for(const [a,b,c] of triangles)if(a&&b&&c)d.tri(sadovoeBusPart+k,kind,ink,p(a),p(b),p(c),[0,1,0]);
}
function curb(d:Survey){
 for(let j=1;j<survey.curbFront.length;j++){
  const q=survey.curbFront[j-1]!,p=survey.curbFront[j]!,dx=p[0]!-q[0]!,dz=p[1]!-q[1]!,l=Math.hypot(dx,dz);
  const along:XZ=[dx/l,dz/l],inward:XZ=[dz/l,-dx/l];
  // Only the photographed lip between stop pavement and arrival lane. Its
  // west walking connections remain flush; no barrier around the platform.
  const base=j===1||j===survey.curbFront.length-1?.053:.084;
  d.box(sadovoeBusPart+"curb."+j,"boardingCurb","stone",[(p[0]!+q[0]!)/2,bayY+base*.5,(p[1]!+q[1]!)/2],
   along,inward,l+.012,base,.14);
  if(d.lod==="near")for(let i=1,n=Math.round(l/.79);i<n;i++){
   const P:XYZ=[q[0]!+i/n*dx,bayY+base+.001,q[1]!+i/n*dz];
   const v=(t:number,s:number):XYZ=>[P[0]+t*along[0]+s*inward[0],P[1],P[2]+t*along[1]+s*inward[1]];
   d.quad(sadovoeBusPart+"curbJoints."+j,"boardingCurbJoint","seamConcrete",v(-.006,-.065),v(.006,-.065),v(.006,.065),v(-.006,.065),[0,1,0]);
  }
 }
}
// Hand-authored line lettering; no OCR guesses, facade texture, or font file.
const glyphs:Readonly<Record<string,readonly (readonly XZ[])[]>>={
 "С":[[[.85,.91],[.62,1],[.27,.96],[.07,.72],[.07,.26],[.27,.04],[.65,0],[.87,.10]]],
 "А":[[[.03,0],[.46,1],[.90,0]],[[.21,.36],[.73,.36]]],
 "Д":[[[.04,.03],[.22,.18],[.34,.94],[.73,.94],[.75,.03]],[[.04,-.16],[.04,.03],[.91,.03],[.91,-.16]]],
 "О":[[[.49,1],[.21,.92],[.07,.70],[.07,.28],[.22,.06],[.50,0],[.75,.06],[.90,.31],[.90,.69],[.74,.93],[.49,1]]],
 "В":[[[.12,0],[.12,1],[.68,1],[.87,.86],[.87,.68],[.70,.55],[.12,.55]],[[.70,.55],[.90,.41],[.90,.17],[.72,0],[.12,0]]],
 "Е":[[[.86,1],[.12,1],[.12,0],[.88,0]],[[.12,.52],[.71,.52]]],
 "К":[[[.1,0],[.1,1]],[[.87,1],[.10,.50],[.91,0]]],
 "Л":[[[.02,.05],[.24,.08],[.37,.99],[.82,.99],[.82,0]]],
 "Ь":[[[.11,1],[.11,0],[.66,0],[.89,.15],[.89,.36],[.69,.50],[.11,.50]]],
 "Ц":[[[.1,1],[.1,.02],[.80,.02],[.80,1]],[[.80,.02],[.95,.02],[.95,-.18]]],
};
function label(d:Survey,id:string,center:number,size:number,v:number){
 const text="САДОВОЕ КОЛЬЦО",step=size*.72;
 // The facade coordinate grows toward a viewer's right.
 for(const [j,c] of [...text].entries()){
  const x=center+(j-(text.length-1)*.5)*step,h=2.353-size*.47;
  for(const trace of glyphs[c]??[])for(let t=1;t<trace.length;t++){
   const p=trace[t-1]!,q=trace[t]!,W=size*.60,dx=(q[0]-p[0])*W,dy=(q[1]-p[1])*size,l=Math.hypot(dx,dy),w=.0088;
   const ox=-w*dy/l,oy=w*dx/l;
   const pt=(b:XZ,k:number)=>local(x+(b[0]-.5)*W+k*ox,h+b[1]*size+k*oy,v);
   d.quad(sadovoeBusPart+"lettering."+id+"."+j,"busStopFasciaLettering","black",pt(p,-1),pt(q,-1),pt(q,1),pt(p,1),[front[0],0,front[1]]);
  }
 }
}
function shelter(d:Survey){
 const s=survey.assembly,L=s.length,D=s.depth,face=D*.5,
  F=pavementY,frontH=s.frontHeight,rearH=s.rearHeight;
 const box=(id:string,k:string,ink:Ink,u:number,y:number,n:number,w:number,h:number,dep:number)=>
  plank(d,id,k,ink,u,y,n,w,h,dep);
 const top=(k:number):number=>k>0?frontH:rearH;
 const roofPoint=(u:number,k:number,y:number)=>local(u*(L+.03)/2,top(k)+y,k*face);
 d.quad(sadovoeBusPart+"roof.cover","busStopCanopy","fadedZincRoof",roofPoint(-1,-1,0),roofPoint(1,-1,0),roofPoint(1,1,0),roofPoint(-1,1,0),[0,1,0]);
 d.quad(sadovoeBusPart+"roof.soffit","busStopSoffit","shopCharcoal",roofPoint(-1,-1,-.093),roofPoint(1,-1,-.093),roofPoint(1,1,-.093),roofPoint(-1,1,-.093),[0,-1,0]);
 for(const k of [-1,1])d.quad(sadovoeBusPart+"roof.end."+String(k+1),"busStopCanopy","fadedZincRoof",
  roofPoint(k,-1,0),roofPoint(k,1,0),roofPoint(k,1,-.092),roofPoint(k,-1,-.092),[k*right[0],0,k*right[1]]);
 box("roof.frontFascia","busStopFascia","baseGray",0,frontH-.161,face-.028,L,.322,.085);
 box("roof.backFascia","busStopFascia","fadedZincRoof",0,rearH-.129,-face+.025,L,.257,.085);
 const back=-face+.111,outer=[-L/2+.096,L/2-.096],split=-.597;
 // The rear is opaque folded grey sheet metal, not a glass box.
 box("rear.sheets","busStopRearPanel","fadedZincRoof",0,1.181,back,L-.20,2.10,.046);
 box("rear.bottomRail","busStopFrame","red",0,.112,back,L-.20,.088,.088);
 for(const [j,u] of [...outer,split].entries()){
  box("rear.upright."+j,"busStopFrame","terra",u,1.215,back+.038,.070,2.32,.066);
 }
 for(const [i,u] of outer.entries()){
  const n=face-.127;
  box("front.endPost."+i,"busStopFrame","terra",u,1.149,n,.089,2.196,.085);
  box("end.screen."+i,"busStopEndPanel","fadedZincRoof",u,1.15,-.08,.043,2.03,1.18);
 }
 // The characteristic broad vertical member, with grey front and red flanks,
 // breaks the otherwise fully open edge into an asymmetric pair of bays.
 box("front.midPost","busStopBroadPost","red",split,1.143,face-.078,.59,2.182,.268);
 box("front.midPostFace","busStopBroadPost","baseGray",split,1.145,face+.063,.445,2.179,.026);
 if(d.lod!=="far")for(const side of [-1,1]){
  const q=face+.023;
  const verts=[local(split+side*.49,2.217,q),local(split+side*.80,2.222,q),local(split+side*1.055,2.519,q),local(split+side*.68,2.519,q)] as const;
  d.quad(sadovoeBusPart+"roof.redCheek."+String(side+1),"busStopFasciaAccent","red",...verts,[front[0],0,front[1]]);
 }
 if(d.lod!=="far"){
  const q=face+.022,x=split;
  const p=(u:number,h:number)=>local(x+u,h,q);
  for(const [id,u,v,s,t] of [["left",-.142,2.283,-.022,2.473],["right",.017,2.475,.142,2.283],["bar",-.073,2.357,.074,2.357]] as const){
   const length=Math.hypot(s-u,t-v),du=-.015*(t-v)/length,dy=.015*(s-u)/length;
   d.quad(sadovoeBusPart+"roof.centralA."+id,"busStopFasciaAccent","red",p(u-du,v-dy),p(s-du,t-dy),p(s+du,t+dy),p(u+du,v+dy),[front[0],0,front[1]]);
  }
  label(d,"left",-2.63,.153,face+.023);
  label(d,"right",2.044,.181,face+.023);
  // Thin internal framing; panels behind it do not duplicate roof or street.
  for(const y of [.65,1.324,2.15])box("rear.insideRail."+Math.round(y*100),"busStopFrame","terra",0,y,back+.034,L-.20,.041,.052);
  const cols=[-3.28,-2.14,-1.035,.84,2.09,3.32];
  for(const [i,x] of cols.entries())box("rear.mullion."+i,"busStopFrame","terra",x,1.155,back+.034,.048,2.10,.048);
 }
 for(const [i,[l,r]] of [[-4.23,-.97],[-.225,4.22]].entries()){
  const w=r!-l!-.25,u=(l!+r!)*.5;
  const member=(id:string,ink:Ink,ux:number,y:number,n:number,width:number,h:number,depth:number)=>box("bench."+i+"."+id,"busStopBench",ink,ux,y,n,width,h,depth);
  member("seat","shopCharcoal",u,.496,-.38,w,.062,.301);
  if(d.lod!=="far"){
   for(const [j,t] of [-.47,-.385,-.300].entries())member("seatingSlat."+j,j===1?"shopWalnut":"black",u,.532,t,w,.027,.074);
   for(const [j,sign] of [-1,1].entries())member("leg."+j,"terra",u+sign*w*.35,.277,-.426,.048,.419,.232);
  }else member("support","terra",u,.279,-.43,w*.74,.420,.048);
 }
}
function information(d:Survey){
 const [e,n]=survey.information as [number,number],p=(u:number,y:number,v:number):XYZ=>[e+u*right[0]+v*front[0],y,n+u*right[1]+v*front[1]];
 const box=(id:string,ink:Ink,u:number,y:number,v:number,w:number,h:number,dep:number)=>
  d.box(sadovoeBusPart+"information."+id,"busStopInformation",ink,p(u,y,v),right,front,w,h,dep);
 for(const [j,k] of [-1,1].entries()){
  box("frameFoot."+j,"stone",k*.43,pavementY+.032,0,.115,.064,.118);
  box("post."+j,"blue",k*.43,.869,0,.050,1.594,.051);
 }
 box("board","blue",0,1.407,0,.961,.594,.061);
 box("cap","blue",0,1.735,0,1.028,.063,.226);
 if(d.lod!=="far"){
  // Simple notices as observed; do not reproduce a legible schedule or route data.
  for(const [i,u,y,w,h] of [[0,-.22,1.53,.28,.18],[1,.21,1.536,.18,.12],[2,.16,1.345,.27,.162],[3,-.22,1.343,.27,.115]])
   box("notice."+i,i===2?"roadPaintFadedYellow":"chalk",u!,y!,.036,w!,h!,.006);
 }
}
export function drawSadovoeBusStop(d:Survey,tiles:readonly AreaTile[],owner?:string){
 const empty={busShelters:0,busBenches:0,busStopFlags:0,busStopPlatformM2:0,busStopBayM2:0};
 if(owner&&owner!==sadovoeBusStopCell)return empty;
 const tile=tiles.find(t=>t.available&&t.key===survey.tile);
 if(!tile?.streets.some(s=>s.id===survey.walk&&s.kind==="walk")||
    !tile.streets.some(s=>s.id===survey.road&&s.kind==="road"))return empty;
 paved(d,"platform","walk","footwayLinkPaving",geometry.platform.triangles,pavementY);
 paved(d,"bay","road","roadWingTarmac",geometry.bay.triangles,bayY);
 curb(d);shelter(d);information(d);
 const [e,n]=survey.flag as [number,number];
 busStopFlag(d,sadovoeBusPart+"flag",[e,n],60,pavementY);
 return {busShelters:1,busBenches:2,busStopFlags:1,busStopPlatformM2:geometry.platform.areaM2,busStopBayM2:geometry.bay.areaM2};
}
