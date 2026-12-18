import type {Ink} from "../../../../../construction/observed-model";
import {bank,field} from "../../../construction/registered-openings";
import {sourcePoint} from "../../../coords";
import {surveyedHouse,type HouseReview,type ReviewedWall,type StudyHeightMode,type SurveyedHouse} from "../../../construction/surveyed-house";
import type {HeightSurvey} from "../houses/vertical-survey";
import source from "./eight-west.json";

const main="1580515784",southStair="6984256410",northStair="6984256520";
const stations=[
  "1408394317_649012802_23_1759223663", // southwest approach
  "1408394621_649009804_23_1759223672", // central west, masonry bond and outer bay
  "1408394848_649006717_23_1759223682", // northwest close angle
  "1408390171_649010546_23_1691911489", // longer west silhouette
  "1408400879_649004797_23_1759224199", // northeast facade
  "1408394066_649015811_23_1759223655", // southeast end from the public south bend
  "1408398594_649004213_23_1691907416", // north end, rear galleries from the east footway
] as const;
const floorY=[2.19,5.25,8.26,11.31,14.31,17.41,20.54] as const;
const heights:HeightSurvey={
  [main]:{evidence:"multi-panorama-silhouette",sourceHeightM:21,visualHeightM:25.65,workingRangeM:[24.3,27.0],
    compared:[{station:stations[1],roofM:26.15},{station:stations[4],roofM:25.85},{station:stations[5],roofM:24.51}]},
  [southStair]:{evidence:"multi-panorama-silhouette",sourceHeightM:24,visualHeightM:27.80,workingRangeM:[27.1,28.5],
    compared:[{station:stations[1],roofM:27.99},{station:stations[3],roofM:27.52}]},
  [northStair]:{evidence:"multi-panorama-silhouette",sourceHeightM:24,visualHeightM:28.30,workingRangeM:[27.2,30.5],
    compared:[{station:stations[2],roofM:29.93},{station:stations[3],roofM:27.50}]},
};
export const eightWestStudy={
  group:source.group,main,southStair,northStair,stations,heights,
  westLoggiaEdges:[11,15,19,23],westCentralEdge:17,westStairReturns:[13,21],
  eastRibbonEdges:[1,5],eastRecess:3,northEnd:26,southEnd:8,
} as const;
const old:HouseReview={
  description:"Западный дом 8: по архивному плану, шоколадные вертикали, жёлтый кирпич и разные группы лоджий с двух сторон. Не северный дом 8.",
  unobserved:{family:"plain",bayM:3.5,wall:"goldBrick",detail:"umber"},
  fronts:{west:{family:"ochre-columns",bayM:4.55,wall:"honey",detail:"darkBrick"},
    east:{family:"cocoa-gallery",bayM:5.5,wall:"warmBrick",detail:"darkBrick"},
    south:{family:"plain",bayM:4.4,wall:"warmBrick",detail:"honey"}},
  sightings:[stations[0],stations[4],"1408390260_649008929_23_1691911481"],
};

/** @param w Registered exposed wall. @param name Semantic group. @param u
 * Centre as a fraction of this edge. @param y Centre above ground, metres.
 * @param span Width in metres. @param pane No more than the visible mullions.
 * @param h Opening height in metres. @param depth Face projection in metres.
 * @returns One opening, unless the source wall overlaps an outer volume. */
function glazed(w:ReviewedWall,name:string,u:number,y:number,span:number,pane:number,h=1.40,depth=0){
  return bank(w,{id:name,centre:w.length*u,centreY:y,width:span,height:h,panes:pane,depth,
    glass:span>3.1?["glass3","curtain","skyGlass","glass"]:["glass","glass3","curtain"]});
}
/** @param w Registered wall. @param name Stable projecting box. @param left
 * Start fraction along its wall. @param right End fraction. @param depth
 * Box depth in metres. @returns Count of its two long window ribbons.
 * The soffit is physical relief; tint is the observed golden masonry,
 * deliberately not the dark head profile of neighbouring No. 16. */
function honeyCap(w:ReviewedWall,name:string,left:number,right:number,depth:number){
  const a=left*w.length,b=right*w.length,bottom=15.71,top=w.h-.055;
  const dep=w.lod==="near"?depth:w.lod==="mid"?depth*.74:.068;
  if(w.lod==="far")field(w,name+".ochreCap","goldBrick",a,b,bottom,top,dep);
  else w.box(name+".ochreCap","projectingMasonry","goldBrick",(a+b)/2,(bottom+top)/2,b-a,top-bottom,dep);
  let count=0;
  for(const [tier,y] of [17.71,21.10].entries()){
    const u=(a+b)/2;
    if(!w.showAt(u,y))continue;
    const min=a+.21,max=b-.21,lo=y-.64,hi=y+.62;
    w.rect(name+".ribbon."+tier+".frame","windowFrame","frame",min,max,lo,hi,dep+.015);
    const panes=w.lod==="far"?2:Math.round((max-min)/.83);
    for(let i=0;i<panes;i++){
      const p=min+(max-min)*i/panes,q=min+(max-min)*(i+1)/panes;
      w.rect(name+".ribbon."+tier+".pane."+i,"windowPane",i%4===0?"glass":"skyGlass",p+.021,q-.022,lo+.048,hi-.048,dep+.025);
    }
    count++;
  }
  return count;
}
/** @param w One of the four observed outward west bays.
 * @returns Independent local aperture count; shadow depth and sash rhythm
 * differ from bay to bay rather than repeating identical balcony prefabs. */
function westBay(w:ReviewedWall){
  const ix=eightWestStudy.westLoggiaEdges.findIndex(i=>i===w.edgeIndex);
  const stackAt=[.64,.52,.52,.38][ix]!,stackW=[4.86,5.78,5.20,4.41][ix]!;
  const finish=ix===0||ix===3?"darkBrick":"warmBrick";
  field(w,"westBayBond",finish,0,w.length,w.plinth,w.h,.016);
  let count=honeyCap(w,"westGoldProjection",ix===0?.12:.037,ix===3?.89:.96,ix%2?.57:.42);
  for(const [level,y] of floorY.slice(1,5).entries()){
    const width=stackW*(level===0?.975:1),u=w.length*stackAt;
    count+=bank(w,{id:"westFittedLoggia."+level,centre:u,centreY:y+.10,width,height:1.75,
      panes:4+((level+ix)%3===0?1:0),depth:.44,apron:"russet",lowerPanelH:.32,
      glass:level===1&&ix===1?["curtain","skyGlass","curtain"]:["glass3","glass","skyGlass","curtain"]});
  }
  count+=glazed(w,"westernBaseWindow",stackAt,2.18,1.58,2);
  return count;
}
/** @param w The wide middle of the west front. @param floor Visible course.
 * @param lower Bottom of the opaque band, in metres. @param upper Top.
 * The photographs show a recurring mottled bond below long white glazing
 * swathes here, not on all faces. Fine rendered bricks come from the stock
 * sampler; only the resolvable contrast pattern uses a few surface quads. */
function mottledBelt(w:ReviewedWall,floor:number,lower:number,upper:number){
  const a=.065*w.length,b=.947*w.length;
  field(w,"mottledBand."+floor,"warmBand",a,b,lower,upper,.031);
  if(w.lod==="far")return;
  const steps=Math.ceil((b-a)/.58),rows=w.lod==="near"?4:2;
  for(let row=0;row<rows;row++){
    const span=(b-a)/steps,H=(upper-lower)/rows,y=lower+row*H;
    for(let k=0;k<steps+1;k++){
      const from=Math.max(a,a+(k-.5*(row%2))*span),to=Math.min(b,a+(k+.96-.5*(row%2))*span);
      if(to-from<.05||(k*3+row+floor)%5===0)continue;
      field(w,"mottledBond."+floor+"."+row,"honey",from,to,y+.025,y+H-.022,.04);
    }
  }
}
/** @param w The observed central swathe of the west face.
 * @returns Three distinct big panes below each brick course and the
 * four smaller windows behind the actual ground-level plinth. */
function westMiddle(w:ReviewedWall){
  field(w,"westMiddleBrickwork","goldBrick",0,w.length,w.plinth,w.h,.016);
  let count=0;
  for(const [tier,y] of floorY.slice(1).entries()){
    mottledBelt(w,tier,y-1.42,y-.75);
    for(const [j,[q,width]] of [[.186,3.55],[.524,3.72],[.845,3.16]].entries())
      count+=glazed(w,"westCentreGlazing."+tier+"."+j,q!,y,width!,5,1.40);
  }
  for(const [j,x] of [.154,.369,.646,.852].entries())
    count+=glazed(w,"westCentreBase."+j,x,2.12,j%2?1.52:1.09,j%2?2:1,1.24);
  return count;
}
/** @param w Dark west wall segment containing the visible stair / stockier
 * adjacent opening column. @param stair True for the externally identifiable
 * stair face, rather than a narrow neighbouring return.
 * @returns Number of clearly observable openings. Maintain the source's door
 * opening geometry; the wall dressing does not introduce any access point. */
function westStair(w:ReviewedWall,stair:boolean){
  field(w,"stairDarkWall","darkBrick",0,w.length,w.plinth,w.h,.016);
  const centre=stair?.72:.51,bandW=stair?.85:0;
  if(stair)field(w,"stairLightPier","warmBand",centre*w.length-bandW/2,centre*w.length+bandW/2,w.plinth,w.h-.08,.032);
  let n=0;
  for(const [i,y] of floorY.entries()){
    if(stair&&i>0){
      const u=centre*w.length;
      field(w,"stairOffsetBond."+i,"goldBrick",u-.50,u+.50,y-1.38,y-1.07,.043);
    }
    if(!stair||i>0)n+=glazed(w,"stairLight."+i,centre,y,stair?.77:1.55,stair?1:2,stair?1.60:.89);
    if(stair&&i>0)n+=glazed(w,"landingSash."+i,.26,y+.04,1.56,2,1.02);
  }
  return n;
}
/** @param w Large east-facing bay opposite the warm projecting west boxes.
 * @param primary True for the long northern panel.
 * @returns Glazed runs; the top three levels split and the lower floor
 * curtains are deliberately not generated as five clones of one gallery. */
function eastRibbons(w:ReviewedWall,primary:boolean){
  field(w,"eastBaseOchre","warmBrick",0,w.length,w.plinth,w.h,.012);
  field(w,"eastContinuousDarkBond","darkBrick",0,w.length,3.66,w.h,.029);
  let n=0;
  for(const [tier,y] of floorY.slice(1).entries()){
    const bands=primary
      ? tier<2?[[.18,.33],[.515,.33],[.843,.288]]:[[.18,.323],[.515,.285],[.845,.272]]
      : tier<2?[[.268,.461],[.742,.433]]:[[.236,.361],[.688,.493]];
    for(const [j,[u,width]] of bands.entries()){
      const W=w.length*width!,projection=tier<2&&j===0?.29:.16;
      n+=glazed(w,"eastRibbon."+tier+"."+j,u!,y,W,Math.max(3,Math.floor(W/.8)),tier<2?1.55:1.36,projection);
    }
  }
  for(const [i,u] of [.115,.337,.612,.84].entries())
    n+=glazed(w,"eastBaseSash."+i,u,2.18,i%2?1.29:1.60,2,1.13);
  return n;
}
/** @param w Matched ochre end or set-back face. @param columns Fractions of
 * the fixed wall aligned to the stable stacks. @returns Visible windows. */
function ochreEnd(w:ReviewedWall,columns:readonly number[]){
  field(w,"ochreEndWall","warmBrick",0,w.length,w.plinth,w.h,.015);
  if(w.length>5){
    field(w,"softOchreBelt","goldBrick",0,w.length,5.49,7.88,.027);
    field(w,"softUpperOchreBelt","goldBrick",0,w.length,18.79,22.43,.027);
  }
  let n=0;
  for(const [i,u] of columns.entries())for(const [k,y] of floorY.entries())
    n+=glazed(w,"endSash."+i+"."+k,u,y,1.08,2,k===0?1.28:1.43);
  return n;
}
/** @param w Address-scoped wall context. @returns Number of authored
 * openings, or undefined for the remaining provisional base treatment. */
function reviewed(w:ReviewedWall):number|undefined{
  if(w.partId===southStair||w.partId===northStair){
    // Each staircase shell retains full height locally because the original
    // door belongs to it. Do not copy generic windows to the three inside sides.
    return w.edgeIndex===2?westStair(w,true):0;
  }
  if(w.partId!==main)return;
  switch(w.edgeIndex){
    case 11:case 15:case 19:case 23:return westBay(w);
    case 17:return westMiddle(w);
    case 13:case 21:return westStair(w,false);
    case 1:return eastRibbons(w,true);
    case 5:return eastRibbons(w,false);
    case 3:return ochreEnd(w,[.245,.706]);
    case 8:return ochreEnd(w,[.262,.732]);
    case 26:return ochreEnd(w,[]);
    case 27:return ochreEnd(w,[.50]);
    // The thin turns are smooth masonry on either side of the openings.
    case 0:case 2:case 4:case 6:case 7:case 9:case 10:case 12:case 14:case 16:case 18:case 20:case 22:case 24:case 25:return 0;
    default:return undefined;
  }
}
const revised:HouseReview={...old,
  description:"Кондратово, западный дом 8: четыре охристых выступа и узорные полосы на дворовом фасаде, шоколадные горизонтали снаружи, светлый кирпичный торец.",
  facadeEvidence:"Западный проход, восточный фасад и торцы сверены по публичным панорамам. Высота двух малых секций предварительная.",
  sightings:stations,
  streetPlinth:"baseGray",
  calibratedFlat:heights,
  overlappingExteriorParts:true,
  floors:()=>7,
  buildObservedWall:reviewed,
};
/** @param archive Immutable three-part source for this house.
 * @returns A display-only ownership projection for the northern door. The
 * archived point is only 0.24 m behind an overlapping visible host wall,
 * which caused the generic hidden-opening check to drop it. The two
 * photographic angles show the opening on that host face. Keep the same
 * source point/id and use the registered outer wall only in Panorama. */
function projectNorthLeaf(archive:SurveyedHouse):SurveyedHouse{
  const d=archive.doors.find(v=>v.source[2]==="2052159"&&v.part===northStair&&v.edge===2);
  const r=archive.parts.find(v=>v.id===main)?.rings[0],face=21;
  const from=r?.[face],to=r?.[face+1];
  if(!d||!from||!to)return archive;
  const p=(v:number[])=>sourcePoint(archive.anchorTile[1]!,v[0]!/archive.units,v[1]!/archive.units,archive.anchorTile[0]!);
  const a=p(from),b=p(to),entry=p(d.point),dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);
  if(L<6.45||L>6.90||dz/L<.97)return archive;
  const u=((entry[0]-a[0])*dx+(entry[1]-a[1])*dz)/L;
  const inside=((entry[0]-a[0])*dz-(entry[1]-a[1])*dx)/L;
  // Accept that one established overlap, not arbitrary snapping to another
  // wall if a future archive revision significantly changed this building.
  if(u<1.12||u>L-1.12||inside<.20||inside>.27)return archive;
  return {...archive,doors:archive.doors.map(v=>v===d?{...d,part:main,edge:face}:v)};
}
const original=surveyedHouse(source,old),observed=surveyedHouse(projectNorthLeaf(source),revised);
/** Archive uses the original appearance as well as coordinates and doors.
 * The existing height-mode contract switches the photographic reconstruction independently. */
export const houseEightWest={
  card:{...observed.card,build:(v:Parameters<typeof original.card.build>[0])=>(v.heightMode==="archive"?original:observed).card.build(v)},
  place(s:Parameters<typeof original.place>[0],mode:StudyHeightMode="panorama"){
    return (mode==="archive"?original:observed).place(s,mode);
  },
};
