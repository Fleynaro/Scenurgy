import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import layout from "./layout.json";

type Patch={key:string;material:Ink;post:Ink|null;height:number;basis:string;rings:number[][][];roof:number[];extra?:number[][]};
const patches=layout.blocks as Readonly<Record<string,readonly Patch[]>>;
const anchor=layout.anchors;
const upper=layout.upperApproach;
export const centralPublicVergesSource=layout;
export const centralPublicVergeCells=[...new Set([...Object.keys(patches),...anchor.map(a=>a.cell)])];
const EPS=.008,ROOT="centralPublicVerges";
const asPt=(p:number[],y:number):XYZ=>[p[0]!/100,y,p[1]!/100];
const xz=(x:number,z:number):XZ=>[x,z];

/** Fixed ENU metres of source footprints and estimated optically located points.
 * Stream by one 96m owner per shape; add no prop to the unbounded cap-only overview. */
export const centralPublicVergeCellBounds:Readonly<Record<string,readonly number[]>>=Object.fromEntries(
 centralPublicVergeCells.map(cell=>{
  const points=[...(patches[cell]??[]).flatMap(p=>p.rings.flat().map(p=>asPt(p,0))),
   ...(cell===upper.cell?upper.apron.flat().map(p=>[p[0]!,0,p[1]!]):[]),
   ...anchor.filter(a=>a.cell===cell).flatMap(a=>[[a.x-a.radius,0,a.z-a.radius],[a.x+a.radius,0,a.z+a.radius]])];
  const x=points.map(p=>p[0]!),z=points.map(p=>p[2]!);
  return [cell,[Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z)]];
 }));

function drawPatch(s:Survey,p:Patch,cell:string){
 const id=`${ROOT}.${p.key}.${cell}`;
 const isWall=p.height>0,y=isWall?EPS+p.height:.017;
 const verts=[...p.rings.flat(),...(p.extra??[])];
 for(let k=0;k<p.roof.length;k+=3){
  const [a,b,c]=p.roof.slice(k,k+3).map(i=>asPt(verts[i]!,y));
  s.tri(id,isWall?"observedRoadsideFence":"observedTurfVerge",p.material,a!,b!,c!,[0,1,0]);
 }
 if(!isWall)return;
 let long:[XYZ,XYZ,number]|undefined;
 for(const ring of p.rings){
  for(let i=0;i<ring.length;i++){
   const a=asPt(ring[i]!,EPS),b=asPt(ring[(i+1)%ring.length]!,EPS),dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz);
   if(d<.015)continue;
   if(!long||d>long[2])long=[a,b,d];
   s.quad(id,"observedRoadsideFence",p.material,a,b,[b[0],y,b[2]],[a[0],y,a[2]],[dz/d,0,-dx/d]);
  }
 }
 if(!p.post||!long||s.lod==="far")return;
 const [a,b,d]=long,du=xz((b[0]-a[0])/d,(b[2]-a[2])/d),dn=xz(-du[1],du[0]);
 // This is a photo-estimated repeat, not a series of independent geodetic measurements.
 const pierStepM=p.post==="stone"?3.7:3.1,w=p.post==="stone"?.51:.43;
 const count=Math.floor(d/pierStepM);
 for(let i=0;i<count;i++){
  const t=(i+.5)/count,cx=a[0]+(b[0]-a[0])*t+dn[0]*.15,cz=a[2]+(b[2]-a[2])*t+dn[1]*.15;
  s.box(id+".approxPier","photographicFencePier",p.post,[cx,(y+.11)/2,cz],du,dn,w,y+.09,w);
  if(s.lod==="near")s.box(id+".approxPierCap","photographicFencePier",p.post,[cx,y+.11,cz],du,dn,w+.05,.06,w+.05);
 }
}
function litPole(s:Survey,id:string,x:number,z:number,height:number){
 s.rod(id+".mast","observedConcreteUtilityPole","panelConcrete",[x,EPS,z],[x-.1,height,z],.17,.085);
 s.rod(id+".arm","observedLuminaireArm","zinc",[x-.08,height-.78,z],[x-.10,height-1.08,z-.84],.033,.027);
 s.box(id+".housing","observedRoadLuminaire","zinc",[x-.10,height-1.08,z-.94],[1,0],[0,1],.21,.13,.33);
 if(s.lod!=="far")s.box(id+".optic","unlitRoadLampOptics","sill",[x-.1,height-1.15,z-.94],[1,0],[0,1],.14,.016,.24);
 if(s.lod!=="far")for(let y of [height-.20,height-.65]){
  s.box(id+".crossarm","photographicPowerCrossArm","black",[x-.1,y,z],[1,0],[0,1],.57,.045,.045);
 }
}
function tree(s:Survey,a:(typeof anchor)[number]){
 const {x,z,height:h,radius:r}=a,id=`${ROOT}.${a.key}`;
 s.rod(id+".trunk","observedRoadsideTreeTrunk","bark",[x,EPS,z],[x+.08,h*.80,z],.14,.04);
 if(a.type==="conifer"){
  for(const [j,l] of (s.lod==="far"?[.29,.53,.73]:[.22,.39,.55,.68,.80]).entries()){
   s.rod(id+".needles","observedConiferCanopy",j%2?"canopyOlive":"canopyCool",
    [x,h*l,z],[x+.06,Math.min(h,h*(l+.31)),z],r*(1.15-l),.03,s.lod==="near"?9:6);
  }
 }else{
  const lobes=s.lod==="far"?3:6;
  for(let j=0;j<lobes;j++){
   const angle=j*2.399,p=(j%3)*.10+h*.48,dx=Math.sin(angle)*r*.58,dz=Math.cos(angle)*r*.58;
   const b:XYZ=[x+dx,p+.88+(j%3)*.28,z+dz];
   if(s.lod==="near")s.rod(id+".branch","observedRoadsideTreeBranch","bark",[x,h*.38,z],b,.036,.016,5);
   s.rod(id+".lowerCrown","observedDeciduousCanopy","canopyFadedOchre",b,[x+dx,h*(.78+(j%3)*.033),z+dz],.26,r*.69,7);
   s.rod(id+".upperCrown","observedDeciduousCanopy","canopyOlive",[x+dx,h*(.78+(j%3)*.033),z+dz],[x+dx*.6,h*(.91+j%4*.027),z+dz*.6],r*.69,.09,7);
  }
 }
}

function observedUpperApproach(s:Survey){
 const d=upper.outward,du:XZ=[-d[1]!,d[0]!],dn:XZ=[d[0]!,d[1]!],w=upper.width,tag=`${ROOT}.upperObservedDriveway`;
 const p=(u:number,y:number,n=0):XYZ=>[upper.gate[0]!+du[0]*u+dn[0]*n,y,upper.gate[1]!+du[1]*u+dn[1]*n];
 const xy=(v:number[]):XYZ=>[v[0]!,.023,v[1]!];
 for(const a of upper.apron)s.tri(tag+".apron","observedDrivewayApron","footwayLinkPaving",xy(a[0]!),xy(a[1]!),xy(a[2]!),[0,1,0]);
 for(const side of [-1,1]){
  const u=side*(w*.5+.20);
  s.box(tag+".pier","observedMasonryGatePier","honey",p(u,.95),du,dn,.40,1.90,.41);
  s.box(tag+".cap","observedGatePierCoping","agedBrownRibbedMetal",p(u,1.93),du,dn,.48,.073,.48);
 }
 const span=w-.08,h=(u:number)=>1.50+.17*Math.sin(Math.PI*((u/span+.5)%0.5)*2),sticks=s.lod==="near"?17:s.lod==="mid"?12:8;
 s.box(tag+".rail","observedMetalGateRail","black",p(0,.35),du,dn,span,.06,.062);
 for(let j=0;j<sticks;j++){
  const u=((j+.5)/sticks-.5)*span;
  s.rod(tag+".picket","observedGatePicket","black",p(u,.34),p(u,h(u)),.014,.014,4);
 }
 for(let j=0;j<10;j++){
  const a=(j/10-.5)*span,b=((j+1)/10-.5)*span;
  s.rod(tag+".upperRail","observedMetalGateRail","black",p(a,h(a)),p(b,h(b)),.024,.024,4);
 }
}

export function drawCentralPublicVerges(s:Survey,activeGameCell?:string,overview=false){
 const tally={fences:0,trees:0,lamps:0,verges:0};
 if(overview)return tally;
 if(!activeGameCell||activeGameCell===upper.cell)observedUpperApproach(s);
 for(const [cell,list] of Object.entries(patches)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const p of list){drawPatch(s,p,cell);if(p.height>0)tally.fences++;else tally.verges++;}
 }
 for(const a of anchor){
  if(activeGameCell&&a.cell!==activeGameCell)continue;
  if(a.type==="light"){litPole(s,`${ROOT}.${a.key}`,a.x,a.z,a.height);tally.lamps++;}else{tree(s,a);tally.trees++;}
 }
 // An observed span, only between its two confirmed poles; no implied connection past the frame.
 const lamps=anchor.filter(a=>a.type==="light"),p=lamps[0]!,q=lamps[1]!;
 if(s.lod!=="far"&&p.cell===q.cell&&(!activeGameCell||p.cell===activeGameCell)){
  for(const h of [.20,.45,.65]){
   const at=(t:number):XYZ=>[p.x-.1+(q.x-p.x)*t,p.height*(1-t)+q.height*t-h-2.40*t*(1-t),p.z+(q.z-p.z)*t];
   const steps=s.lod==="near"?9:5;
   for(let j=0;j<steps;j++)s.rod(`${ROOT}.wireSpan`,"observedPowerSpan","black",at(j/steps),at((j+1)/steps),.007,.007,4);
  }
 }
 return tally;
}
