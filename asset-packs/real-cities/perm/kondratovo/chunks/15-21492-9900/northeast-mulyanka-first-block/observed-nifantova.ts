import {drawNifantovaPaintedEnds} from "./observed-nifantova-painted-ends";
import {drawNifantovaWestFace} from "./observed-nifantova-west";
import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import type {BaseFacadeStyle} from "../../../construction/base-facade";

type Treatment="slate"|"mosaic"|"outlined";
type Elevation={p:XZ;q:XZ;n:XZ;top:number};
type Entrance={id:string; at:XZ; road:string; along:number; bearing:number; accent:Ink; owner:string; part:string};
const pfx="kondratovo.nifantova.frontage.";
const yWalk=.044;
const witnesses=[
 "1408538750_648861030_23_1788416621","1408532792_648862718_23_1788416131",
 "1408530533_648866057_23_1788416427","1408528974_648870090_23_1788417029",
 "1408535829_648869078_23_1788415999","1408537723_648864944_23_1788416580",
] as const;
export const nifantovaReadings={
 tile:"15/21492/9900", adjacentTile:"15/21492/9901", date:"2026-09-03", stations:witnesses,
 doors:[
  {id:"665021",at:[1253.9704,1328.3434],bearing:50,along:11.63,accent:"mustardPanel",road:"2299957",owner:"5413008086",part:"5170198016"},
  {id:"665020",at:[1270.1595,1308.0408],bearing:52,along:11.43,accent:"mustardPanel",road:"2299957",owner:"5413008086",part:"5170198016"},
  {id:"779504",at:[1213.3365,1259.1177],bearing:52,along:10.13,accent:"terra",road:"18979914",owner:"5413011396",part:"5170197136"},
  {id:"774167",at:[1232.7396,1235.2854],bearing:320,along:11.34,accent:"weatheredGreenRoof",road:"14929974",owner:"5170197746",part:"5170197746"},
 ] satisfies readonly Entrance[],
};
function treatment(owner:string,part:string,w:Elevation):Treatment|undefined{
 const az=(Math.atan2(w.n[0],w.n[1])*180/Math.PI+360)%360;
 const width=Math.hypot(w.q[0]-w.p[0],w.q[1]-w.p[1]);
 if(width<6.2||w.top<32)return;
 const ne=az>45&&az<57,nw=az>315&&az<327,sw=az>224&&az<237;
 if(owner==="5413008086"){
  if(part==="5170198016"&&nw)return "mosaic";
  if(ne)return "slate";
  if(sw&&part!=="6981974160")return "outlined";
 }
 if(owner==="5413011396"&&ne)return part==="5197378396"?"mosaic":"slate";
 if(owner==="5413011396"&&sw&&part==="5170197136")return "slate";
 if(owner==="5170197746"&&nw)return "outlined";
 return;
}

/** Visible elevated loggias, painted panels and supported entrance boxes.
 * Source wall extents remain unchanged. Decorative pigment is tessellated
 * directly in the wall frame, never a texture sampled from a panorama. */
export function drawObservedNifantovaWall(d:Survey,owner:string,part:string,faceKey:string,w:Elevation,style:BaseFacadeStyle):boolean{
 if(drawNifantovaWestFace(d,owner,part,faceKey,w)||drawNifantovaPaintedEnds(d,owner,part,faceKey,w))return true;
 const type=treatment(owner,part,w);
 if(!type)return false;
 const dx=w.q[0]-w.p[0],dz=w.q[1]-w.p[1],L=Math.hypot(dx,dz),tx=dx/L,tz=dz/L;
 const n:XYZ=[w.n[0],0,w.n[1]], far=d.lod==="far";
 // The normal streamed Near uses both Near tiers. If the full-city receiver
 // has already requested its reduced base tier, omit only thin trim and
 // small mural subdivisions; keep every source floor and supported porch.
 const near=d.lod==="near"&&d.baseFacadeLod==="near";
 const J=(u:number,y:number,v=0):XYZ=>[w.p[0]+tx*u+w.n[0]*v,y,w.p[1]+tz*u+w.n[1]*v];
 const draw=(name:string,kind:string,ink:Ink,u0:number,u1:number,y0:number,y1:number,r=0)=>{
  if(u1-u0<.0005||y1-y0<.0005)return;
  d.quad(faceKey+".observed."+name,kind,ink,J(u0,y0,r),J(u1,y0,r),J(u1,y1,r),J(u0,y1,r),n);
 };
 const ins=nifantovaReadings.doors.filter(a=>a.owner===owner&&a.part===part).flatMap(a=>{
  const u=(a.at[0]-w.p[0])*tx+(a.at[1]-w.p[1])*tz;
  const off=(a.at[0]-w.p[0])*w.n[0]+(a.at[1]-w.p[1])*w.n[1];
  return Math.abs(off)<.195&&u>.93&&u<L-.93?[{...a,u}]:[];
 }).sort((a,b)=>a.u-b.u);
 const plinth=2.82,roof=.22;
 const publicLower=type!=="mosaic"&&((owner==="5413011396"&&w.n[0]<-.66)||
    (owner==="5170197746"&&w.n[0]<-.58));
 if(publicLower&&!far) {
  // Ground floor photograph shows glazing, but not every opening is an
  // entrance. Only the four independently located doors receive handles.
  const columns=Math.max(2,Math.round(L/4.5));
  for(let i=0;i<columns;i++){
   const u=L*(i+.48)/columns;
   if(ins.some(a=>Math.abs(a.u-u)<2.06))continue;
   const o=Math.min(.91,L/columns*.28);
   draw("ground-frame-"+i,"shopWindowFrame","frame",u-o-.05,u+o+.05,.45,2.18,.006);
   draw("ground-glass-"+i,"observedGroundGlazing","smokeGlass",u-o,u+o,.51,2.13,.010);
   if(near)draw("ground-divider-"+i,"windowMullion","frame",u-.029,u+.029,.51,2.13,.015);
  }
 }
 let start=0;
 for(const a of ins){
  const half=Math.min(1.09,a.u-.04,L-a.u-.04);
  draw("plinth-before-"+a.id,"sourcePlinth","seamConcrete",start,a.u-half,0,plinth);
  draw("entry-threshold-"+a.id,"entranceThreshold","panelConcrete",a.u-half,a.u+half,0,.12);
  draw("entry-glass-"+a.id,"observedEntranceGlazing","smokeGlass",a.u-half,a.u+half,.12,2.24);
  draw("entry-top-"+a.id,"entranceLintel","baseGray",a.u-half,a.u+half,2.24,plinth);
  start=a.u+half;
  if(far)continue;
  const key=pfx+"entry."+a.id,t:XZ=[tx,tz],v=w.n;
  // The covers are supported boxes, not a floating painted rectangle.
  // An actual source entrance fixes every position; the canopy depth is
  // a conservative ground-view estimate.
  d.box(key+".canopy","entranceCanopy",a.accent,J(a.u,2.56,.71),t,v,half*2+.50,.31,1.42);
  d.box(key+".threshold","entranceLanding","panelConcrete",J(a.u,.047,.75),t,v,half*2+.39,.094,1.50);
  for(const sgn of [-1,1]){
   d.box(key+".support."+sgn,"entranceSupport","baseGray",J(a.u+sgn*(half+.08),1.245,1.31),t,v,.115,2.39,.125);
   d.box(key+".door-jamb."+sgn,"entranceFrame","white",J(a.u+sgn*(half-.045),1.19,.027),t,v,.067,2.14,.073);
  }
  d.box(key+".divider","entranceFrame","baseGray",J(a.u,1.18,.026),t,v,.068,2.10,.046);
  if(a.id==="774167"||a.id==="779504"){
   // Both photographed vestibules have coloured side returns, while the
   // exterior glass doors and central opening stay visibly distinct.
   for(const side of [-1,1]){
    d.box(key+".wing."+side,"observedVestibuleWing",a.accent,J(a.u+side*(half+.10),1.25,.65),t,v,.16,2.41,1.31);
    if(near)d.box(key+".wing-sill."+side,"entranceTrim","seamConcrete",J(a.u+side*(half+.10),.095,.65),t,v,.178,.14,1.32);
   }
  }
  if(near){
   d.box(key+".transom","entranceFrame","sill",J(a.u,2.13,.034),t,v,half*2,.071,.068);
   for(const e of [-.24,.24])d.rod(key+".pull."+e,"entrancePull","zinc",J(a.u+e,.93,.092),J(a.u+e,1.22,.092),.012,.012,5);
  }
 }
 draw("plinth-end","sourcePlinth","seamConcrete",start,L,0,plinth);
 draw("coping","roofLip",style.roof,0,L,w.top-roof,w.top);
 const sectors=type==="mosaic"?Math.max(2,Math.round(L/8.7)):Math.max(1,Math.round(L/(near?4.5:6.7)));
 const nominal=Math.round((w.top-1)/2.95),rows=far?Math.min(3,nominal):d.lod==="near"?nominal:Math.ceil(nominal*.75);
 const yStep=(w.top-roof-plinth)/rows;
 for(let col=0;col<sectors;col++){
  const a=L*col/sectors,b=L*(col+1)/sectors,wr=b-a;
  const accent=type==="mosaic"&&(sectors<3?col===0:col%3===0);
  const contour=type==="outlined"&&col%4===0;
  if(accent||contour){
   const tint:Ink=accent?"yablokovaMuralOutline":"panelConcrete";
   draw("pattern-wall-"+col,"sourceWall",tint,a,b,plinth,w.top-roof);
   if(far)continue;
   const cols=near?Math.max(2,Math.round(wr/1.94)):2,step=near?2.45:3.37,rad=Math.min(wr/cols*.42,step*.45),phase=owner==="5413011396"?1:0;
   for(let j=0;j<Math.floor((w.top-plinth-.5)/step);j++)for(let k=0;k<cols;k++){
    const u=a+(k+.5)*wr/cols+(j%2?rad*.18:-rad*.18),y=plinth+.60+(j+.50)*step;
    if(u-rad<a+.07||u+rad>b-.07||y+rad>w.top-.31||(j+3*k+phase)%8===0)continue;
    const hex=(k:number,r=rad)=>J(u+Math.cos(k*Math.PI/3)*r,y+Math.sin(k*Math.PI/3)*r*1.11,.0015);
    const color:Ink=contour?((j+k)%5===0?"faceGreen":"sill"):
     (j+2*k+phase)%7<4?"yablokovaMuralGold":(j+k)%3===1?"weatheredGreenRoof":phase?"storeOrange":"yablokovaMuralOlive";
    const key=faceKey+".observed.hex."+col+"."+j+"."+k;
    if(contour)for(let f=0;f<6;f++)d.quad(key,"outlinedMural",color,hex(f),hex(f+1),hex(f+1,rad-.059),hex(f,rad-.059),n);
    else for(let f=1;f<5;f++)d.tri(key,"paintedMural",color,hex(0),hex(f),hex(f+1),n);
   }
   continue;
  }
  const loggia=(col+(part.endsWith("36")?1:0))%4!==1;
  const wall:Ink=loggia?"baseGray":"chalk",frame:Ink=near?"frame":"sill";
  // A continuous panel substrate avoids tessellating one building wall
  // into tiny identical rectangles between every light. Glazing and frame
  // strips remain separate and offset by only the documented trim depth.
  draw("wall-panel-"+col,"sourceWall",wall,a,b,plinth,w.top-roof);
  const bayDepth=near&&loggia?.056:.008;
  for(let j=0;j<rows;j++){
   const h=plinth+j*yStep,k=h+yStep*.49,top=h+yStep*.89,tag=col+"-"+j,edge=Math.min(.59,wr*(loggia?.075:.21));
   draw("glass-"+tag,far?"windowBand":"observedLoggiaGlazing",far?style.glass:"glass3",a+edge,b-edge,k,top,bayDepth);
   if(far)continue;
   const lights=near?(loggia?Math.min(5,Math.max(3,Math.floor(wr/.82))):2):2,v=bayDepth+.005,dx=(wr-2*edge)/lights;
   if(near&&(j+col)%3===1)draw("pane-tone-"+tag,"observedLoggiaGlazing","glass2",a+edge,a+edge+dx,k,top,bayDepth+.002);
   draw("glazing-sill-"+tag,"windowTrim",frame,a+edge,b-edge,k,k+.068,v);
   if(near)draw("glazing-head-"+tag,"windowTrim",frame,a+edge,b-edge,top-.051,top,v);
   for(let i=1;i<lights;i++){
    const u=a+edge+i*dx;
    draw("mullion-"+tag+"-"+i,"windowMullion",frame,u-.026,u+.026,k+.067,top-.050,v);
   }
  }
 }
 return true;
}

const project=(a:XZ,bearing:number,distance:number):XZ=>[
 a[0]+distance*Math.sin(bearing*Math.PI/180),a[1]+distance*Math.cos(bearing*Math.PI/180),
];
const cell=(e:number,n:number)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);
const links:readonly {id:string;a:XZ;b:XZ;half:number}[]=[
 ...nifantovaReadings.doors.map(a=>({id:a.id,a:project(a.at,a.bearing,.10),b:project(a.at,a.bearing,a.along),half:.89})),
 // Both north-east lobbies are served by the same frontage before their
 // independent outward legs meet the existing road edge. It is not a new
 // street, crossing, or unobserved public-access claim.
 {id:"shared-lobby-walk",a:project(nifantovaReadings.doors[0]!.at,50,5.50),b:project(nifantovaReadings.doors[1]!.at,52,5.50),half:.91},
];
type Bounds=readonly[number,number,number,number];
const bounds:Record<string,Bounds>={};
const strip=(a:XZ,b:XZ,width:number):readonly XZ[]=>{
 const dx=b[0]-a[0],dz=b[1]-a[1],n=Math.hypot(dx,dz),e=-dz*width/n,z=dx*width/n;
 return [[a[0]+e,a[1]+z],[b[0]+e,b[1]+z],[b[0]-e,b[1]-z],[a[0]-e,a[1]-z]];
};
for(const l of links){
 const k=cell((l.a[0]+l.b[0])/2,(l.a[1]+l.b[1])/2),r=strip(l.a,l.b,l.half);
 for(const [e,n] of r){
  const p=bounds[k];bounds[k]=p?[Math.min(p[0],e),Math.min(p[1],n),Math.max(p[2],e),Math.max(p[3],n)]:[e,n,e,n];
 }
}
export const nifantovaObservedWalkBounds:Readonly<Record<string,Bounds>>=Object.freeze(bounds);
export function drawNifantovaObservedPaths(d:Survey,id?:string):number{
 let n=0;
 for(const l of links){
  const k=cell((l.a[0]+l.b[0])/2,(l.a[1]+l.b[1])/2);
  if(id!==undefined&&id!==k)continue;
  const ids=pfx+"approach."+l.id;
  const [a,b,c,e]=strip(l.a,l.b,l.half).map(p=>[p[0],yWalk,p[1]] as XYZ);
  d.quad(ids,"observedEntranceApproach","footwayLinkPaving",a!,b!,c!,e!,[0,1,0]);
  n++;
 }
 return n;
}
