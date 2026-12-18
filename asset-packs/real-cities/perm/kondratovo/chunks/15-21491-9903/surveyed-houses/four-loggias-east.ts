import source from "./four-loggias-east.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
import type {Ink} from "../../../../../construction/observed-model";

const levels=[2.19,4.94,7.69,10.43,13.12] as const;
const stairLevels=[4.06,6.80,9.52,12.23] as const;
const joints=[3.50,6.22,8.94,11.68] as const;
const panel="kondratovoFourSand" as const;
type Glazing={finish:Ink,frame:Ink,panes:number,open?:boolean};
const pvc=(panes:number):Glazing=>({finish:"blankDrum",frame:"frame",panes});
const brown=(finish:Ink,panes:number):Glazing=>({finish,frame:"shopWalnut",panes});
const gray=(panes:number):Glazing=>({finish:"baseGray",frame:"zinc",panes});
const open=(ink:Ink):Glazing=>({finish:ink,frame:"shopWalnut",panes:2,open:true});
type Stack={key:string,centre:number,width:number,proud:number,rows:readonly (Glazing|null)[]};

// Edge 1 is measured from the NE end. The SE and NE pictures agree, after
// registering both end walls, on a dark-red group at ~18.5 m and a smaller
// mixed enclosure at ~40.5 m, not a row of eight identical projections.
const streetStacks:readonly Stack[]=[
 {key:"eastRed",centre:18.47,width:2.86,proud:.70,rows:[null,brown("terra",5),open("salmonPanel"),brown("shutterBuff",5),brown("terra",6)]},
 {key:"eastLight",centre:40.58,width:3.06,proud:.69,rows:[null,brown("salmonPanel",5),pvc(6),brown("shutterBuff",5),pvc(7)]},
];
const westStacks:readonly Stack[]=[
 {key:"westSouth",centre:14.42,width:5.74,proud:.80,rows:[null,pvc(8),brown("salmonPanel",7),pvc(8),pvc(8)]},
 {key:"westMiddle",centre:29.77,width:5.46,proud:.76,rows:[null,pvc(7),gray(8),pvc(8),brown("shutterBuff",7)]},
 {key:"westNorth",centre:44.64,width:5.70,proud:.83,rows:[null,pvc(8),open("salmonPanel"),pvc(9),brown("baseGray",8)]},
];
const eastWindows=[1.54,4.07,6.71,9.29,11.93,14.72,21.14,24.08,27.28,30.23,33.47,36.53,43.97,46.66,49.73,52.77,55.84,58.68] as const;
const westWindows=[1.9,4.5,9.01,10.67,18.62,20.23,24.98,33.57,35.41,40.15,48.63,50.28,55.23,58.57] as const;
const mappedWestStairs=[6.696,22.618,37.631,52.605] as const;
const endStacks={
 north:{key:"north",centre:8.25,width:6.40,proud:.63,rows:[brown("terra",8),pvc(8),brown("salmonPanel",7),gray(7),brown("terra",7)]},
 south:{key:"south",centre:4.59,width:5.88,proud:.62,rows:[brown("salmonPanel",7),pvc(7),brown("terra",7),pvc(7),gray(7)]},
} as const satisfies Record<string,Stack>;

function jointsOn(w:ReviewedWall,vertical:readonly number[]){
 if(w.lod==="far")return;
 // Broad precast modules with thin light repair joints between panels; no
 // brick courses and no baked colour shadows to mimic the photographs.
 for(const [i,y] of joints.entries())w.rect("precastJoint."+i,"precastPanelJoint","sill",.013,w.length-.013,y,y+.036,.016);
 for(const [i,u] of vertical.entries())w.rect("precastVert."+i,"precastPanelJoint","sill",u-.023,u+.023,w.plinth,w.h-.11,.016);
}
function glazed(w:ReviewedWall,s:Stack,key:string,index:number,g:Glazing,centreY:number){
 const width=s.width,centre=s.centre,b=centreY-.66,top=b+1.32,c=s.proud;
 if(g.open){
  // The colored apron remains opaque, but the balcony is open; its window
  // stays back against the wall instead of turning the whole slot into glass.
  bank(w,{id:key+".recess",centre,width:Math.min(width*.72,3.8),centreY:centreY+.04,height:1.28,panes:w.lod==="far"?1:2});
  if(w.lod==="far")w.rect(key+".openRail","openBalconyApron",g.finish,centre-width*.5,centre+width*.5,b-.22,b+.38,.072);
  else{
   w.box(key+".slab","balconySlab","sill",centre,b-.26,width,.16,c+.025);
   // Front apron begins at the slab, visually open above the guard line.
   w.rect(key+".openRail","openBalconyApron",g.finish,centre-width*.5,centre+width*.5,b-.18,b+.43,c+.019);
   w.rect(key+".railCap","balconyRailCap",g.frame,centre-width*.5,centre+width*.5,b+.405,b+.455,c+.021);
   for(const [j,end] of [-1,1].entries())
    w.box(key+".railReturn."+j,"openBalconyGuardReturn",g.finish,centre+end*(width*.5-.035),b+.125,.07,.61,c);
  }
  return 1;
 }
 const paneWidth=width*(index%3===0?.97:index%3===1?.99:1);
 const n=bank(w,{id:key,centre,width:paneWidth,centreY,height:1.32,depth:c,panes:g.panes,surround:g.frame,apron:g.finish,lowerPanelH:index===0?.56:.62,
   glass:index%3===1?["glass3","smokeGlass","curtain","skyGlass"]:["glass3","skyGlass","glass2"]});
 if(n&&w.lod==="near"&&g.finish==="blankDrum")
  for(const [j,q] of [.16,.34].entries()){
   const y=b-q;if(y<=w.plinth)continue;
   w.rect(key+".sheetLap."+j,"corrugatedApronLap","frame",centre-paneWidth*.475,centre+paneWidth*.475,y,y+.017,c+.016);
  }
 // Leave a thin dark head trim on timber retrofits, not the bright white
 // framing used on later replacement PVC. Limited to visible near frontage.
 if(n&&w.lod==="near"&&g.frame==="shopWalnut")
  w.rect(key+".timberCrown","windowHeadTrim","shopWalnut",centre-paneWidth*.492,centre+paneWidth*.492,top-.009,top+.033,c+.018);
 return n;
}
function stacks(w:ReviewedWall,series:readonly Stack[],end=false){
 let n=0;
 for(const s of series)for(const [i,y] of levels.entries()){
  const g=s.rows[i];if(!g)continue;
  n+=glazed(w,s,(end?"endLoggia.":"longLoggia.")+s.key+"."+i,i,g,y+.10);
 }
 return n;
}
function rooms(w:ReviewedWall,positions:readonly number[]){
 let n=0;
 for(const [i,u] of positions.entries())for(const [j,y] of levels.entries())
  n+=bank(w,{id:"roomPair."+i+"."+j,centre:u,width:i%3===1?1.39:1.31,centreY:y,height:1.28,panes:w.lod==="far"?1:2,
    glass:(i+j)%3===1?["skyGlass","curtain","glass3"]:["glass3","smokeGlass"]});
 return n;
}
function frontage(w:ReviewedWall):number|undefined{
 const i=w.edgeIndex,far=w.lod==="far";
 if(i===0||i===2){
  // The two visible end stacks are asymmetric. Keep the approved width
  // of their complete projections and the original source end walls.
  const s=i===0?endStacks.north:endStacks.south;
  jointsOn(w,i===0?[3.48,5.08]:[7.93,9.61]);
  if(i===0){
   if(far)field(w,"northStackBack","baseGray",5.05,11.42,1.30,14.14,.043);
   else w.box("northStackBack","continuousLoggiaBacking",panel,8.28,7.68,6.40,12.83,.27);
  }
  return stacks(w,[s],true);
 }
 if(i===1){
  jointsOn(w,[2.8,5.5,8.0,10.9,13.2,16.0,20.42,23.0,25.9,28.8,32.0,35.08,38.44,42.79,45.21,48.21,51.25,54.24,57.22]);
  let n=rooms(w,eastWindows)+stacks(w,streetStacks);
  for(const [k,s] of streetStacks.entries())
   n+=bank(w,{id:"underStreetStack."+k,centre:s.centre,centreY:levels[0],height:1.31,width:1.34,panes:far?1:2});
  return n;
 }
 if(i===3){
  jointsOn(w,[3.5,6.1,8.2,11.45,17.92,21.2,24.37,26.8,32.87,35.41,38.96,41.28,48.00,51.16,54.06,57.65]);
  let n=rooms(w,westWindows)+stacks(w,westStacks);
  for(const [k,u] of mappedWestStairs.entries())for(const [j,y] of stairLevels.entries())
   n+=bank(w,{id:"westStairLight."+k+"."+j,centre:u,centreY:y,height:.56,width:1.20,panes:far?1:2,
     glass:["skyGlass","glass2","glass3"]});
  if(!far){
   // Northern entrance is visible without foliage; other low thresholds
   // use their source-anchored doors without guessing an extra enclosure.
   for(const [j,side] of [-1,1].entries())
    w.box("northPortalCheek."+j,"entranceCheek","sill",mappedWestStairs[3]+side*.9,1.27,.20,2.54,.52);
   if(w.lod==="near")w.rect("blueConduit","paintedFacadeConduit","darkBlue",47.8,w.length-.14,3.107,3.145,.071);
  }
  return n;
 }
 return undefined;
}
const coarse={family:"plain",wall:panel,detail:"sill",bayM:3.45} as const;
const design:HouseReview={
 displayNote:"красные лоджии",
 description:"Восточный дом №4: песочные крупные панели, две нерегулярные лоджии со стороны улицы, более широкие лоджии и лестничные фрамуги во дворе. Торцевые группы окрашены и остеклены по-разному. Четыре исходных входа с западной стороны не перемещены; нижние детали за деревьями условны.",
 unobserved:coarse,fronts:{west:coarse,east:coarse,north:coarse,south:coarse},
 sightings:[
  "1408440488_649029610_23_1691909381","1408444317_649020606_23_1759224366","1408443554_649030756_23_1691909264",
  "1408444902_649023480_23_1691909311","1408445158_649030902_23_1691909268",
  "1408440989_649023963_23_1691909366","1408440082_649030464_23_1691909255",
 ],
 streetPlinth:"chalk",buildObservedWall:frontage,
};
export const houseFourLoggiasEast=surveyedHouse(source,design);
