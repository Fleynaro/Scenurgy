import source from "./seven-edge.json";
import {drawSurveyedHouse,surveyedHouse,type HouseReview,type ReviewedWall,type StudyHeightMode} from "../../../construction/surveyed-house";
import {bank} from "../../../construction/registered-openings";
import {sourcePoint} from "../../../coords";
import {Survey,type Ink,type LOD,type XZ,type XYZ} from "../../../../../construction/observed-model";
import type {GalleryValues} from "@scenurgy/asset-sdk";

const building=source.parts[0]!;
const projected=(raw:number[]):XZ=>sourcePoint(source.anchorTile[1]!,raw[0]!/source.units,raw[1]!/source.units,source.anchorTile[0]!);
const plan=building.rings[0]!.map(projected);
const axes=(v:XZ,u:XZ)=>v[0]*u[0]+v[1]*u[1];
const unit=(x:number,z:number):XZ=>{const l=Math.hypot(x,z);return [x/l,z/l];};
const normOf=(a:XZ,b:XZ)=>unit(b[0]-a[0],b[1]-a[1]);
const SIDE=normOf(plan[6]!,plan[7]!), ALONG:XZ=[-SIDE[1],SIDE[0]];
const across=plan.map(p=>axes(p,SIDE)),along=plan.map(p=>axes(p,ALONG));
const a0=Math.min(...across),a1=Math.max(...across),s0=Math.min(...along),s1=Math.max(...along),ridgeAxis=(a0+a1)*.5;
const bounds=(axis:0|1)=>{const a=plan.map(p=>p[axis]);return (Math.min(...a)+Math.max(...a))*.5;};
const midpoint:XZ=[bounds(0),bounds(1)];
const roofModel={
 sourceHeightM:12,eaveM:9.45,ridgeM:12,approximateRangeM:[10.5,13.5],across:SIDE,material:"fadedZincRoof",atticLights:false,
 stationIds:["1408435924_649042376_23_1691909585","1408437785_649040714_23_1691909594","1408435459_649042354_23_1691909584"],
} as const;
const level=[2.21,5.00,7.77] as const;
type Glaze={apron:Ink;surround:Ink;panes:number};
const chalk=(panes:number):Glaze=>({apron:"blankDrum",surround:"frame",panes});
const brown=(panes:number):Glaze=>({apron:"creamSlat",surround:"shopWalnut",panes});
const eastGalleries:Readonly<Partial<Record<number,readonly Glaze[]>>>={
 // These four projecting sides are already facets of the source shell.
 // Add only cladding, sashes and the thin sill, not a second solid extension.
 21:[{...chalk(6),apron:"shutterBuff"},chalk(6),chalk(6)],
 17:[chalk(5),brown(5),chalk(5)],
 13:[chalk(5),{...chalk(5),apron:"mint"},brown(5)],
 9:[chalk(5),chalk(6),chalk(5)],
};
const longEast:Readonly<Partial<Record<number,readonly number[]>>>={
 11:[1.49,8.48,10.64,12.77],
 19:[1.31,4.35,7.25,12.09],
};


const northStations=[
 "1408433663_649035292_23_1691909555",
 "1408431242_649033798_23_1759225472",
] as const;

/** The public approaches show one narrow three-storey sash column in the
 * long north gable. The foliage obfuscates the two short side returns;
 * do not mirror the photographed east balconies around this corner. */
function northWall(w:ReviewedWall):number{
 const u=w.length*.385,narrow=w.lod==="far";
 let windows=0;
 for(const [j,y] of level.entries()){
  windows+=bank(w,{id:"northSash."+j,centre:u,width:1.04,centreY:y+.05,height:1.27,
   panes:narrow?1:2,surround:j===0?"sill":"frame",glass:j===0?["smokeGlass","glass2"]:["glass3","skyGlass"]});
  if(!narrow)w.box("northSill."+j,"windowSill","sill",u,y-.611,1.15,.049,.097);
 }
 w.rect("northPlinth","paintedPlinthEdge","baseGray",.01,w.length-.01,.018,1.09,.012);
 if(!narrow){
  // Dark, inexact mortar repairs trace the observed tall panel strips.
  for(const [j,f] of [.269,.502,.748].entries()){
   const x=w.length*f;
   w.rect("northPanelJoint."+j,"precastPanelSeam","seamConcrete",x-.028,x+.014,1.14,w.h-.07,.023);
  }
  w.rect("northPlinthCap","paintedPlinthEdge","sill",.01,w.length-.01,1.09,1.155,.028);
  w.rect("northLowVent","foundationVent","shopCharcoal",u-.34,u+.21,.33,.79,.023);
  if(w.lod==="near"){
   // Only the closed fixture case visible above the skirt. No door or new access.
   w.box("northClosedCase","closedFacadeCase","baseGray",w.length*.195,.72,.44,.49,.18);
   w.rect("northClosedCasePlate","closedFacadeCaseFace","panelConcrete",w.length*.195-.154,w.length*.195+.155,.59,.79,.185);
  }
 }
 return windows;
}

function observedWall(w:ReviewedWall,mode:StudyHeightMode):number|undefined{
 if(mode==="archive")return undefined;
 if(w.edgeIndex===6)return northWall(w);
 const i=w.edgeIndex,glass=eastGalleries[i];
 const lean=w.lod==="far";
 if(glass){
  let n=0;
  for(const [j,y] of level.entries()){
   const q=glass[j]!,width=Math.min(w.length-.14,i===21?3.53:3.26),centre=w.length*.5;
   n+=bank(w,{id:"registeredGlazing."+j,centre,width,centreY:y+.15,height:1.26,
    panes:q.panes,depth:.18,surround:q.surround,apron:q.apron,lowerPanelH:.53,
    glass:["glass3","smokeGlass","skyGlass","curtain"]});
   if(w.lod==="near"&&q.apron==="blankDrum"){
    for(const [k,h] of [.16,.34].entries()){
     const yu=y+.15-.63-h;if(yu<=w.plinth)continue;
     w.rect("replacementSheetSeam."+j+"."+k,"sheetMetalLap","frame",centre-width*.47,centre+width*.47,yu,yu+.016,.197);
    }
   }
  }
  return n;
 }
 if(i===24){
  // The clearly open southern gable has one narrow window in each
  // residential course, not wrap-around balconies from the template.
  let n=0;
  for(const [r,y] of level.entries())n+=bank(w,{id:"southSingle."+r,centre:w.length*.58,width:.82,centreY:y,height:1.28,panes:1,glass:["skyGlass"]});
  return n;
 }
 const windows=longEast[i];
 if(!windows&&i!==15)return undefined;
 let n=0;
 for(const [k,u] of (windows??[]).entries())for(const [r,y] of level.entries())
  n+=bank(w,{id:"eastRooms."+k+"."+r,centre:u,width:k===1?1.06:1.34,centreY:y,height:1.31,panes:lean?1:2,
    glass:k===1?["curtain","glass3"]:["glass3","smokeGlass"]});
 // The short stair lights sit over the mapped door, below room openings.
 const u=i===11?6.09:i===19?9.57:1.30;
 for(const [r,y] of [4.67,7.30].entries())
  n+=bank(w,{id:"entranceStairLight."+r,centre:u,width:1.20,centreY:y,height:.57,panes:lean?1:2,glass:["smokeGlass","glass3"]});
 if(!lean){
  w.rect("continuousPlinthCap","paintedPlinthEdge","sill",.01,w.length-.01,1.05,1.15,.016);
  for(const [k,y] of [3.51,6.27].entries())w.rect("whitePanelJoint."+k,"plasterJoint","sill",.015,w.length-.015,y,y+.027,.014);
 }
 return n;
}
const facade:HouseReview={
 displayNote:"трёхэтажный корпус",
 description:"Южный дом №7: светлые стены, три этажа с разными закрытыми лоджиями, три исходных входа с лестницами и двускатными навесами. Невысокие люкарны на восточном скате; обратные стороны, закрытые деревьями, не обмерены.",
 unobserved:{family:"plain",bayM:3.35,wall:"chalk",detail:"seamConcrete"},
 fronts:{east:{family:"cocoa-gallery",bayM:4.2,wall:"chalk",detail:"baseGray"},south:{family:"open-balcony",bayM:3.80,wall:"chalk",detail:"sill"}},
 facadeEvidence:"seven public views of the east, south and north exterior; approximate roof fixtures and unobserved west elevation",
 sightings:[
  ...roofModel.stationIds,"1408434111_649042275_23_1691909581","1408433520_649036796_23_1691909560",...northStations,
 ],
 floors:()=>3,streetPlinth:"sill",
 photographedRoof:{"105869863":roofModel},buildObservedWall:observedWall,
};
const identity="kondratovo."+source.group+"."+building.id;
const winding=Math.sign(plan.reduce((q,a,i)=>{const b=plan[(i+1)%plan.length]!;return q+a[0]*b[1]-a[1]*b[0];},0));
const verandaDims:Readonly<Record<string,{deck:number;roofSpan:number;expectU:number}>>={
 "2222369":{deck:.64,roofSpan:2.52,expectU:9.57},
 "2222371":{deck:.55,roofSpan:2.03,expectU:1.30},
 "2222372":{deck:.62,roofSpan:2.37,expectU:6.09},
};
function drawPorches(d:Survey,origin:XZ){
 // Put the facade and appendages in the same source frame. X/Z comes from
 // the archived pin; only the photo-visible deck/canopy proportions are read.
 for(const door of source.doors){
  const suffix=String(door.source[2]),dim=verandaDims[suffix]!;
  const a=plan[door.edge]!,b=plan[(door.edge+1)%plan.length]!,t=normOf(a,b),n:XZ=[winding*t[1],-winding*t[0]];
  const pin=projected(door.point),delta:XZ=[pin[0]-a[0],pin[1]-a[1]],u=axes(delta,t),front=Math.max(.04,axes(delta,n));
  if(Math.abs(u-dim.expectU)>.015)throw Error("Verify SE house 7 photographed approach "+suffix);
  const component=identity+".wall.0."+door.edge+".entry."+suffix,normal:XYZ=[n[0],0,n[1]];
  const P=(along:number,y:number,offset:number):XYZ=>[
   a[0]+t[0]*(u+along)+n[0]*offset-origin[0],y,a[1]+t[1]*(u+along)+n[1]*offset-origin[1],
  ];
  const wall=(key:string,kind:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,z:number)=>
   d.quad(component+"."+key,kind,ink,P(x0,y0,z),P(x1,y0,z),P(x1,y1,z),P(x0,y1,z),normal);
  const root=Math.max(.02,front-.45),walk=front+1.02,deck=dim.deck,roofW=dim.roofSpan*.5;
  wall("reveal","entranceReveal","stone",-.745,.745,deck-.031,deck+2.10,front+.011);
  wall("leaf","entranceDoor","door",-.50,.50,deck+.025,deck+1.995,front+.035);
  if(d.lod!=="far")wall("doorLowerPanel","doorKickPlate","shopCharcoal",-.484,.484,deck+.035,deck+.32,front+.041);
  d.box(component+".landing","entranceLanding","sill",P(0,deck*.5,(root+walk)*.5),t,n,dim.roofSpan-.27,deck,walk-root);
  const courses=d.lod==="far"?2:5,run=d.lod==="far"?1.27:1.29;
  for(let k=0;k<courses;k++){
   const h=deck*(courses-k)/(courses+1),len=run/courses;
   d.box(component+".stair."+k,"entranceStairTread","sill",P(0,h*.5,walk+len*(k+.5)),t,n,dim.roofSpan-.37,h,len+.005);
  }
  const rz0=.009,rz1=front+1.27,y=.03+deck+2.13,h=y+.53;
  // A pair of actual sloping metal roof planes joined on their ridge.
  for(const side of [-1,1]){
   const tag=component+".roofPlane."+side,x=side*roofW;
   const lower=[P(x,y,rz0),P(x,y,rz1),P(0,h,rz1),P(0,h,rz0)] as const;
   d.quad(tag,"porchRoof","terra",...lower,[0,1,0]);
   d.quad(component+".roofFascia."+side,"porchRoofFascia","shopWalnut",
    P(x,y-.07,rz1),lower[1],lower[2],P(0,h-.065,rz1),normal);
  }
  d.tri(component+".hood","porchGable","shopWalnut",P(-roofW,y-.065,rz1-.045),
    P(roofW,y-.065,rz1-.045),P(0,h-.068,rz1-.045),normal);
  for(const side of [-1,1]){
   const u=side*(roofW-.16),v=walk-.13;
   d.box(component+".post."+side,"porchPost","shopWalnut",P(u,(y+deck)*.5,v),t,n,.105,y-deck,.105);
   if(d.lod!=="far"){
    const rr=.035,ii=side*(roofW-.2),lo=deck/(courses+1),top1=deck+.72,top2=lo+.72;
    d.rod(component+".rail."+side,"approachHandrail","zinc",P(ii,top1,walk+.02),P(ii,top2,walk+run-.063),rr,rr,5);
    d.rod(component+".railTopPost."+side,"approachHandrailPost","zinc",P(ii,deck-.005,walk-.08),P(ii,top1,walk+.02),rr,rr,5);
    d.rod(component+".railLowPost."+side,"approachHandrailPost","zinc",P(ii,lo-.005,walk+run-.063),P(ii,top2,walk+run-.063),rr,rr,5);
   }
  }
 }
}
const pitch=(roofModel.ridgeM-roofModel.eaveM)/((a1-a0)*.5);
const hostY=(c:number)=>roofModel.ridgeM-Math.abs(c-ridgeAxis)*pitch;
function drawRoofDetails(d:Survey,origin:XZ){
 const P=(c:number,s:number,y:number):XYZ=>[c*SIDE[0]+s*ALONG[0]-origin[0],y,c*SIDE[1]+s*ALONG[1]-origin[1]];
 const face:XYZ=[SIDE[0],0,SIDE[1]],front=a0+(a1-a0)*.79;
 const lo=hostY(front)-.014;
 // The photo-visible zinc eave is a continuous strip outside the little
 // source wall returns. Its south bargeboards wrap the actual gable slopes.
 // Neither part changes the archived ground outline or ridge height.
 const sd=axes(plan[24]!,ALONG),sn=axes(plan[6]!,ALONG),south=sd-.29,east=a1+.28;
 const lip=(c:number)=>hostY(c)+(Math.abs(c-ridgeAxis)>.04?.010:0);
 d.quad(identity+".eastEave","projectingMetalEave","fadedZincRoof",P(a1-.90,south,lip(a1-.90)),P(east,south,lip(east)),
  P(east,sn,lip(east)),P(a1-.90,sn,lip(a1-.90)),[0,1,0]);
 d.quad(identity+".eastDrip","metalRainEdge","shopCharcoal",P(east,south,lip(east)-.145),P(east,sn,lip(east)-.145),
  P(east,sn,lip(east)),P(east,south,lip(east)),face);
 for(const [j,end] of [a0,east].entries()){
  const rim:XYZ=[-ALONG[0],0,-ALONG[1]];
  d.quad(identity+".southBargeboard."+j,"projectingGableEave","fadedZincRoof",P(ridgeAxis,south,lip(ridgeAxis)),
   P(end,south,lip(end)),P(end,sd,lip(end)),P(ridgeAxis,sd,lip(ridgeAxis)),[0,1,0]);
  d.quad(identity+".southDrip."+j,"gableFascia","shopCharcoal",P(ridgeAxis,south,lip(ridgeAxis)-.155),
   P(end,south,lip(end)-.155),P(end,south,lip(end)),P(ridgeAxis,south,lip(ridgeAxis)),rim);
 }


 // North-end panels attach to the same gable plane, using the surveyed
 // span at edge 6 rather than the wider balcony footprint. Both halves
 // terminate on the real roof ridge, with a folded dark verge and soffit.
 const northKey=identity+".northGable",northFace:XYZ=[ALONG[0],0,ALONG[1]];
 const westSpan=axes(plan[6]!,SIDE),eastSpan=axes(plan[7]!,SIDE),north=sn+.26,eave=roofModel.eaveM;
 for(const [j,end] of [westSpan,eastSpan].entries()){
  const verge=end+(j===0?-.12:.12),cap=hostY(verge),peak=roofModel.ridgeM;
  d.quad(northKey+".steelVerge."+j,"projectingGableEave","fadedZincRoof",
   P(ridgeAxis,sn-.008,peak),P(verge,sn-.008,cap),P(verge,north,cap),P(ridgeAxis,north,peak),[0,1,0]);
  d.quad(northKey+".soffit."+j,"gableVergeSoffit","shopCharcoal",
   P(ridgeAxis,sn-.006,peak-.085),P(verge,sn-.006,cap-.085),P(verge,north,cap-.085),P(ridgeAxis,north,peak-.085),[0,-1,0]);
  d.quad(northKey+".fascia."+j,"gableFascia","shopCharcoal",
   P(ridgeAxis,north,peak-.117),P(verge,north,cap-.117),P(verge,north,cap),P(ridgeAxis,north,peak),northFace);
  d.quad(northKey+".sheet."+j,"gableSheetCladding","sevenNorthGableSheet",
   P(ridgeAxis,sn+.013,eave-.013),P(end,sn+.013,eave-.013),P(end,sn+.013,hostY(end)),P(ridgeAxis,sn+.013,peak),northFace);
 }
 if(d.lod!=="far"){
  for(let i=1;i<=((d.lod==="near")?27:13);i++){
   const u=westSpan+(eastSpan-westSpan)*i/((d.lod==="near")?28:14),t=hostY(u)-.035;
   if(t<eave+.08)continue;
   d.quad(northKey+".fold."+i,"gableSheetFold","fadedZincRoof",
    P(u,sn+.025,eave),P(u+.013,sn+.025,eave),P(u+.013,sn+.025,t),P(u,sn+.025,t),northFace);
  }
 }
 const grille=(key:string,kind:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,z:number)=>
  d.quad(northKey+"."+key,kind,ink,P(x0,sn+z,y0),P(x1,sn+z,y0),P(x1,sn+z,y1),P(x0,sn+z,y1),northFace);
 const c=ridgeAxis-.21,loV=10.72,hiV=11.26;
 grille("atticVentCasing","atticVentFrame","baseGray",c-.27,c+.27,loV-.033,hiV+.038,.046);
 grille("atticVent","atticVent","shopCharcoal",c-.21,c+.21,loV,hiV,.055);
 if(d.lod==="near"){
  for(const [i,t] of [.22,.43,.65,.84].entries()){
   const y=loV+(hiV-loV)*t;
   grille("atticSlat."+i,"atticVentSlat","fadedZincRoof",c-.19,c+.19,y,y+.018,.062);
  }
  grille("atticDivider","atticVentFrame","fadedZincRoof",c-.016,c+.016,loV,hiV,.064);
 }

 for(const [i,t] of [.285,.611,.904].entries()){
  const run=s0+(s1-s0)*t,half=[.74,.65,.58][i]!,rise=[.95,.89,.83][i]!,eave=lo+rise*.53;
  const eaveBack=front-(eave-lo)/pitch,peakBack=front-rise/pitch,cap=lo+rise;
  const key=identity+".dormer."+i;
  // All sides are intersected with the parent sheet. No suspended houselets
  // and no second flat roof are created underneath these three silhouettes.
  d.quad(key+".upright","dormerWalls","chalk",P(front,run-half,lo),P(front,run+half,lo),
   P(front,run+half,eave),P(front,run-half,eave),face);
  d.tri(key+".point","triangularDormerPediment","chalk",P(front,run-half,eave),P(front,run+half,eave),P(front,run,cap),face);
  for(const s of [-1,1]){
   const verge=run+s*half;
   d.tri(key+".side."+s,"dormerCheek","baseGray",P(front,verge,lo),P(front,verge,eave),
    P(eaveBack,verge,hostY(eaveBack)-.012),[ALONG[0]*s,0,ALONG[1]*s]);
   d.quad(key+".roof."+s,"dormerRoof","fadedZincRoof",P(front+.055,verge,eave+.021),P(eaveBack,verge,eave+.017),
    P(peakBack,run,cap+.018),P(front+.055,run,cap+.021),[0,1,0]);
  }
  const panes=d.lod==="far"?1:2;
  for(let j=0;j<panes;j++){
   const u=run-half*.61+j*(half*1.22)/panes+.039,v=run-half*.61+(j+1)*(half*1.22)/panes-.039;
   d.quad(key+".glazing."+j,"dormerWindow","smokeGlass",P(front+.011,u,lo+.115),P(front+.011,v,lo+.115),
    P(front+.011,v,eave-.07),P(front+.011,u,eave-.07),face);
  }
 }
 // One distinct broad light stack appears south of the first dormer from
 // both sides above the eave. Nothing internal is implied by the mass.
 const chimneyAcross=a0+(a1-a0)*.64,chimneyAlong=s0+(s1-s0)*.203;
 const base=hostY(chimneyAcross)-.16,top=base+.71;
 d.box(identity+".lightStack","closedRoofVent","chalk",P(chimneyAcross,chimneyAlong,(base+top)*.5),ALONG,SIDE,.72,top-base,.68);
 if(d.lod!=="far")d.box(identity+".lightStack.cap","galvanizedVentCap","sill",P(chimneyAcross,chimneyAlong,top-.026),ALONG,SIDE,.79,.055,.73);
}
const ordinary=surveyedHouse(source,facade);
const noDoorDuplication={...source,doors:[]};
function place(d:Survey,mode:StudyHeightMode="panorama",centered=false){
 if(mode==="archive")return drawSurveyedHouse(d,source,facade,centered,mode);
 const facts=drawSurveyedHouse(d,noDoorDuplication,facade,centered,mode);
 const origin:XZ=centered?midpoint:[0,0];
 drawPorches(d,origin);
 drawRoofDetails(d,origin);
 return {...facts,anchoredDoors:source.doors.length,sourceDoorAnchors:source.doors.length};
}
export const houseSevenEdge={
 place,
 card:{...ordinary.card,build:(v:GalleryValues)=>{
  const mode=v.heightMode==="archive"?"archive":"panorama",lod:LOD=v.lod==="far"?"far":v.lod==="mid"?"mid":"near";
  if(mode==="archive")return ordinary.card.build(v);
  const d=new Survey(lod),facts=place(d,mode,true);
  return d.model({...facts,sourceGroup:source.group,sourceOwner:source.ownerTile,address:source.number,
    facadeEvidence:facade.facadeEvidence!,elevationEvidence:"visible relative roof profile; elevation estimated"});
 }},
};
