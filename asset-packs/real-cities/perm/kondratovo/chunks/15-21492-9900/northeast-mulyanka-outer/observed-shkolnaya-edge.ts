import {drawShkolnayaPaintedEntryFace} from "./observed-shkolnaya-painted-entries";
import {drawShkolnayaSilverGable} from "./observed-shkolnaya-silver-gable";
import {drawShkolnayaSilverCourt} from "./observed-shkolnaya-silver-court";
import {drawShkolnayaOchreCourtFace} from "./observed-shkolnaya-ochre-court";
import type {Survey,Ink,XYZ,XZ} from "../../../../../construction/observed-model";

/** Three archived public approach lines and the exact georeferenced entrance
 * points. c is the closest junction on the corresponding existing footway.
 * Parts, fields of view and palette treatments are explicit, not seeded guesses.
 */
type Entry={id:string;group:string;part:string;at:XZ;c:XZ;walk:string};
export const shkolnayaEdgeEntrances=[
 {id:"1776262",group:"3786336930",part:"3622014244",at:[1119.0501,1276.5423],c:[1125.2797,1281.3708],walk:"10008861"},
 {id:"1776263",group:"3786336930",part:"4071064845",at:[1137.1832,1253.0664],c:[1143.4520,1257.9252],walk:"10008861"},
 {id:"1776264",group:"3786336930",part:"4071065035",at:[1155.5943,1228.9161],c:[1165.0617,1230.0000],walk:"10008861"},
 {id:"1776284",group:"3892297840",part:"3892297840",at:[1110.8268,1179.9969],c:[1113.1661,1177.1575],walk:"1773914"},
 {id:"1776285",group:"3892297840",part:"3892297840",at:[1135.6121,1198.4480],c:[1136.9856,1196.7809],walk:"1773914"},
 {id:"1776283",group:"3892297840",part:"3892297840",at:[1084.4947,1160.3159],c:[1087.8215,1156.2777],walk:"1773914"},
 {id:"617883",group:"4622394714",part:"4622394714",at:[1178.7727,1180.0164],c:[1172.6848,1187.7192],walk:"5912672"},
 {id:"617881",group:"4622394714",part:"4622394714",at:[1139.1166,1149.5422],c:[1133.4510,1156.7105],walk:"5912672"},
 {id:"617882",group:"4622394714",part:"4622394714",at:[1160.0551,1165.7316],c:[1154.2146,1173.1212],walk:"5912672"},
] as const satisfies readonly Entry[];
export const shkolnayaEdgeEvidence={
 archivedTiles:["15/21492/9900","15/21492/9901"],
 // The September 2025 exterior frames and September 2026 vestibule frames
 // are appearance evidence only; the geometry and coordinates come from MapToGame.
 daylightContexts:[
  "1408524943_648867799_23_1758788866","1408526882_648870237_23_1758788871",
  "1408522563_648879267_23_1758789971","1408524979_648877346_23_1758789966",
  "1408523356_648883153_23_1788414679","1408527605_648880588_23_1788415018",
  "1408521679_648877803_23_1788414409",
 ],
};
const prefix="kondratovo.shkolnaya-east.seam.";
type Frame={a:XZ;b:XZ;n:XZ;h:number};
type Theme="tall"|"ochre"|"turquoise"|"accent-end";
const stepTo=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const up:XYZ=[0,1,0];
const to3=(a:XZ,y:number):XYZ=>[a[0],y,a[1]];
const cellAt=([e,n]:XZ)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);
function pickTheme(group:string,w:Frame):Theme|undefined{
 if(w.h<20)return;
 const a=(Math.atan2(w.n[0],w.n[1])*180/Math.PI+360)%360;
 if(group==="3786336930"&&a>45&&a<57)return "tall";
 if(group==="3786336930"&&a>312&&a<332&&w.h===36)return "accent-end";
 if(group==="3892297840"&&a>135&&a<151)return "ochre";
 if(group==="4622394714"&&a>313&&a<330)return "turquoise";
 if(group==="4622394714"&&a>224&&a<241)return "accent-end";
 return;
}

/** Leaves signed envelopes exactly where they stand. The dark open-balcony
 * backing is presentation, not a hollow passage, and the pigment pattern
 * is procedural approximation of relevant visible bands, never photo pixels.
 */
export function drawShkolnayaEdgeFace(d:Survey,group:string,part:string,face:string,w:Frame):boolean{
 if(drawShkolnayaOchreCourtFace(d,group,part,face,w))return true;
 if(drawShkolnayaSilverCourt(d,group,part,face,w))return true;
 if(drawShkolnayaSilverGable(d,group,part,face,w))return true;
 const theme=pickTheme(group,w);if(!theme)return false;
 const L=Math.hypot(w.b[0]-w.a[0],w.b[1]-w.a[1]),tx=(w.b[0]-w.a[0])/L,tz=(w.b[1]-w.a[1])/L;
 if(L<4)return false;
 const n:XYZ=[w.n[0],0,w.n[1]],t:XZ=[tx,tz];
 const X=(u:number,y:number,v=0):XYZ=>[w.a[0]+tx*u+w.n[0]*v,y,w.a[1]+tz*u+w.n[1]*v];
 const far=d.lod==="far", fine=d.lod==="near"&&d.baseFacadeLod==="near";
 const rect=(id:string,kind:string,ink:Ink,a:number,b:number,h0:number,h1:number,v=0)=>{
  if(b-a>.004&&h1-h0>.004)d.quad(face+".observed."+id,kind,ink,X(a,h0,v),X(b,h0,v),X(b,h1,v),X(a,h1,v),n);
 };
 const slots=shkolnayaEdgeEntrances.filter(x=>x.part===part&&x.group===group).flatMap(x=>{
  const u=(x.at[0]-w.a[0])*tx+(x.at[1]-w.a[1])*tz,q=(x.at[0]-w.a[0])*w.n[0]+(x.at[1]-w.a[1])*w.n[1];
  return Math.abs(q)<.32 && u>1.3 && u<L-1.3?[{...x,u}]:[];
 });
 if(drawShkolnayaPaintedEntryFace(d,group,part,face,w,slots))return true;
 const bay=Math.max(2,Math.round(L/(fine?4.7:5.25)));
 const rows=far?Math.min(3,Math.round(w.h/8)):Math.round((w.h-1.20)/2.97);
 const bandHeight=(w.h-3.15)/rows;
 rect("wall","sourceWall","chalk",0,L,0,w.h);
 rect("lower-base","panelPlinth","seamConcrete",0,L,0,.65,.002);
 rect("coping","roofLip","fadedZincRoof",0,L,w.h-.23,w.h,.002);
 for(let i=0;i<bay;i++){
  const u=i*L/bay,v=(i+1)*L/bay,mid=(u+v)/2,W=v-u;
  const entryDistance=Math.min(Infinity,...slots.map(a=>Math.abs(a.u-mid)));
  const pigment=theme==="accent-end"||theme==="turquoise"&&entryDistance<W*.78;
  // Brown spandrels surround the open landings on the tall slab, and the
  // narrower ochre panels distinguish the 27-m wing from its opposite side.
  const gable=!pigment&&(theme==="tall"&&(entryDistance<W*.63||i===0)||theme==="ochre"&&i%4===0);
  const darkLoggia=theme==="tall"&&entryDistance<W*.50;
  if(pigment||gable){
   rect("paint."+i,"observedFacadePigment",pigment?(theme==="accent-end"?"chalk":"mint"):"warmBand",u,v,.675,w.h-.25,.003);
   if(pigment&&!far){
    const step=fine?2.45:3.64,r=Math.min(W*.225,step*.42),two=theme==="accent-end"||W>=4.2;
    for(let j=0;j<Math.floor((w.h-1.8)/step);j++)for(let q=0;q<(two?2:1);q++){
     if((j+q*3)%9===5)continue;
     const x=two?u+(q+.5)*W/2+(j%2?.13:-.13):mid,y=1.28+step*(j+.45),hex=(k:number)=>X(x+Math.cos(k*Math.PI/3)*r,y+Math.sin(k*Math.PI/3)*r*1.14,.005);
     const ink:Ink=(j+q)%8===0?"storeOrange":(j+q)%3===1?"mustardPanel":"yablokovaMuralGold";
     for(let k=1;k<5;k++)d.tri(face+".observed.mosaic."+i+"."+j+"."+q,"paintedMural",ink,hex(0),hex(k),hex(k+1),n);
    }
   }
  }
  if(theme==="accent-end")continue;
  const isLoggia=darkLoggia||!pigment&&(i%4===1||i%4===2||theme==="tall"&&i%5===3);
  const half=W*(isLoggia?.39: .27);
  const depth=darkLoggia&&fine?.078:.010;
  if(isLoggia&&!darkLoggia)rect("loggia-panel."+i,"loggiaSpandrel","baseGray",u+.25,v-.25,2.83,w.h-.38,.004);
  for(let j=0;j<rows;j++){
   const h=2.92+j*bandHeight,y=h+bandHeight*.48,tag=i+"."+j;
   rect("window."+tag,darkLoggia?"openLandingShadow":"observedGlazing",darkLoggia?"shopCharcoal":j%5===3?"glass2":"glass3",mid-half,mid+half,y,y+bandHeight*(darkLoggia?.40:.35),depth);
   if(far)continue;
   if(darkLoggia){
    rect("landing-lip."+tag,"openLandingParapet","sill",mid-half,mid+half,y-.022,y+.23,depth+.008);
    if(fine)d.box(face+".observed.landing."+tag,"landingLip","sill",X(mid,y-.024,.20),t,w.n,half*2,.085,.29);
   }else if(fine){
    rect("sill."+tag,"windowTrim","frame",mid-half,mid+half,y,y+.051,depth+.005);
    for(let k=1;k<(isLoggia?5:2);k++){
     const x=mid-half+2*half*k/(isLoggia?5:2);
     rect("mullion."+tag+"."+k,"windowMullion","frame",x-.022,x+.022,y,y+bandHeight*.35,depth+.005);
    }
   }
  }
 }
 for(const s of slots){
  const ramp=theme==="ochre"||theme==="tall",H=ramp?.35:.10,depth=theme==="turquoise"?1.46:1.25,W=theme==="turquoise"?1.51:1.12;
  const key=prefix+"entry."+s.id;
  const fascia:Ink=theme==="turquoise"?"weatheredTealRoof":theme==="ochre"?"fadedZincRoof":"baseGray";
  rect("entry-glass."+s.id,"observedPortal","smokeGlass",s.u-W,s.u+W,H,H+2.01,.018);
  if(far)continue;
  d.box(key+".canopy","entryCanopy",fascia,X(s.u,2.32+H,depth*.5),t,w.n,W*2+.38,.25,depth);
  d.box(key+".platform","entryPlatform","panelConcrete",X(s.u,H*.5,depth*.53),t,w.n,W*2+.24,H,depth+.14);
  for(const sign of [-1,1]){
   const U=s.u+(W+.11)*sign;
   d.box(key+".post."+sign,"canopyPost","zinc",X(U,H+1.06,depth-.08),t,w.n,.108,2.12,.105);
   d.box(key+".jamb."+sign,"doorFrame","frame",X(s.u+(W-.034)*sign,H+1.01,.027),t,w.n,.064,2.02,.051);
   if(theme==="turquoise")d.box(key+".side."+sign,"vestibuleReturn",fascia,X(U,H+1.06,depth*.52),t,w.n,.12,2.12,depth*.87);
  }
  d.box(key+".door-centre","doorFrame","frame",X(s.u,H+1.01,.027),t,w.n,.060,2.02,.051);
  if(ramp){
   // Observed exterior access ramps run beside the facade rather than
   // descending across the established sidewalk. Maintain a thin edge.
   const dir=s.u+W+4.4<L?1:-1,begin=s.u+dir*(W+.045),end=begin+dir*4.12,r0=.39,r1=1.38;
   d.quad(key+".ramp","entryRamp","seamConcrete",X(begin,H,r0),X(end,.046,r0),X(end,.046,r1),X(begin,H,r1),up);
   d.quad(key+".outer-ramp-edge","entryRampEdge","panelConcrete",X(begin,.023,r1),X(end,.023,r1),X(end,.046,r1),X(begin,H,r1),n);
   for(const v of [r0,r1]){
    d.rod(key+".rail."+v,"rampHandrail","zinc",X(begin,H+.78,v),X(end,.826,v),.023,.023,6);
    if(fine)d.rod(key+".rail-low."+v,"rampHandrail","zinc",X(begin,H+.43,v),X(end,.476,v),.018,.018,5);
    for(const a of [0,.5,1]){
     const U=begin+(end-begin)*a,y=H*(1-a)+.046*a;
     d.rod(key+".rail-stand."+v+"."+a,"rampRailPost","zinc",X(U,y,v),X(U,y+.78,v),.023,.023,5);
    }
   }
  }
 }
 return true;
}

type Link={id:string;a:XZ;b:XZ;half:number};
const links:readonly Link[]=shkolnayaEdgeEntrances.map(e=>({id:e.id,a:stepTo(e.at,e.c,.11),b:e.c,half:.78}));
const ribbon=(l:Link):readonly [XZ,XZ,XZ,XZ]=>{
 const e=l.b[0]-l.a[0],n=l.b[1]-l.a[1],f=l.half/Math.hypot(e,n),x=-n*f,z=e*f;
 return [[l.a[0]+x,l.a[1]+z],[l.b[0]+x,l.b[1]+z],[l.b[0]-x,l.b[1]-z],[l.a[0]-x,l.a[1]-z]];
};
type Bounds=readonly[number,number,number,number];
const walkBounds:Record<string,Bounds>={};
for(const l of links)for(const [e,n] of ribbon(l)){
 const id=cellAt(stepTo(l.a,l.b,.5)),p=walkBounds[id];
 walkBounds[id]=p?[Math.min(p[0],e),Math.min(p[1],n),Math.max(p[2],e),Math.max(p[3],n)]:[e,n,e,n];
}
export const shkolnayaEdgeWalkBounds:Readonly<Record<string,Bounds>>=Object.freeze(walkBounds);
export function drawShkolnayaEdgeApproaches(d:Survey,cell?:string):number{
 let count=0;
 for(const l of links){
  if(cell!==undefined&&cellAt(stepTo(l.a,l.b,.5))!==cell)continue;
  const [a,b,c,q]=ribbon(l);
  d.quad(prefix+"entrance-path."+l.id,"observedFootwayApproach","footwayLinkPaving",to3(a,.044),to3(b,.044),to3(c,.044),to3(q,.044),up);
  count++;
 }
 return count;
}
