import source from "./g4804172896.json";
import {observedFrontage,type FrontWall,type VerifiedSource} from "../../../construction/observed-frontage";

const NUMBER_OF_DISPLAY_ROWS=15;
const STEP=2.91;
const START=3.56;
const ENTRY_SOURCE=[723.5605956426207,842.7822912913888] as const;
const ring=source.parts[0]!.polys[0]!.rings[0]!;
const a=ring[1]!,b=ring[2]!,dx=(b[0]!-a[0]!)/100,dz=(b[1]!-a[1]!)/100,L=Math.hypot(dx,dz);
const entryU=((ENTRY_SOURCE[0]-a[0]!/100)*dx+(ENTRY_SOURCE[1]-a[1]!/100)*dz)/L;
export const vodoprovodnayaTowerEntry=Object.freeze({
 sourceId:"665702",sourceRow:469,sourceTile:"15/21491/9901",sourcePoint:ENTRY_SOURCE,edge:1,projectedWallM:entryU,
 note:"Mapped public approach aligns with the visible glass leaf; no inferred opening on unseen returns.",
});
const witness=[
 "1408480974_648911995_23_1758790504","1408482721_648914421_23_1758790510",
 "1408479065_648909401_23_1758790497","1408485269_648915522_23_1758790372",
] as const;

function returnSide(w:FrontWall){
 const l=w.length;
 // White return framed by terracotta sidework. These are dark paired sashes,
 // not separate open balconies. No hidden rear entrance copied from the road.
 w.wall("terracottaCorner","cladding","storeOrange",.015,l*.185,3.55,47.87,.021);
 w.wall("orangeStripe","cladding","storeOrange",l*.553,l*.628,3.55,47.87,.023);
 w.wall("charcoalSocle","paintedConcrete","black",.016,l-.018,.18,3.46,.024);
 for(let i=0;i<NUMBER_OF_DISPLAY_ROWS;i++){
  const y=START+i*STEP+.56;
  for(const [j,[lo,hi]] of [[.244,.407],[.445,.555],[.687,.889]].entries()){
   const x0=lo!*l,x1=hi!*l;
   w.wall("returnBorder"+i+"."+j,"windowFrame","baseGray",x0-.075,x1+.075,y-.055,y+1.24,.037);
   w.wall("returnGlass"+i+"."+j,"windowGlazing",i%4===2?"glass":"glass2",x0,x1,y,y+1.175,.041);
   if(w.lod==="near")for(let k=1;k<3;k++){
    const u=x0+(x1-x0)*k/3;
    w.wall("returnMullion"+i+"."+j+"."+k,"windowMullion","black",u-.023,u+.023,y,y+1.176,.059);
   }
  }
 }
}
function mainElevation(w:FrontWall){
 const l=w.length;
 const orangeLeft=l*.213,orangeRight=l*.904,bankA=l*.273,bankB=l*.785;
 w.wall("terracottaField","continuousCladding","storeOrange",orangeLeft,orangeRight,3.51,47.80,.025);
 w.wall("blackGroundBase","darkGroundLevel","black",.012,l-.016,.055,.34,.031);
 w.wall("darkHeadStrip","darkGroundLevel","black",l*.222,l*.875,3.02,3.58,.033);
 w.wall("solidOrangePier","panelJoint","terra",l*.827,l*.892,3.57,47.84,.028);
 for(let f=0;f<NUMBER_OF_DISPLAY_ROWS;f++){
  const y=START+f*STEP;
  w.wall("terracottaApron"+f,"balconySpandrel","storeOrange",bankA,bankB,y+.125,y+1.31,.064);
  w.wall("continuousBalconyFrame"+f,"balconyFrame","black",bankA,bankB,y+1.28,y+2.67,.074);
  // One connected dark band keeps the photo silhouette at distance.
  w.wall("continuousBalconyGlass"+f,"balconyGlass","glass2",bankA+.06,bankB-.06,y+1.37,y+2.545,.092);
  w.wall("continuousSlab"+f,"balconySlab","black",bankA-.045,bankB+.048,y+.02,y+.136,.099);
  for(const [key,lo,hi] of [["leftA",.044,.099],["leftB",.131,.176],["right",.916,.968]] as const){
   const q=lo*l,t=hi*l;
   w.wall(key+"OrangeReveal"+f,"paintedJamb","storeOrange",t,t+.20,y+.55,y+2.18,.027);
   w.wall(key+"Window"+f,"windowGlazing","glass2",q,t,y+.71,y+2.13,.052);
   if(w.lod==="near")w.wall(key+"Mullion"+f,"windowMullion","black",(q+t)/2-.024,(q+t)/2+.024,y+.71,y+2.14,.067);
  }
  if(w.lod!=="far")for(let j=1;j<6;j++){
   const u=bankA+(bankB-bankA)*j/6;
   w.wall("loggiaStructuralPost"+f+"."+j,"balconyFrame","black",u-.074,u+.074,y+.08,y+2.67,.105);
   if(w.lod==="near"){
    const q=u-(bankB-bankA)/12;
    w.wall("thinPaneMullion"+f+"."+j,"windowMullion","black",q-.022,q+.022,y+1.39,y+2.54,.109);
   }
  }
 }
 // The dated views show a low glazed gallery with pale columns, not private
 // entrances cut in every pane. 665702 is the single mapped visible entrance.
 const e=entryU;
 w.wall("glazedGroundPanel","publicFrontageGlazing","glass2",l*.245,l*.865,.37,2.95,.072);
 for(const [i,lateral] of [.257,.344,.459,.535,.707,.823,.866].entries()){
  const x=l*lateral;
  w.wall("whiteGroundMullion"+i,"whiteGroundColumn","frame",x-.095,x+.095,.36,2.99,.092);
 }
 w.wall("mappedEntrance665702Backing","mappedExteriorDoor","black",e-.74,e+.74,.31,2.72,.126);
 w.wall("mappedEntrance665702Glass","mappedExteriorDoorGlass","glass",e-.635,e+.635,.43,2.57,.137);
 w.wall("mappedEntrance665702Joint","mappedExteriorDoorFrame","black",e-.035,e+.035,.32,2.72,.146);
 w.solid("lowEntryThreshold","visibleExteriorThreshold","baseGray",e,.153,2.42,.303,.61);
 if(w.lod==="near"){
  w.wall("mappedEntrancePull","visibleDoorPull","zinc",e-.19,e-.13,1.10,1.29,.155);
  w.wall("mappedEntranceTransom","visibleDoorTransom","black",e-.69,e+.69,2.10,2.15,.152);
  w.strut("entryLowRail", "zinc",e-.81,.94,e+.77,.94,.018,.382);
  for(const u of [e-.80,e+.75])w.strut("entryRailSupport"+u,"zinc",u,.31,u,.94,.019,.382);
 }
}
export const vodoprovodnayaTowerFrontage=observedFrontage({...source,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:"4804172896"} as unknown as VerifiedSource,{
 heading:"Кондратово · башня на Водопроводной",category:"Дома",
 description:"Оранжевое поле и застеклённые линии лоджий по четырём публичным ракурсам. Один вход опирается на точку MapToGame. Невидимый фасад не достраивается.",
 witnesses:witness,mainInk:"chalk",base:"black",roof:"roof",partNamespace:"archiveSouthwestTower",
 draw(w,mode){
  if(mode==="archive")return;
  // Preserve the original footprint steps rather than making one long panel
  // which bridges over the real wall changes.
  if(w.edge===1)mainElevation(w);
  else if(w.edge===5)returnSide(w);
  else if([0,2,3,4,7,9,13,16].includes(w.edge)){
   w.wall("shortObservedReturn","cornerCladding",w.edge===4?"storeOrange":"chalk",.010,w.length-.010,3.55,47.82,.016);
   w.wall("shortDarkBase","darkGroundLevel","black",.010,w.length-.010,.12,3.39,.018);
  }
  if([1,5,0,4].includes(w.edge))w.wall("simpleRoofCoping","roofCoping","baseGray",.010,w.length-.010,47.68,48,.036);
 },
});
