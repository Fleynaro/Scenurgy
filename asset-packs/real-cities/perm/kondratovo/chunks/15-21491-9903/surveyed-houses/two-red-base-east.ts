import source from "./two-red-base-east.json";
import {surveyedHouse,type HouseReview,type ReviewedWall,type StudyHeightMode} from "../../../construction/surveyed-house";
import {Survey,type XZ} from "../../../../../construction/observed-model";
import {sourcePoint} from "../../../coords";
import {drawTwoSouthStock,twoSouthWall} from "./two-red-south-cascade";
import {drawTwoCourtRoofRails,sadovoeTwoCourtDoors,sadovoeTwoCourtStations,twoWestCourtWall} from "./two-red-west-court";
import {bank,field} from "../../../construction/registered-openings";
const archiveSouthWest=new Set([105]);
const rows=[2.22,4.99,7.70,10.45,13.16] as const;
type Bay=readonly [centreM:number,widthM:number,projectionM?:number];
type Elevation={baseM:number; bays:readonly Bay[]; highPier?:readonly [fromM:number,toM:number,topM:number]};
/** Distances from each original exterior edge start. The east stretch
 * includes the wide 2025 street elevation and the near comparison of its
 * north return. Short blank returns intentionally have no window bank. */
const eastSurvey:Readonly<Partial<Record<number,Elevation>>>={
  70:{baseM:4.20,bays:[]},71:{baseM:4.18,bays:[[2.83,1.56]]},72:{baseM:4.18,bays:[]},
  73:{baseM:4.46,bays:[[2.42,3.53,.61]]},74:{baseM:4.16,bays:[]},75:{baseM:4.14,bays:[]},
  76:{baseM:4.36,bays:[[2.08,1.24],[5.16,1.37],[10.61,4.27,.32],[13.62,1.25]]},
  77:{baseM:4.36,bays:[]},78:{baseM:4.36,bays:[[1.62,1.37]]},79:{baseM:4.65,bays:[]},
  80:{baseM:4.71,bays:[[2.44,1.43],[5.66,1.37],[9.00,3.50,.43]],highPier:[4.14,6.99,6.83]},
  81:{baseM:4.71,bays:[]},
  82:{baseM:5.82,bays:[[2.03,1.39]],highPier:[.93,3.26,7.41]},
  83:{baseM:5.82,bays:[]},
  84:{baseM:5.40,bays:[[1.55,1.32],[5.02,3.80,.42],[8.78,1.48]]},
  85:{baseM:5.40,bays:[]},
  86:{baseM:5.71,bays:[[2.27,1.51],[5.36,1.34],[9.19,3.00,.44]],highPier:[3.02,7.07,8.35]},
  87:{baseM:5.71,bays:[]},88:{baseM:5.45,bays:[[2.42,1.52]]},89:{baseM:5.45,bays:[]},
  90:{baseM:5.66,bays:[[2.82,3.80,.43],[6.76,1.31],[9.85,1.28]],highPier:[4.91,8.35,8.22]},
  91:{baseM:3.64,bays:[]},
  92:{baseM:5.64,bays:[[2.44,1.43],[6.15,1.42],[9.51,2.50,.35]],highPier:[5.05,7.83,8.44]},
  93:{baseM:5.64,bays:[]},94:{baseM:5.58,bays:[[2.22,1.60]]},95:{baseM:5.58,bays:[]},
  96:{baseM:5.62,bays:[[2.52,1.48],[5.77,3.70,.47],[9.19,1.46],[12.10,1.43]]},
};
function drawStreet(w:ReviewedWall,o:Elevation):number{
  const {length:L}=w, y=o.baseM;
  field(w,"eastPaleUpperMasonry","chalk",0,L,w.plinth,w.h,.022);
  // The close northern wall is painted rather than showing exposed joints. Use
  // the existing muted plaster stock here, without changing masonry elsewhere.
  const closeReturn=w.edgeIndex<=75,lower=closeReturn?"salmonPanel":"russet";
  field(w,"eastRedGroundCourse",lower,0,L,w.plinth,y,.036);
  if(o.highPier)field(w,"eastRedUpperPier","russet",o.highPier[0],o.highPier[1],y-.02,o.highPier[2],.039);
  // Whole unbroken basement/rain seams, not decals from the source image.
  w.rect("eastContinuousDarkSkirt","plinth","darkBrick",0,L,.01,.35,.038);
  w.rect("eastInsetBaseCourse","plinth",lower,0,L,.35,w.plinth,.036);
  if(closeReturn&&L>1.8)w.rect("eastLowCastBand","plinthSill",lower,.01,L-.01,w.plinth-.09,w.plinth+.025,.081);
  if(w.lod!=="far")for(const [i,b] of [3.44,6.28,8.97,11.72,14.23].entries())
    if(b>y+.06)field(w,"eastPanelJoint."+i,"baseGray",0,L,b,b+.035,.043);
  let count=0;
  for(const [i,[centreM,width,depth]] of o.bays.entries())
    for(const [j,centreY] of rows.entries()){
      const projection=j===0?0:depth;
      count+=bank(w,{id:"eastSurveyBank."+i+"."+j,centre:centreM,centreY,width:j===0&&depth?Math.min(width,1.82):width,
        height:projection?1.19:1.28,panes:projection?Math.round(width/.58):w.edgeIndex===73&&j===0?3:2,depth:projection,
        apron:projection?(j===4&&w.edgeIndex===90?"frame":"chalk"):undefined,
        lowerPanelH:projection&&w.edgeIndex===73?.56:.35});
    }
  return count;
}
function frontage(w:ReviewedWall,mode:StudyHeightMode):number|undefined {
  const court=mode==="archive"?undefined:twoWestCourtWall(w);
  if(court!==undefined)return court;
  const surveyed=eastSurvey[w.edgeIndex];
  if(surveyed)return drawStreet(w,surveyed);
  const south=twoSouthWall(w);
  if(south!==undefined)return south;
  if(!archiveSouthWest.has(w.edgeIndex))return;
  const L=w.length;
  // Preserve the independently observed earlier exposures. The new survey
  // is edge-bound and does not change elevations concealed in either pass.
  const sideCut=w.edgeIndex===116;
  const upperRed=w.edgeIndex===111||sideCut;
  field(w,"upperWhiteMasonry","chalk",0,L,w.plinth,w.h,.029);
  field(w,"warmRedLowerField","rust",0,L,w.plinth,upperRed?6.47:4.07,.054);
  if(upperRed)field(w,"higherRedPiers","russet",L*.55,L*.86,6.46,8.06,.057);
  field(w,"concreteRoofSeam","frame",0,L,w.h-.31,w.h,.059);
  let n=0;
  for(const [i,t] of (L>19?[.12,.31,.50,.67,.87]:[.16,.40,.68,.86]).entries())
    for(const [r,y] of rows.entries()){
      const loggia=r>0&&(i===1||i===2&&upperRed);
      n+=bank(w,{id:"steppedGroup."+i+"."+r,centre:L*t,
        width:loggia?(L>19?3.44:2.77):1.44,centreY:y,height:loggia?1.22:1.32,
        depth:loggia?.51:0,panes:loggia?6:2,apron:loggia?(r<2?"russet":"chalk"):undefined});
    }
  return n;
}
const design:HouseReview={
  displayNote:"жилой каскад",
  description:"Дом №2: восточный ступенчатый фасад с красным первым поясом, тёмным цоколем и белыми застеклёнными лоджиями. Со двора восстановлены три подъезда под красными козырьками, белые лоджии и лестничные окна. Закрытые стены и высота остаются предварительными.",
  unobserved:{family:"plain",wall:"pale",detail:"chalk",bayM:3.53},
  fronts:{north:{family:"pale-panel",wall:"pale",detail:"baseGray",bayM:3.62}},
  sightings:["1408441872_649030621_23_1691909260","1408447043_649036863_23_1691909665","1408455753_649027152_23_1759222372","1408450348_649021133_23_1759224380",
    "1408443542_649034842_23_1759225450","1408443846_649033888_23_1691909400","1408446596_649035089_23_1759225444",
    "1408449710_649035381_23_1759225438","1408449113_649036998_23_1691909675",...sadovoeTwoCourtStations],
  facadeEvidence:"public east/north return south loggia frontage, three publicly observed west court entries and their adjacent floor bays; screened elevations provisional",
  limitedFrontage:true,streetPlinth:"stone",buildObservedWall:frontage,
};
const residence=surveyedHouse(source,design);
const courtIds=new Set<string>(Object.keys(sadovoeTwoCourtDoors));
const verifiedCourtSource={...source,doors:source.doors.filter(d=>!courtIds.has(String(d.source[2])))};
const ordinaryCourt=surveyedHouse(verifiedCourtSource,design);
const plan=source.parts[0]!.rings[0]!.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!));
const mid=(axis:0|1)=>(Math.min(...plan.map(p=>p[axis]))+Math.max(...plan.map(p=>p[axis])))*.5;
const localOrigin:XZ=[mid(0),mid(1)];
for(const d of source.doors){
  const record=sadovoeTwoCourtDoors[String(d.source[2]) as keyof typeof sadovoeTwoCourtDoors];if(!record)continue;
  const a=plan[d.edge]!,b=plan[(d.edge+1)%plan.length]!,p=sourcePoint(source.anchorTile[1]!,d.point[0]!/source.units,d.point[1]!/source.units,source.anchorTile[0]!);
  const dx=b[0]-a[0],dz=b[1]-a[1],u=((p[0]-a[0])*dx+(p[1]-a[1])*dz)/Math.hypot(dx,dz);
  if(d.edge!==record.edge||Math.abs(u-record.u)>.010)throw Error("Verify source court door "+d.source[2]);
}
export const houseTwoRedBaseEast={
  card:{...residence.card,build:(v:Parameters<typeof residence.card.build>[0])=>{
    const archive=v.heightMode==="archive",model=(archive?residence:ordinaryCourt).card.build(v),stock=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");
    drawTwoSouthStock(stock,plan,localOrigin);
    if(!archive)drawTwoCourtRoofRails(stock,plan,localOrigin);
    return {...model,meshes:[...model.meshes,...stock.model().meshes],facts:{...model.facts,sourceGroup:source.group,
      ...(archive?{}:{anchoredDoors:Number(model.facts?.anchoredDoors??0)+courtIds.size,sourceDoorAnchors:source.doors.length,
        panoramaCourtEntries:courtIds.size})}};
  }},
  place:(s:Survey,mode:StudyHeightMode="panorama")=>{
    const archive=mode==="archive",facts=(archive?residence:ordinaryCourt).place(s,mode);
    drawTwoSouthStock(s,plan,[0,0]);
    if(!archive)drawTwoCourtRoofRails(s,plan,[0,0]);
    return archive?facts:{...facts,anchoredDoors:facts.anchoredDoors+courtIds.size,sourceDoorAnchors:source.doors.length};
  },
};
