import type {Ink} from "../../../../../construction/observed-model";
import {bank,field} from "../../../construction/registered-openings";
import {surveyedHouse,type HouseReview,type ReviewedWall,type StudyHeightMode} from "../../../construction/surveyed-house";
import type {HeightSurvey} from "../houses/vertical-survey";
import source from "./sixteen-west.json";

const principal="105902411",stairCrown="6984261050";
const stations=[
  "1408394317_649012802_23_1759223663", // north end behind utility building
  "1408393076_649020763_23_1759223640", // southwest across the entrance walk
  "1408393452_649018764_23_1759223647", // near the mapped public doorway
  "1408394066_649015811_23_1759223655", // oblique view of the north end/lower ledge
  "1408392265_649020471_23_1759223636", // southwest skyline
  "1408390344_649018181_23_1759223631", // nearly frontal view from the west
] as const;
const lowerLoggiaY=[5.33,8.07,10.96,13.99] as const;
const upperRibbonY=[17.63,20.78] as const;
const storeyY=[2.19,5.48,8.59,11.56,14.57,17.63,20.78] as const;

/** Two public approach baselines agree on the major change in building
 * height. The intervals retain perspective, camera height and sky-edge
 * uncertainty; they are visual values, not an altimetric survey. */
const elevations:HeightSurvey={
  [principal]:{evidence:"multi-panorama-silhouette",sourceHeightM:21,visualHeightM:25.8,
    workingRangeM:[24.7,27.2],compared:[{station:stations[4],roofM:26.15},{station:stations[5],roofM:25.36}]},
  [stairCrown]:{evidence:"multi-panorama-silhouette",sourceHeightM:24,visualHeightM:28.1,
    workingRangeM:[27.5,29.3],compared:[{station:stations[4],roofM:28.48},{station:stations[5],roofM:27.92}]},
};
export const sixteenObservedFrontage={
  sourceGroup:source.group,principal,stairCrown,stations,
  westNorthBay:15,westSouthBay:11,westInnerFlat:13,redSouthEnd:7,blindNorth:[18,20,22],
  lowerLoggiaY,upperRibbonY,roof:elevations,
} as const;
const old:HouseReview={
  description:"Дом 16: охристый кирпич, строгий ряд окон, выступающие балконы и отдельная красная стена с краю. Фасады уточнены по панорамам, где они видны.",
  unobserved:{family:"plain",bayM:3.68,wall:"warmBrick",detail:"russet"},
  fronts:{west:{family:"ochre-columns",bayM:4.65,wall:"goldBrick",detail:"darkBrick"},north:{family:"plain",bayM:4.05,wall:"honey",detail:"deepBrick"},south:{family:"plain",bayM:5,wall:"russet",detail:"darkBrick"}},
  sightings:[stations[0],stations[1]],
};

/** @param w Registered wall. @param id Stable semantic part.
 * @param fraction Centre along this specific edge (0–1).
 * @param y Centre in metres. @param width Opening width in metres.
 * @param h Opening height in metres. @param light Optional plain glass variant.
 * @returns Number of visible housings emitted (0 for a masked opening). */
function sash(w:ReviewedWall,id:string,fraction:number,y:number,width:number,h=1.38,light?:readonly Ink[]){
  return bank(w,{id,centre:w.length*fraction,centreY:y,width,height:h,panes:width<1.10?1:2,...(light?{glass:light}:{})});
}
/** @param w Registered edge containing the observed masonry strip.
 * @param id Part name. @param centre Fraction along the edge.
 * @param bandM Width of one rebated quoin in metres.
 * @param sides Set the same two-course stepping seen on the northern ends.
 * Very shallow rib faces interrupt the otherwise flat wall; these are not
 * through-holes and are not replicated onto screen-obscured east walls. */
function masonryQuoin(w:ReviewedWall,id:string,centre:number,bandM:number,sides=2){
  if(w.lod==="far")return;
  const u=w.length*centre,step=w.lod==="near"?.438:.730;
  for(let k=0,y=w.plinth+.17;y+.06<w.h-.24;k++,y+=step){
    const from=u-bandM/2+(k%sides)*.065;
    field(w,id,"warmBand",from,from+bandM*.71,y,y+.067,.039);
  }
}
/** @param w A public west-facing bay. @param id Stable bay name.
 * @param f0 Left-in-local-axis bound (fraction along the registered edge).
 * @param f1 Right-in-local-axis bound.
 * @param fromY Lower edge of the continuous upper brick volume, in metres.
 * @param broad Pane count across the longer visually continuous ribbon.
 * @returns Count of glazing ribbons. The cap is physical relief in Near/Mid,
 * and retains the same large dark interval even at Far. */
function espresso(w:ReviewedWall,id:string,f0:number,f1:number,fromY:number,broad:number){
  const a=f0*w.length,b=f1*w.length,L=b-a,u=(a+b)/2,depth=w.lod==="near"?.44:w.lod==="mid"?.31:.057;
  const top=w.h-.055;
  if(w.lod==="far")field(w,id+".brickcap","darkBrick",a,b,fromY,top,depth);
  else w.box(id+".brickcap","projectingMasonry","darkBrick",u,(fromY+top)/2,L,top-fromY,depth);
  let count=0;
  for(const [tier,y] of upperRibbonY.entries()){
    if(!w.showAt(u,y))continue;
    const min=a+.16,max=b-.16,lo=y-.61,hi=y+.59,span=max-min;
    w.rect(id+".ribbon."+tier+".frame","windowFrame","frame",min,max,lo,hi,depth+.013);
    const panes=w.lod==="far"?2:broad;
    for(let k=0;k<panes;k++){
      const left=min+k*span/panes,right=min+(k+1)*span/panes;
      // Pale infill and curtains dominate these ribbons in both views.
      const pigment:Ink=k%5===0?"glass3":(k+tier)%3===0?"skyGlass":"chalk";
      w.rect(id+".ribbon."+tier+".pane."+k,"windowPane",pigment,left+.024,right-.023,lo+.052,hi-.048,depth+.023);
    }
    count++;
  }
  return count;
}
/** @param w The principal bay wall. @param id Distinct north/south stack.
 * @param f Loggia centre relative to the unchanged archive wall.
 * @param span Width in metres. @param paneCounts The observed differing
 * sash rhythm. @param glazing A per-tier glass palette (curtain or clear).
 * @returns Number of distinct glazed loggia floors below the dark band. */
function loggias(w:ReviewedWall,id:string,f:number,span:number,paneCounts:readonly number[],glazing:readonly (readonly Ink[])[]){
  let n=0;
  for(const [i,y] of lowerLoggiaY.entries()){
    const depth=w.lod==="far"?.083:.40,wid=span*(i===0?.97:1);
    n+=bank(w,{id:id+"."+i,centre:w.length*f,centreY:y,width:wid,height:1.75,panes:paneCounts[i]??4,
      depth,apron:"russet",lowerPanelH:.27,glass:glazing[i]??["glass","curtain"]});
  }
  return n;
}
/** @param w A west-facing apartment bay. @param isNorthern Select the
 * narrower beige return and stair light band shown in the north oblique.
 * @returns Number of wall openings, excluding the existing public door. */
function westBay(w:ReviewedWall,isNorthern:boolean){
  field(w,"pierMasonry","warmBrick",0,w.length,w.plinth,w.h,.015);
  if(isNorthern){
    let n=loggias(w,"northWhiteLoggias",.54,4.78,[5,5,4,5],
      [["glass","glass3","curtain"],["glass","glass3"],["glass3","glass2"],["curtain","glass3","skyGlass"]]);
    n+=espresso(w,"northernChocolateHead",.188,.963,15.10,7);
    // The thin staircase stripe sits beside the enclosed porches, not in them.
    const u=w.length*.074;
    field(w,"stairWarmRebate","warmBand",u-.37,u+.35,w.plinth,w.h,.027);
    for(const [i,y] of [4.23,7.23,10.15,13.35,16.35,19.5,22.58].entries())
      n+=sash(w,"stairSlot."+i,.074,y,.61,i<5?1.66:1.06,["glass2","glass3"]);
    n+=sash(w,"northLowerSash",.54,2.14,1.52);
    return n;
  }
  let n=loggias(w,"southWhiteLoggias",.59,4.65,[6,3,4,5],
    [["glass","glass3","curtain"],["chalk","skyGlass"],["chalk","glass3","chalk"],["glass","glass3","glass2"]]);
  n+=espresso(w,"southernChocolateHead",.035,.989,15.31,7);
  n+=sash(w,"southLowerSash",.57,2.14,1.19);
  return n;
}
/** @param w Clearly visible inner west corridor beside the public doorway.
 * @returns Six levels of distinct flat sashes (ground remains the portal).
 * The door's archival pose and unchanged semantic geometry are added by the
 * normal addressed-house builder, not by the panoramic recipe. */
function courtWall(w:ReviewedWall){
  field(w,"courtOchreBond","goldBrick",0,w.length,w.plinth,w.h,.017);
  field(w,"concretePortalFacing","baseGray",w.length*.12,w.length*.78,w.plinth,3.54,.038);
  field(w,"portalHeaderBrick","rust",w.length*.07,w.length*.79,3.54,3.79,.039);
  let n=0;
  for(const [i,y] of storeyY.slice(1).entries())n+=sash(w,"courtFlatWindow."+i,.486,y,1.79,1.29,["glass","curtain"]);
  return n;
}
/** @param w One of the three north-facing archive segments seen from both
 * public lanes. Broad colour modulation remains; no rows of invented windows. */
function northEnd(w:ReviewedWall){
  field(w,"blindOchreGable","warmBrick",0,w.length,w.plinth,w.h,.013);
  // Two broad changes in brick bond are clear in both views; reserve subtle
  // bump detail for the underlying material, not dozens of close coplanar faces.
  field(w,"northBondUpper","goldBrick",0,w.length,15.95,19.10,.026);
  field(w,"northBondLower","goldBrick",0,w.length,5.39,8.28,.026);
  if(w.length>4){
    masonryQuoin(w,"northRebatedBrickA",.08,.24);
    masonryQuoin(w,"northRebatedBrickB",.90,.24);
  }
  return 0;
}
const revised:HouseReview={...old,
  description:"Кондратово, дом 16: светлый кирпичный торец, два выступающих шоколадных объёма, застеклённые лоджии, лестничная вставка и красный край дворового фасада.",
  facadeEvidence:"Западная сторона и северный торец сверены с публичными панорамами. Точные отметки крыши оценены по силуэту, скрытые стороны предварительные.",
  sightings:stations,
  streetPlinth:"baseGray",
  floors:(p)=>p.id===principal?7:1,
  calibratedFlat:elevations,
  raisedRoofParts:{[stairCrown]:principal},
  buildObservedWall(w){
    if(w.partId===stairCrown){
      if(w.edgeIndex===2)field(w,"stairCrownOchre","goldBrick",0,w.length,w.plinth,w.h,.028);
      return 0; // No copied floor extensions or windows in the higher cap.
    }
    if(w.partId!==principal)return;
    switch(w.edgeIndex){
      case 15:return westBay(w,true);
      case 11:return westBay(w,false);
      case 13:return courtWall(w);
      case 9:{
        let n=espresso(w,"shorterChocolateReturn",.025,.970,15.39,4);
        for(const [i,y] of storeyY.slice(0,5).entries())
          n+=sash(w,"shortReturnSash."+i,.49,y,i===0?1.23:2.43,1.37,["skyGlass","glass2","glass3"]);
        return n;
      }
      case 17:{
        field(w,"narrowWestBrick","goldBrick",0,w.length,w.plinth,w.h,.016);
        masonryQuoin(w,"westAlternatingRebate",.86,.28);
        let n=0;
        for(const [i,y] of storeyY.entries())n+=sash(w,"northReturnSash."+i,.42,y,1.21);
        return n;
      }
      case 16:{
        field(w,"returnOchre","warmBrick",0,w.length,w.plinth,w.h,.017);
        field(w,"chocolateSide","darkBrick",0,w.length*.82,15.1,w.h,.033);
        return 0;
      }
      case 18:case 20:case 22:return northEnd(w);
      case 7:case 8:
        field(w,"continuousRedEnd","rust",0,w.length,w.plinth,w.h,.025);
        return 0;
      default:return undefined;
    }
  },
};
const archival=surveyedHouse(source,old),observed=surveyedHouse(source,revised);
/** Display the same original shell and entrance geometry in Archive without
 * running the photographic wall/cap treatment. Both modes use the same source. */
export const houseSixteen={
  card:{...observed.card,build:(v:Parameters<typeof archival.card.build>[0])=>(v.heightMode==="archive"?archival:observed).card.build(v)},
  place(s:Parameters<typeof archival.place>[0],mode:StudyHeightMode="panorama"){
    return (mode==="archive"?archival:observed).place(s,mode);
  },
};
