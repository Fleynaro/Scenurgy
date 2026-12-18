import {measuredFoliage,type CrownKnot} from "../../../../construction/foliage-envelope";
import type {Survey,XZ,XYZ} from "../../../../construction/observed-model";
import type {AreaFeature,AreaTile,CM} from "../../area/types";
import {greenContains} from "./kama-public-planting";

export const southeastGreenCells=["x4-z-5","x3-z-4"] as const;
type Cell=typeof southeastGreenCells[number];
type VergeBand={
 id:string; sourceHome:string;cell:Cell; proof:string;green?:string;
 mode:"cool"|"warm";knots:readonly CrownKnot[];
};
export const southeastApproachEvidence={
 tile:"15/21491/9903",
 court:{
  id:"105861557",walks:["10072375","5921323"],lane:"14816743",
  stations:["1408449913_649042488_23_1691909451","1408452078_649042073_23_1691909459"],
 },
 annex:{
  id:"1580506084",walks:["5919838"],parking:"211205",
  stations:["1408445158_649030902_23_1691909268","1408446745_649031036_23_1691909273"],
 },
 // Public viewpoints locate visible masses, not individual plants. The
 // trade row's photographed apron is beyond the selected east edge.
 estimatedM:1.35,
} as const;
/** Independent low woody masses around mapped approaches. The original turf,
 * walk axes, parking polygon and building geometry are never replaced. Each
 * knot describes the observed volume in E/N metres, not a counted tree. */
export const southeastApproachBands:readonly VergeBand[]=[
 {id:"court.westEntranceBed",sourceHome:"105861557",cell:"x4-z-5",proof:"1408449913_649042488_23_1691909451",green:"3836460",mode:"cool",knots:[
  [390.72,-462.48,.21,.65,.09],[391.78,-462.43,.57,1.08,.14],[393.13,-462.41,.84,1.56,.15],[394.26,-462.37,.68,1.33,.16],[394.79,-462.32,.19,.56,.11],
 ]},
 {id:"court.eastEntranceBed",sourceHome:"105861557",cell:"x4-z-5",proof:"1408449913_649042488_23_1691909451",green:"3689460",mode:"cool",knots:[
  [402.91,-463.16,.19,.67,.085],[403.61,-462.89,.57,1.45,.12],[404.63,-462.49,1.01,2.25,.18],[405.54,-462.26,.68,1.64,.15],[406.45,-462.13,.24,.68,.11],
 ]},
 {id:"court.wingGarden",sourceHome:"105861557",cell:"x4-z-5",proof:"1408452078_649042073_23_1691909459",green:"3689460",mode:"warm",knots:[
  [417.75,-459.7,.145,.38,.06],[418.59,-459.58,.44,.74,.08],[419.9,-459.36,.71,1.27,.12],[421.13,-459.01,.71,1.10,.10],[422.22,-458.82,.19,.54,.07],
 ]},
 // The brick annexe has no source green polygon immediately south. The
 // mass outlines are estimated from the two exterior photographs. Admit
 // only the locally seen silhouettes between the existing asphalt and shell.
 {id:"brickAnnex.westShoulder",sourceHome:"1580506084",cell:"x3-z-4",proof:"1408445158_649030902_23_1691909268",mode:"cool",knots:[
  [354.49,-335.17,.18,.64,.16],[355.12,-335.10,.55,1.93,.19],[356.16,-335.12,.76,2.43,.14],[357.33,-335.18,.59,1.81,.15],[358.05,-335.42,.19,.63,.1],
 ]},
 {id:"brickAnnex.eastCorner",sourceHome:"1580506084",cell:"x3-z-4",proof:"1408446745_649031036_23_1691909273",mode:"warm",knots:[
  [365.87,-335.85,.218,.76,.10],[366.57,-335.93,.54,1.54,.18],[367.53,-336.02,.746,1.89,.14],[368.49,-336.06,.53,1.54,.15],[369.19,-336.1,.20,.66,.11],
 ]},
];
const width=(f:AreaFeature)=>f.kind==="walk"?.80:f.cls==="1"||f.cls==="2"?6:f.cls==="3"||f.cls==="4"?4.65:f.cls==="5"||f.cls==="6"?3.7:f.cls==="7"?3.25:2.10;
function distance(p:XZ,line:readonly CM[]) {
 let closest=Infinity;
 for(let i=1;i<line.length;i++){
  const [a,b]=[line[i-1]!,line[i]!],e=a[0]/100,n=a[1]/100,de=b[0]/100-e,dn=b[1]/100-n,sq=de*de+dn*dn;
  if(sq===0)continue;
  const u=Math.max(0,Math.min(1,((p[0]-e)*de+(p[1]-n)*dn)/sq));
  closest=Math.min(closest,Math.hypot(p[0]-e-u*de,p[1]-n-u*dn));
 }
 return closest;
}
const isInside=(f:AreaFeature,p:XZ)=>f.polys?.some(o=>greenContains(o.rings,p[0],p[1]));
const isWalkOrRoad=(f:AreaFeature)=>f.kind==="walk"||f.kind==="road";
/** The visible crowns are site anchored; tiny leaf sprays at their feet are
 * procedural and do not imply a number of separate shrubs or saplings. */
function groundLeaves(s:Survey,b:VergeBand){
 if(s.lod==="far")return;
 for(let k=1;k+1<b.knots.length;k++){
  const [e,n,w]=b.knots[k]!;
  for(let i=0;i<(s.lod==="near"?8:4);i++){
   const a=i*2.39996323+k*.96,r=w*(.40+.24*Math.cos(i*1.6)),x=e+Math.cos(a)*r,z=n+Math.sin(a)*r, h=.072+.103*(.5+.5*Math.sin(i*1.17+k));
   const u=Math.cos(a),v=Math.sin(a),splay=.022+.013*Math.cos(i);
   const p:XYZ=[x+u*splay*.7,.011,z+v*splay*.7],q:XYZ=[x-u*splay,.011,z-v*splay],tip:XYZ=[x-v*h*.28,h,z+u*h*.28];
   s.tri("southeast.observedPlanting."+b.id+".lowSpray","lowGardenLeaf",i%3===0?"leaf3":"canopyLeafTip",p,q,tip,[v,.30,-u]);
  }
 }
}
/** A near-camera leafy envelope is not a textured solid. Thin stems carry
 * irregular branches and genuine leaf geometry, with all leaves joined at
 * their bases. Positions differ procedurally inside the observed silhouettes;
 * they are not tree/trunk locations recorded from a map or photo. */
function twigVolume(s:Survey,b:VergeBand){
 const first=b.knots[0]!,last=b.knots.at(-1)!,length=b.knots.slice(1).reduce((sum,u,i)=>sum+Math.hypot(u[0]-b.knots[i]![0],u[1]-b.knots[i]![1]),0);
 const near=s.lod==="near",stems=Math.max(4,Math.round(length/(near?.36:.52))), branches=near?7:5,leafPairs=near?6:5;
 const part="southeast.observedPlanting."+b.id;
 const seed=first[0]*12.9898+last[1]*78.233;
 const jitter=(k:number)=>{const a=Math.sin(k*57.13+seed)*43124.88;return a-Math.floor(a);};
 for(let i=0;i<stems;i++){
  const t=(i+.28+.46*jitter(i+3))/stems*(b.knots.length-1),k=Math.min(b.knots.length-2,Math.floor(t)),p=b.knots[k]!,q=b.knots[k+1]!,j=t-k;
  const get=(a:0|1|2|3|4)=>p[a]+(q[a]-p[a])*j;
  const w=get(2),top=get(3),lo=get(4);
  // Alternating depth and crooked shoots make a clump, not a row of individual stakes.
  const scatter=(i%2?.42:-.22)+.39*(jitter(i+11)-.5);
  const x=get(0)+w*.53*(jitter(i+7)-.5),z=get(1)+w*scatter;
  const h=top*(.76+.18*jitter(i+6)),rot=2*Math.PI*jitter(i+413),lean=w*(.22+.27*jitter(i+17));
  const gx=Math.cos(rot)*lean,gz=Math.sin(rot)*lean, base:XYZ=[x,.012,z],tip:XYZ=[x+gx,h,z+gz];
  s.rod(part+".wm","deciduousTwig","bark",base,tip,.005+top*.0034,.0025,3);
  for(let m=0;m<branches;m++){
   const k=i*67+m*97, offset=.08+.82*((m+.21+.28*jitter(k+.4))/branches)**1.39, y=Math.max(lo*.56+.082,h*offset);
   const phi=m*2.39996323+rot+.64*jitter(k+2),c=Math.cos(phi),d=Math.sin(phi),comp=w*(.72+.21*jitter(k+1))*Math.sin(Math.PI*(.21+.70*m/(branches-1)));
   const lift=Math.min(top-y-.085,.144+.215*(top-lo)*jitter(k+9)),a:XYZ=[x+y/h*gx,y,z+y/h*gz],v:XYZ=[a[0]+c*comp,a[1]+lift,a[2]+d*comp];
   s.rod(part+".wm","deciduousTwig","bark",a,v,.0043+top*.0018,.0016,3);
   for(let j=0;j<leafPairs;j++)for(const turn of [-1,1]){
    const si=k+j*937+turn*11,t=(j+.37+.28*jitter(si+5))/leafPairs;
    const px=a[0]+(v[0]-a[0])*t,pz=a[2]+(v[2]-a[2])*t,py=a[1]+(v[1]-a[1])*t;
    const ang=phi+turn*(.77+1.05*jitter(si+3)),ux=Math.cos(ang),uz=Math.sin(ang);
    const ell=(near?.083:.109)+w*.065+(.095+.04*w)*jitter(si+4),wr=ell*(.201+.17*jitter(si+6));
    const tangent=(jitter(si+7)-.5)*.11,rise=(jitter(si+8)-.22)*ell*.91;
    const back:XYZ=[px,py,pz],front:XYZ=[px+ux*ell,py+rise,pz+uz*ell];
    const left:XYZ=[px+ux*ell*.51-uz*wr,py+rise*.59+tangent,pz+uz*ell*.51+ux*wr];
    const right:XYZ=[px+ux*ell*.43+uz*wr,py+rise*.39-.57*tangent,pz+uz*ell*.43-ux*wr];
    const ink=jitter(si+12)<.29?"canopyLeafTip":b.mode==="warm"&&jitter(si+14)<.36?"canopyFadedOchre":"canopyOlive";
    s.tri(part+".attachedLeaves","deciduousLeaf",ink,back,left,front,[.12,.84,.10]);
    s.tri(part+".attachedLeaves","deciduousLeaf",ink,back,front,right,[.12,.84,.10]);
   }
  }
 }
}
/** The two public views show exposed earth below these annex shrubs, whereas
 * the native lawn polygons stop elsewhere. A small visual soil skirt follows
 * just the witnessed beds; it is not a new walk, apron, or drive surface. */
function annexSoil(s:Survey,b:VergeBand){
 const part="southeast.observedPlanting."+b.id+".soil";
 const bands=b.knots.map(([e,n,r],i)=>[
  [e+.14*Math.sin(i*1.6),.012,n-r*.86] as XYZ,
  [e+.11*Math.cos(i*1.7),.012,n+r*(.80+.19*Math.sin(i))] as XYZ,
 ] as const);
 for(let i=1;i<bands.length;i++){
  const [a,b]=bands[i-1]!,[c,d]=bands[i]!;
  s.quad(part,"exposedGardenSoil","soil",a,b,d,c,[0,1,0]);
 }
}
function belongs(b:VergeBand,t:AreaTile) {
 const home=t.buildings.find(o=>o.id===b.sourceHome);if(!home)return false;
 const court=b.sourceHome===southeastApproachEvidence.court.id;
 const needed=court?[...southeastApproachEvidence.court.walks,southeastApproachEvidence.court.lane]
  :[...southeastApproachEvidence.annex.walks,southeastApproachEvidence.annex.parking];
 if(!needed.every(id=>t.streets.some(f=>f.id===id)))return false;
 const lawn=b.green?t.streets.find(f=>f.kind==="green"&&f.id===b.green):undefined;
 if(b.green&&!lawn)return false;
 const routes=t.streets.filter(isWalkOrRoad),parking=t.streets.filter(f=>f.kind==="parking");
 const polygonShells=home.parts.flatMap(p=>p.polys);
 // Validate bed cores and two shoulders before drawing, not only a
 // single visual centroid on an adjoining polygon.
 for(const [e,n,w] of b.knots)for(const a of [-1,0,1]){
  const p:XZ=[e,n+w*.53*a];
  if(lawn&&!isInside(lawn,p))return false;
  if(polygonShells.some(o=>greenContains(o.rings,...p))||parking.some(f=>isInside(f,p)))return false;
  if(routes.some(f=>f.lines?.some(line=>distance(p,line)<width(f)+.095)))return false;
 }
 return true;
}
export function drawSoutheastGreenEdges(s:Survey,tiles:readonly AreaTile[],cell?:string){
 const t=tiles.find(a=>a.available&&a.key===southeastApproachEvidence.tile);let court=0,annex=0;
 if(t)for(const b of southeastApproachBands){
  if(cell&&cell!==b.cell||!belongs(b,t))continue;
  if(s.lod==="far")measuredFoliage(s,"southeast.observedPlanting."+b.id,b.knots,b.mode);else twigVolume(s,b);
  if(!b.green)annexSoil(s,b);
  groundLeaves(s,b);
  if(b.green)court++;else annex++;
 }
 return {southeastCourtPlantingBands:court,southeastAnnexPlantingBands:annex};
}
