import source from "./shop-three-a-green.json";
import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import {publicShop,fascia,showcase,shelter} from "../../../construction/public-shop";
import {bank,field} from "../../../construction/registered-openings";
import type {Ink} from "../../../../../construction/observed-model";

/** Keep the former Archive appearance at the nominated 3 m source height.
 * The distinct wall sections below only refine the photographed view. */
function archiveFront(w:ReviewedWall):number|undefined{
 const e=w.edgeIndex,L=w.length;
 if(e===26){
   field(w,"westOfEntrancePanels","baseGray",0,L,w.plinth,w.h-.28);
   fascia(w,"shortGreyShopTrim","baseGray",0,L,.31);
   shelter(w,"deepParcelCanopy",L*.72,L*.54,1.21,"stone");
   return showcase(w,"deepShadowFrame",L*.68,L*.40,3,"black");
 }
 if(e===28||e===0||e===2){
   field(w,"slateShopPanels","panelConcrete",0,L,w.plinth,w.h-.31,.028);
   fascia(w,"greenPublicBand","storefrontGreen",0,L,.47);
   if(e===28){
     let n=0;
     const bays=[[.18,2.86],[.47,2.72],[.80,3.42]] as const;
     for(const [i,[u,k]] of bays.entries())n+=showcase(w,"greenBandDisplay."+i,u*L,k,i===2?5:3,"baseGray");
     for(const [i,u] of [.25,.67].entries())
       field(w,"wideBlankPier."+i,"baseGray",L*u,L*u+.86,w.plinth,w.h-.56,.061);
     return n;
   }
   return 0;
 }
 if([11,12,13,14].includes(e)){
   field(w,"serviceMasonry","baseGray",0,L,w.plinth,w.h-.09);
   fascia(w,"sheetRoofCoping","pavement",0,L,.16);
   return e===12?bank(w,{id:"highGlassOnly",centre:L*.67,width:1.31,centreY:2.27,height:.64,panes:2}):0;
 }
 return 0;
}
function siding(w:ReviewedWall){
 // Cold grey metal panels on the exposed shop face, not the sandy brick
 // used by the adjacent blocks. Leave the far/rear wall unchanged.
 w.rect("urbanGreyFacing","foldedMetalFacing","baseGray",.006,w.length-.006,.10,w.h-.032,.015);
}
function canopy(w:ReviewedWall,key:string,finish:Ink,left:number,right:number,reach:number){
 const a=Math.max(.012,left),b=Math.min(right,w.length-.012);
 if(b-a<.25)return;
 const mid=(a+b)*.5,h=w.h;
 if(w.lod==="far")w.rect(key,"metalFascia",finish,a,b,h-.63,h-.045,.062);
 else {
  w.box(key,"projectingMetalFascia",finish,mid,h-.31,b-a,.53,reach);
  w.box(key+".soffit","metalUnderside","shopCharcoal",mid,h-.666,b-a,.246,reach-.024);
 }
}
function supports(w:ReviewedWall,key:string,centres:readonly number[],width:number,reach:number,ink:Ink){
 for(const [i,u] of centres.entries()){
  const high=w.h-.705;
  const span=Math.min(width,2*u-.009,2*(w.length-u)-.009);
  if(w.lod==="far")w.rect(key+"."+i,"paintedSupport",ink,u-span/2,u+span/2,0,high,.069);
  else w.box(key+"."+i,"paintedCanopyPost",ink,u,high/2,span,high,reach);
 }
}
function closedShutter(w:ReviewedWall){
 // Broad opaque roll-up door, not a glass bay, held behind its two structural
 // posts. Its material and laps never imply a navigable or unlocked opening.
 w.rect("shutterMasonryLip","metalOpeningSurround","shopCharcoal",.56,3.77,.16,3.47,.038);
 w.rect("closedRollup","opaqueMetalRollup","fadedZincRoof",.66,3.67,.20,3.35,.055);
 if(w.lod==="near")for(let j=0;j<20;j++){
  const y=.28+j*.144;
  w.rect("rollupLap."+j,"horizontalMetalLap","stone",.68,3.65,y,y+.018,.062);
 }
 else if(w.lod==="mid")for(let j=0;j<8;j++){
  const y=.36+j*.343;
  w.rect("rollupLap."+j,"horizontalMetalLap","stone",.68,3.65,y,y+.022,.062);
 }
}
/** Tall static shop glazing unlike apartment openings: do not clip its
 * lower edge to the generic 1 m plinth. This does not emit any entry anchor. */
function retailGlass(w:ReviewedWall,key:string,centre:number,width:number,panes:number){
 const lo=centre-width*.5,hi=centre+width*.5,foot=.16,head=3.10,bars=w.lod==="far"?1:panes;
 w.rect(key+".frame","retailGlazedFrame","zinc",lo,hi,foot,head,.045);
 for(let i=0;i<bars;i++){
  const a=lo+width*i/bars,b=lo+width*(i+1)/bars;
  w.rect(key+".pane."+i,"tallShopGlazing",i%2?"glass2":"smokeGlass",a+.035,b-.035,foot+.06,head-.07,.059);
 }
 if(w.lod!=="far")w.rect(key+".transom","retailWindowTransom","zinc",lo+.02,hi-.02,2.52,2.568,.083);
 return 1;
}
function photographedFront(w:ReviewedWall):number|undefined{
 const e=w.edgeIndex,L=w.length;
 if(e===26){
  siding(w);
  canopy(w,"eastPorticoBand","storefrontGreen",.08,L,.74);
  w.rect("eastDarkAlcove","shadowedMetalBay","shopCharcoal",.25,4.12,.15,3.71,.031);
  w.rect("eastWindowShadow","shadowedMetalBay","shopCharcoal",4.55,L-.15,.15,3.71,.032);
  supports(w,"eastPorticoUpright",[.30,4.39,8.50],.49,.62,"baseGray");
  // Only the two large dark sections are read this way. Preserve a small
  // separately framed light visible in the second screened bay.
  return bank(w,{id:"eastFixedLight",centre:6.80,width:1.74,centreY:1.94,height:1.27,panes:3,
    surround:"door",glass:["smokeGlass","glass2"]});
 }
 if(e===27){
  siding(w);
  canopy(w,"shortShadowedReturn","door",.026,L-.026,.39);
  return 0;
 }
 if(e===28){
  siding(w);
  canopy(w,"greenPublicBand","storefrontGreen",.012,14.18,.43);
  canopy(w,"paleVestibuleTransition","blankDrum",14.18,L-.012,.58);
  supports(w,"frontPiers",[.24,4.24,6.83],.42,.34,"baseGray");
  closedShutter(w);
  w.rect("closedNarrowPanel","opaqueMetalLeaf","sill",5.30,6.34,.12,2.68,.041);
  w.rect("windowReveal","metalFrameBacking","door",8.37,12.41,1.09,2.82,.031);
  const lights=bank(w,{id:"greenBandDisplay.0",centre:10.35,width:3.68,centreY:1.99,height:1.44,panes:4,
    surround:"frame",glass:["glass","smokeGlass","glass3","glass2"]});
  if(w.lod!=="far")w.box("longWindowSill","metalWindowSill","zinc",10.35,1.245,3.83,.08,.19);
  // A fixed partly glazed end lies at the transition before the projecting,
  // pale face of the doorway surround. These are only renderable planes.
  const transition=retailGlass(w,"transitionDarkGlass",14.78,1.36,2);
  return lights+transition;
 }
 if(e===0){
  siding(w);
  canopy(w,"paleVestibuleFascia","blankDrum",.014,L-.014,.66);
  w.rect("paleVestibuleBack","vestibuleBacking","shopCharcoal",.09,L-.09,.16,3.71,.029);
  supports(w,"paleVestibuleUpright",[.23,L-.23],.35,.56,"zinc");
  return retailGlass(w,"paleVestibuleGlazing",L*.51,L*.72,3);
 }
 return archiveFront(w);
}
function frontage(w:ReviewedWall,mode:StudyHeightMode):number|undefined{
 return mode==="panorama"?photographedFront(w):archiveFront(w);
}
const near="1408436055_649011433_23_1759224116",oblique="1408439157_649011657_23_1759224109";
export const shopThreeAGreen=publicShop(source,"магазин 3А с зелёной полосой",{
 description:"Тёмно-серый торговый корпус с глубокой зелёной полосой, отдельной рольставней и светлым тамбуром. Уличный профиль около 4,5 м по двум панорамам; Archive сохраняет 3 м и все исходные контуры. Тыльные стороны не уточнялись.",
 unobserved:{family:"plain",wall:"baseGray",detail:"pavement",bayM:6.0},fronts:{},floors:()=>1,
 sightings:[near,"1408429058_649019842_23_1759224332","1408432894_649011219_23_1759224121",oblique],
 calibratedFlat:{"105879489":{
  evidence:"multi-panorama-silhouette",sourceHeightM:3,visualHeightM:4.5,workingRangeM:[4.25,4.95],
  compared:[{station:near,roofM:4.50},{station:oblique,roofM:4.68}],
 }},
 flatRoofPigments:{"105879489":"pavement"},streetPlinth:"stone",buildObservedWall:frontage,
});
