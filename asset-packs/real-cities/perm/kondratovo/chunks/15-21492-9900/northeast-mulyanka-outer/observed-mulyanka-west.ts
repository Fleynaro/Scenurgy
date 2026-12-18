import {drawMulyankaNorthSlab} from "./observed-mulyanka-north-slab";
import {drawMulyankaOliveFront} from "./observed-mulyanka-olive-front";
import {drawShkolnayaCourtPlay,shkolnayaCourtPlay,shkolnayaCourtPlayBounds} from "./observed-shkolnaya-court-play";
import type {Survey,Ink,XYZ,XZ} from "../../../../../construction/observed-model";

/** MapToGame at exact measured walls; links meet the archived metres-frame
 * public centreline. The porch details and colours are directional readings. */
type Entry={id:string;g:string;part:string;p:XZ;q:XZ;walk:string};
export const mulyankaWestEntrances=[
 {id:"1776259",g:"3786332310",part:"4071063415",p:[1017.4825,1230.7825],q:[1010.1468,1225.0926],walk:"2001402"},
 {id:"1776260",g:"3786332310",part:"3445054515",p:[1031.4490,1212.6990],q:[1024.1508,1207.0381],walk:"2001402"},
 {id:"1776261",g:"3786332310",part:"3445054515",p:[1050.2169,1187.9135],q:[1043.2040,1182.4739],walk:"2001402"},
 {id:"2216535",g:"3786334100",part:"3622014844",p:[1080.9697,1287.9947],q:[1086.4105,1281.1421],walk:"14662015"},
 {id:"2216536",g:"3786334100",part:"3622014844",p:[1065.1075,1275.5757],q:[1070.6336,1268.6156],walk:"14662015"},
 {id:"2216537",g:"3786334100",part:"3622014844",p:[1049.2452,1262.8790],q:[1054.7215,1255.9817],walk:"14662015"},
 {id:"3001095",g:"3786334100",part:"3622014844",p:[1097.1472,1307.3550],q:[1102.0657,1311.2065],walk:"10008861"},
 {id:"3001097",g:"3786334100",part:"3622014844",p:[1057.1713,1288.3056],q:[1055.4031,1290.4530],walk:"10072537"},
 {id:"3001098",g:"3786334100",part:"3622014844",p:[1039.4056,1274.2996],q:[1037.9432,1276.0755],walk:"10072537"},
] as const satisfies readonly Entry[];
export const mulyankaWestEvidence={
 tiles:["15/21492/9900","15/21492/9901","15/21491/9900","15/21491/9901"],
 // Earlier coverage ended at e1031.5701. The source walk continues across
 // that cut to its source intersection, not a fictional road or shortcut.
 cut:[1031.5701121175,1197.4727842807] as XZ,
 walkJunction:[996.8541980056,1242.2402372140] as XZ,
 stations:["1408512255_648872695_23_1788414062","1408515527_648877006_23_1788414246",
  "1408519188_648867629_23_1788412896","1408512494_648868136_23_1758789912",
  "1408516495_648871870_23_1788413483"],
};
const pre="kondratovo.mulyanka-west.survey.";
const up:XYZ=[0,1,0];
const to=(p:XZ,h:number):XYZ=>[p[0],h,p[1]];
const midpoint=(a:XZ,b:XZ):XZ=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
const cellAt=([e,n]:XZ)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);
const plays=[
 {p:[1065.7,1236.2] as XZ,kind:"table"},
 {p:[1067.4,1239.52] as XZ,kind:"table"},
 {p:[1078.9,1279.43] as XZ,kind:"playHouse"},
] as const;
type WallFrame={a:XZ;b:XZ;n:XZ;h:number};
export function drawMulyankaWestWall(d:Survey,group:string,part:string,face:string,w:WallFrame):boolean{
 if((group!=="3786334100"&&group!=="3786332310")||w.h<24)return false;
 const a=(Math.atan2(w.n[0],w.n[1])*180/Math.PI+360)%360,green=group==="3786334100";
 const reviewed=green?(a>45&&a<56||a>136&&a<147||a>315&&a<328):(a>227&&a<240||a>47&&a<57);
 const L=Math.hypot(w.b[0]-w.a[0],w.b[1]-w.a[1]);
 if(!reviewed||L<9)return false;
 const e=(w.b[0]-w.a[0])/L,n=(w.b[1]-w.a[1])/L,t:XZ=[e,n],normal:XYZ=[w.n[0],0,w.n[1]];
 const requestedFar=d.lod==="far",detail=d.lod==="near"&&d.baseFacadeLod==="near";
 const P=(u:number,y:number,v=0):XYZ=>[w.a[0]+e*u+w.n[0]*v,y,w.a[1]+n*u+w.n[1]*v];
 const layer=(part:string,kind:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,z=0)=>{
  if(x1-x0>.002&&y1-y0>.002)d.quad(face+".west."+part,kind,ink,P(x0,y0,z),P(x1,y0,z),P(x1,y1,z),P(x0,y1,z),normal);
 };
 const entries=mulyankaWestEntrances.filter(q=>q.g===group&&q.part===part).flatMap(q=>{
  const u=(q.p[0]-w.a[0])*e+(q.p[1]-w.a[1])*n,off=(q.p[0]-w.a[0])*w.n[0]+(q.p[1]-w.a[1])*w.n[1];
  return Math.abs(off)<.27&&u>1.3&&u<L-1.3?[{...q,u}]:[];
 });
 const documented=drawMulyankaOliveFront(d,group,part,face,w,entries.map(a=>a.u))
  ||drawMulyankaNorthSlab(d,group,part,face,w);
 if(!documented){
 const strips=Math.max(2,Math.round(L/(detail?4.6:5.7))),floors=requestedFar?3:Math.round((w.h-.95)/2.92),step=(w.h-1.35)/floors;
 layer("substrate","sourceWall","chalk",0,L,0,w.h);
 layer("charcoal-plinth","sourcePlinth","seamConcrete",0,L,0,.65,.002);
 layer("coping","roofLip","fadedZincRoof",0,L,w.h-.215,w.h,.002);
 for(let i=0;i<strips;i++){
  const l=L*i/strips,r=L*(i+1)/strips,u=(l+r)/2,bay=r-l;
  const accent=entries.some(q=>Math.abs(q.u-u)<bay*.51)||i%5===1;
  const balcony=!accent&&i%4!==2;
  if(accent)layer("col."+i,"observedPigment",green?"faceGreen":"warmBand",l+.07,r-.07,.65,w.h-.22,.004);
  if(balcony)layer("clad."+i,"corrugatedLoggiaFront","baseGray",l+.24,r-.24,.71,w.h-.32,.009);
  for(let j=0;j<floors;j++){
   const h=.98+j*step,top=h+step*.42,wid=bay*(balcony?.37:.25),v=balcony?.024:.012;
   if(j===0&&entries.some(q=>Math.abs(q.u-u)<wid+1.15))continue;
   layer("window."+i+"."+j,"observedResidentialGlazing",j%4===2?"glass2":"glass3",u-wid,u+wid,h,top,v);
   if(requestedFar||!detail)continue;
   layer("sill."+i+"."+j,"windowTrim","frame",u-wid,u+wid,h,h+.047,v+.005);
   const count=balcony?5:2;
   for(let k=1;k<count;k++){
    const x=u-wid+2*wid*k/count;
    layer("mullion."+i+"."+j+"."+k,"windowMullion","frame",x-.024,x+.024,h,top,v+.005);
   }
  }
 }
 }
 for(const s of entries){
  const key=pre+"entry."+s.id,H=.38,W=1.09,D=1.45;
  layer("entry-glazing."+s.id,"observedPublicEntrance","smokeGlass",s.u-W,s.u+W,H,H+2.01,.031);
  if(requestedFar)continue;
  d.box(key+".deck","entryDeck","terra",P(s.u,H*.5,D*.5),t,w.n,W*2+.38,H,D);
  d.box(key+".overhang","entryOverhang","fadedZincRoof",P(s.u,H+2.23,D*.53),t,w.n,W*2+.45,.20,D+.12);
  for(const a of [-1,1]){
   const u=s.u+a*(W+.10);
   d.box(key+".post."+a,"supportPost","zinc",P(u,H+1.01,D-.06),t,w.n,.085,2.02,.089);
   d.box(key+".jamb."+a,"entryFrame","white",P(s.u+a*(W-.040),H+1.02,.041),t,w.n,.048,2.04,.061);
   if(detail)d.rod(key+".brace."+a,"awningBrace","zinc",P(u,H+1.69,.13),P(u,H+2.15,D-.05),.034,.029,5);
  }
  d.box(key+".entry-middle","entryFrame","white",P(s.u,H+1.02,.04),t,w.n,.056,2.04,.071);
  // Ramps seen along the facade run toward the grass edge, not transversely
  // over the source footway. Short back approaches remain served by steps.
  const length=Math.hypot(s.p[0]-s.q[0],s.p[1]-s.q[1]),a=s.u+W,b=a+(a+3.95<L?3.95:-3.95),r0=.40,r1=1.60;
  if(length>4.5){
   d.quad(key+".ramp","entryRamp","terra",P(a,H,r0),P(b,.047,r0),P(b,.047,r1),P(a,H,r1),up);
   d.quad(key+".ramp-edge","entryRampEdge","panelConcrete",P(a,0,r1),P(b,0,r1),P(b,.047,r1),P(a,H,r1),normal);
   for(const v of [r0,r1]){
    d.rod(key+".rail."+v,"rampHandrail","zinc",P(a,H+.81,v),P(b,.857,v),.025,.025,6);
    if(detail)d.rod(key+".lower-rail."+v,"rampHandrail","zinc",P(a,H+.47,v),P(b,.517,v),.016,.016,5);
    for(const f of [0,.5,1]){
     const u=a+(b-a)*f,h=H*(1-f)+.047*f;
     d.rod(key+".rail-support."+v+"."+f,"handrailPost","zinc",P(u,h,v),P(u,h+.81,v),.019,.019,5);
    }
   }
  }
  for(let j=0;j<3;j++){
   const h=(3-j)*H/4;
   if(!detail&&j===1)continue;
   d.box(key+".stair."+j,"entryStep","sill",P(s.u,h*.5,D+.16+j*.25),t,w.n,1.30,h,.27);
  }
 }
 return true;
}
type Path={id:string;a:XZ;b:XZ;half:number};
const addedLegs:Path[]=mulyankaWestEntrances.map(q=>({id:q.id,a:[q.p[0]+.135*(q.q[0]-q.p[0]),q.p[1]+.135*(q.q[1]-q.p[1])],b:q.q,half:.78}));
const A=mulyankaWestEvidence.walkJunction,B:XZ=[999.8299779268,1238.4133736832],C=mulyankaWestEvidence.cut;
const stitch:readonly Path[]=[{id:"2001402-north-stitch",a:A,b:B,half:.85},
 {id:"2001402-x10",a:B,b:[C[0],C[1]],half:.85}];
const path=[...addedLegs,...stitch];
// The complementary 10072537 return is clipped against the signed building
// at its narrowest point. A 5 cm apron inset leaves the original wall clear.
const returnTriangleCell="x10-z13";
const signedReturnTriangles:readonly (readonly XZ[])[]=[[[996.31387,1242.8964],[1012.77906,1254.25266],[1004.43829,1247.99378]],[[1004.42839,1247.92367],[1004.68318,1247.58601],[997.39452,1241.58407]],[[1012.77906,1254.25266],[1030.99695,1271.45659],[1032.07759,1270.14427]],[[996.31387,1242.8964],[1004.42839,1247.92367],[997.39452,1241.58407]],[[1030.99695,1271.45659],[1012.77906,1254.25266],[996.31387,1242.8964]],[[1004.42839,1247.92367],[996.31387,1242.8964],[1004.42562,1247.92774]],[[996.31387,1242.8964],[1004.43829,1247.99378],[1004.43451,1247.99064]],[[1004.42562,1247.92774],[996.31387,1242.8964],[1004.42327,1247.93205]],[[1004.43105,1247.98715],[996.31387,1242.8964],[1004.43451,1247.99064]],[[1004.42327,1247.93205],[996.31387,1242.8964],[1004.42136,1247.93658]],[[1004.42796,1247.98333],[996.31387,1242.8964],[1004.43105,1247.98715]],[[1004.42136,1247.93658],[996.31387,1242.8964],[1004.41989,1247.94127]],[[1004.42525,1247.97923],[996.31387,1242.8964],[1004.42796,1247.98333]],[[1004.41989,1247.94127],[996.31387,1242.8964],[1004.4189,1247.94609]],[[1004.42296,1247.97488],[996.31387,1242.8964],[1004.42525,1247.97923]],[[1004.4189,1247.94609],[996.31387,1242.8964],[1004.41838,1247.95097]],[[1004.42111,1247.97032],[996.31387,1242.8964],[1004.42296,1247.97488]],[[1004.41838,1247.95097],[996.31387,1242.8964],[1004.41834,1247.95589]],[[1004.41972,1247.96561],[996.31387,1242.8964],[1004.42111,1247.97032]],[[1004.41834,1247.95589],[996.31387,1242.8964],[1004.41879,1247.96078]],[[1004.41879,1247.96078],[996.31387,1242.8964],[1004.41972,1247.96561]]];
function rect(p:Path):readonly [XZ,XZ,XZ,XZ]{
 const e=p.b[0]-p.a[0],n=p.b[1]-p.a[1],f=p.half/Math.hypot(e,n),x=-n*f,z=e*f;
 return [[p.a[0]+x,p.a[1]+z],[p.b[0]+x,p.b[1]+z],[p.b[0]-x,p.b[1]-z],[p.a[0]-x,p.a[1]-z]];
}
type Bounds=readonly[number,number,number,number];
const bounds:Record<string,Bounds>={};
function touch(id:string,[e,n]:XZ){
 const p=bounds[id];bounds[id]=p?[Math.min(e,p[0]),Math.min(n,p[1]),Math.max(e,p[2]),Math.max(n,p[3])]:[e,n,e,n];
}
for(const p of path)for(const q of rect(p))touch(cellAt(midpoint(p.a,p.b)),q);
for(const t of signedReturnTriangles)for(const p of t)touch(returnTriangleCell,p);
for(const {p} of plays){touch(cellAt(p),[p[0]-1.7,p[1]-1.6]);touch(cellAt(p),[p[0]+1.7,p[1]+1.6]);}
touch(shkolnayaCourtPlay.cell,[shkolnayaCourtPlayBounds[0],shkolnayaCourtPlayBounds[1]]);
touch(shkolnayaCourtPlay.cell,[shkolnayaCourtPlayBounds[2],shkolnayaCourtPlayBounds[3]]);
export const mulyankaWestObservedBounds:Readonly<Record<string,Bounds>>=Object.freeze(bounds);

/** A small sample of the actual yard layout: two outdoor ping-pong tables
 * and the blue-roofed playhouse from the adjacent viewpoint. The ambiguous
 * 3-by-3 m archive shapes remain their original owners and are not restyled. */
function play(d:Survey,row:(typeof plays)[number],i:number){
 const [x,z]=row.p,F=(u:number,y:number,n:number):XYZ=>[x+u,y+.018,z+n],u:XZ=[1,0],v:XZ=[0,1],id=pre+"yard."+i;
 if(row.kind==="table"){
  d.box(id+".base","tableTrestle","seamConcrete",F(0,.27,0),u,v,1.29,.54,.32);
  d.box(id+".surface","gameTable","baseGray",F(0,.655,0),u,v,1.53,.125,1.20);
  if(d.lod!=="far")d.box(id+".net","gameTableDivider","fadedZincRoof",F(0,.759,0),u,v,.032,.112,1.13);
 }else{
  d.box(id+".platform","playPlatform","darkBrick",F(0,.43,0),u,v,1.29,.15,1.17);
  for(const x of [-.57,.57])for(const z of [-.47,.47])
   d.box(id+".post."+x+"."+z,"playFrame","terra",F(x,.75,z),u,v,.093,1.51,.091);
  for(const s of [-1,1]){
   d.quad(id+".roof."+s,"playRoof","darkBlue",F(0,1.91,-.73),F(0,1.91,.73),F(.72*s,1.49,.73),F(.72*s,1.49,-.73),up);
   d.box(id+".panel."+s,"playPanel","rust",F(.59*s,.79,0),u,v,.06,.53,.92);
  }
  if(d.lod!=="far"){
   d.quad(id+".slide","playSlide","baseGray",F(.09,.47,.54),F(.53,.47,.54),F(.53,.05,1.52),F(.09,.05,1.52),up);
   d.box(id+".step","playStep","sill",F(0,.19,-.71),u,v,.49,.13,.24);
  }
 }
}
export function drawMulyankaWestObservedGround(d:Survey,id?:string):number{
 let n=0;
 for(const p of path){
  if(id!==undefined&&cellAt(midpoint(p.a,p.b))!==id)continue;
  const [a,b,c,q]=rect(p),y=.041;
  d.quad(pre+"walk."+p.id,p.id.startsWith("2001402-")?"sourcePedestrianSeam":"entranceApron","footwayLinkPaving",to(a,y),to(b,y),to(c,y),to(q,y),up);
  n++;
 }
 if(id===undefined||id===returnTriangleCell){
  for(const [a,b,c] of signedReturnTriangles)
   d.tri(pre+"west-return.10072537","sourcePedestrianSeam","footwayLinkPaving",to(a!,.041),to(b!,.041),to(c!,.041),up);
  n++;
 }
 for(const [i,p] of plays.entries())if(id===undefined||cellAt(p.p)===id)play(d,p,i);
 drawShkolnayaCourtPlay(d,id);
 return n;
}
