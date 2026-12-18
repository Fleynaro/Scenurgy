import source from "./three-continuous-east.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
import type {Ink} from "../../../../../construction/observed-model";

const levels=[2.27,5.02,7.77,10.48,13.16] as const;
const landings=[4.10,6.83,9.52,12.25] as const;
const joints=[3.51,6.25,8.98,11.67] as const;
const northApartments:Readonly<Partial<Record<number,{windows:readonly number[];landing:number;piers:readonly number[]}>>>={
  // Distances from the start of the corresponding unchanged source edge.
  // Read along the fascia in each direction; consistent positions checked
  // against the front corners and the mapped stair entrances, not pixel yaw alone.
  31:{windows:[1.86,4.87,10.92],landing:7.96,piers:[.30,3.43,6.30,9.20]},
  35:{windows:[1.52,6.32,7.88],landing:4.14,piers:[2.85,5.25]},
  39:{windows:[1.41,6.23,7.85],landing:4.14,piers:[2.82,5.29]},
  43:{windows:[1.68,6.86,8.36],landing:4.77,piers:[2.94,5.88]},
  2:{windows:[1.63,6.23,7.77],landing:4.49,piers:[2.96,5.77]},
  6:{windows:[1.61,6.46,9.75],landing:4.14,piers:[2.93,5.55,8.04,11.04]},
};
type GalleryLevel={apron:Ink;surround:Ink;panes:number;glass?:readonly Ink[];width:number};
const white=(width:number,panes:number):GalleryLevel=>({apron:"blankDrum",surround:"frame",panes,width});
const gray=(width:number,panes:number):GalleryLevel=>({apron:"baseGray",surround:"zinc",panes,width,glass:["skyGlass","glass2"]});
const dark=(width:number,panes:number):GalleryLevel=>({apron:"shutterBuff",surround:"shopWalnut",panes,width,glass:["smokeGlass","glass2","curtain"]});
const galleryFaces:Readonly<Partial<Record<number,readonly GalleryLevel[]>>>={
  // Five interrupted groups on the north side, located on source bays. A
  // dark enclosure or an olive sheet on a particular level breaks the white.
  33:[gray(4.93,6),white(5.36,8),white(5.42,8),dark(5.31,7),gray(5.29,6)],
  37:[white(4.90,6),gray(5.05,6),white(5.19,7),white(5.38,8),dark(5.23,6)],
  41:[gray(5.13,7),white(5.52,7),white(5.53,8),dark(5.22,7),white(5.40,8)],
  45:[gray(3.43,4),white(3.64,6),white(3.72,6),gray(3.56,5),dark(3.66,6)],
  4:[gray(5.02,7),white(5.47,8),white(5.43,8),gray(5.39,7),{...white(5.35,7),apron:"kondratovoThreeWeatheredGreen"}],
  // South stepped bank is visible in both southeastern photographs; the
  // other lower openings behind the tree line remain neutral on this pass.
  27:[white(2.64,4),white(2.78,4),gray(2.80,5),white(2.77,4),white(2.70,4)],
};
const eastEnd=[
  white(8.15,10),white(8.35,10),
  {...dark(8.34,8),glass:["smokeGlass","glass3","glass2","curtain"]},
  dark(8.30,8),white(8.22,10),
] as const;
const westEnd=[white(5.60,8),white(5.61,7),dark(5.60,7),dark(5.59,6),gray(5.58,7)] as const;

function panelJoints(w:ReviewedWall,piers:readonly number[]){
  // Hairlines in the large precast panels, not brick-sized coloured strips.
  if(w.lod==="far")return;
  for(const [i,y] of joints.entries())w.rect("precastCourse."+i,"precastPanelJoint","sill",.018,w.length-.018,y,y+.036,.018);
  for(const [i,x] of piers.entries())
    w.rect("precastPier."+i,"precastPanelJoint","sill",x-.024,x+.024,w.plinth,w.h-.13,.018);
}
function plinth(w:ReviewedWall,ink:Ink){
  w.rect("paintedFoundation","paintedPlinth",ink,.008,w.length-.008,.018,w.plinth-.013,.012);
}
function apartmentPairs(w:ReviewedWall,centres:readonly number[]):number{
  let built=0;
  for(const [i,u] of centres.entries())for(const [j,y] of levels.entries())
    built+=bank(w,{id:"roomPair."+i+"."+j,centre:u,width:i%3===2?1.31:1.48,centreY:y,height:1.33,panes:w.lod==="far"?1:2,
      glass:(i+j)%3===1?["skyGlass","glass2"]:["glass3","curtain","glass2"]});
  return built;
}
function gallery(w:ReviewedWall,key:string,course:readonly GalleryLevel[],centre:number,projection:number):number{
  let n=0;
  for(const [i,y] of levels.entries()){
    const s=course[i]!;
    n+=bank(w,{id:key+"."+i,centre,width:s.width,centreY:y+.09,height:1.42,depth:projection,panes:s.panes,
      apron:s.apron,surround:s.surround,lowerPanelH:i===0?.52:.64,...(s.glass?{glass:s.glass}:{})});
    if(w.lod==="near"&&s.apron==="blankDrum"){
      // A restrained pair of ridges represents the visible replacement
      // corrugated sheet. Its near-only thickness is not a silhouette change.
      const u0=Math.max(.037,centre-s.width/2+.065),u1=Math.min(w.length-.037,centre+s.width/2-.065);
      const base=y+.09-.71;
      for(const [j,d] of [.23,.40].entries())
        if(base-d>w.plinth)w.rect(key+"."+i+".corrugation."+j,"corrugatedApron","frame",u0,u1,base-d,base-d+.018,projection+.016);
    }
  }
  return n;
}
function frontage(w:ReviewedWall):number|undefined{
  const i=w.edgeIndex,green="kondratovoThreeWeatheredGreen";
  if(i===30||i===9){
    // Full-height enclosed galleries at opposite ends, both independently
    // fitted to the measured wall spans. The stepped other end is distinct.
    plinth(w,green);
    const east=i===30,centre=east?5.20:3.01,bw=east?8.47:5.83;
    panelJoints(w,east?[.39,9.81]:[]);
    if(w.lod==="far")field(w,east?"eastStackBack":"westStackBack","pavement",centre-bw/2,centre+bw/2,1.31,14.12,.042);
    else w.box(east?"eastStackBack":"westStackBack","continuousLoggiaStack","panelConcrete",centre,7.74,bw,12.82,.31);
    return gallery(w,east?"gableLoggia":"westLoggia",east?eastEnd:westEnd,centre,east?.68:.62);
  }
  if(i>=7&&i<=11){plinth(w,green);panelJoints(w,[]);return 0;}
  const north=northApartments[i];
  if(north){
    plinth(w,"chalk");panelJoints(w,north.piers);
    let n=apartmentPairs(w,north.windows);
    for(const [j,y] of landings.entries())n+=bank(w,{id:"shortStairLight."+j,centre:north.landing,width:.92,
      centreY:y,height:.55,panes:2,glass:["skyGlass","glass2"]});
    if(w.lod!=="far"&&(i===31||i===6)){
      // Two visible masonry cheeks contain the existing mapped entrance;
      // existing source leaf/canopy is emitted once by the owner builder.
      for(const [j,side] of [-1,1].entries())
        w.box("entryCheek."+j,"masonryEntryCheek","panelConcrete",north.landing+side*.88,1.28,.18,2.56,.47);
      w.rect("entryFascia","metalEntranceFascia","shopCharcoal",north.landing-.85,north.landing+.85,2.48,2.53,.39);
    }
    return n;
  }
  const bankFaces=galleryFaces[i];
  if(bankFaces){
    plinth(w,i===27?green:"chalk");panelJoints(w,[]);
    const centre=w.length*.5;
    return gallery(w,i===27?"southSteppedLoggia":"northCourtLoggia",bankFaces,centre,i===27?.61:.79);
  }
  // The clearly open southeast facade is an apartment-window run, not the
  // dark warm brick used as a fallback. Only major visible panels are located
  // here; the trees do not support claiming an exact pattern farther west.
  if(i===29||i===25||i===12||i===21){
    plinth(w,green);panelJoints(w,i===29?[5.40,10.29,15.72,20.33]:[]);
    if(i===29)return apartmentPairs(w,[2.16,4.90,7.58,10.24,13.20,16.26,19.28,22.37]);
    if(i===25)return apartmentPairs(w,[1.65,4.23]);
    // Source wall and confirmed continuous plinth only; default bedrooms are
    // explicitly illustrative where branches obscure their exact layout.
    return w.lod==="far"?0:undefined;
  }
  return undefined;
}
const panel={family:"plain",wall:"panelConcrete",detail:"sill",bayM:3.44} as const;
const design:HouseReview={
  displayNote:"длинный корпус",
  description:"Дом №3: серо-оливковые панели, крупные закрытые лоджии двух торцов, отдельные выступающие банки и короткие лестничные фрамуги вдоль северного проезда. Южный зелёный цоколь и светлый панельный фасад видны с двух точек; закрытые деревьями пролёты оставлены условными. Шесть входов и 15-метровая высота — из исходной геометрии.",
  unobserved:panel,
  fronts:{north:panel,east:panel,south:panel,west:panel},
  sightings:[
    "1408431391_649025984_23_1691909208","1408444317_649020606_23_1759224366",
    "1408441329_649020741_23_1759224360","1408441973_649018967_23_1691909331",
    "1408432053_649019977_23_1759224340","1408429058_649019842_23_1759224332",
    "1408440989_649023963_23_1691909366","1408440786_649026276_23_1691909372",
  ],
  streetPlinth:"baseGray",buildObservedWall:frontage,
};
export const houseThreeContinuousEast=surveyedHouse(source,design);
