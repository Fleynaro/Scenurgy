import {bank,field} from "../../../construction/registered-openings";
import type {ReviewedWall} from "../../../construction/surveyed-house";

/** These two approaches are evidence for the narrow public returns only.
 * Retain the already committed east facades and the existing elevations. */
export const elevenPublicEnds={
  main:"105859477",
  northBlind:14,northFold:15,northShort:16,southStair:2,southOchre:0,
  stations:[
    "1408408729_649012196_23_1759225547", // north end, fully exposed shoulder
    "1408411395_649009804_23_1759224159", // longer north baseline
    "1408408013_649021133_23_1759225527", // south staircase row and warmer corner
    "1408407768_649024187_23_1759225522", // second public south view, distant
  ],
  northInsetY:[17.62,20.72,23.71,26.86],
  southSashY:[6.30,9.30,12.40,15.46,18.55,21.65,24.76,27.88],
} as const;

/** @param w Original ENU north-facing exterior edge of the major block.
 * @returns Zero openings: both views show a deliberately blind red wall
 * with pale horizontal returns along the western corner, not a row of glass. */
function northFace(w:ReviewedWall){
  const L=w.length;
  field(w,"northQuietRed","rust",0,L,w.plinth,w.h,.017);
  field(w,"northCommercialPlinthReturn","russet",0,L,w.plinth,3.55,.032);
  const isWestFace=w.edgeIndex===elevenPublicEnds.northBlind;
  if(!isWestFace)return 0;
  for(const [i,y] of elevenPublicEnds.northInsetY.entries()){
    // The inserts are on the far left in the wall's local direction, which
    // is the west end in the archive and the right edge in the street photos.
    // Different widths replicate the observed stagger independently of LOD.
    field(w,"northPaleReturn."+i,i===3?"goldBrick":"warmBand",.035,L*(.245-(i%2?.015:0)),y-.74,y+.61,.040);
  }
  for(const [i,y] of [5.0,8.0,11.0,14.06,17.13,20.23,23.30,26.35,29.3].entries()){
    field(w,"northBedJoint."+i,"russet",.030,L-.016,y,y+.045,.029);
  }
  return 0;
}
/** @param w Reviewed main south wall near the photographically identified
 * stair. @returns Only verified sash row count. The archive has no door
 * point here; a dark entrance token or synthetic public access is omitted. */
function stair(w:ReviewedWall){
  const L=w.length;let n=0;
  field(w,"southernStairBrick","rust",0,L,w.plinth,w.h,.018);
  field(w,"stairWarmRecess","balconyBrick",L*.63,L*.964,w.plinth,w.h-.13,.031);
  for(const [i,y] of elevenPublicEnds.southSashY.entries()){
    n+=bank(w,{id:"southernStairSash."+i,centre:L*.839,centreY:y+.08,width:i===0?1.18:.97,height:i<2?1.41:1.55,
      panes:i===0?2:1,glass:["skyGlass","glass2","glass3"]});
    if(i>0)field(w,"stairBedJoint."+i,"balconyBrick",.04,L-.045,y-1.11,y-1.057,.029);
  }
  return n;
}
/** @param w Short golden eave turning immediately adjacent to the extant
 * east gallery. @returns Count of projecting light banks surviving the
 * street view; depth is simplified in Far with the already-rendered shell. */
function nearOchre(w:ReviewedWall){
  const L=w.length;let n=0;
  field(w,"southCornerGold","honey",0,L,w.plinth,w.h,.024);
  for(const [k,y] of [9.47,12.30,15.36,18.43,21.45,24.53,27.90].entries()){
    const width=Math.min(L-.175,k<2?2.75:2.55);
    n+=bank(w,{id:"southCornerReturn."+k,centre:L*.520,centreY:y,width,height:k<2?1.76:1.48,
      panes:4,depth:k<2?.37:.16,apron:"sill",lowerPanelH:.30,
      glass:k<2?["glass3","curtain","skyGlass"]:["glass3","skyGlass","glass"]});
  }
  return n;
}
/** @param w Exterior side in the established surveyed-house grammar.
 * @returns The verified opening count, or undefined to preserve the preceding
 * house recipe including the exact east panels and shop cornice. */
export function drawElevenPublicEnds(w:ReviewedWall):number|undefined{
  const face=elevenPublicEnds;
  if(w.partId!==face.main)return;
  switch(w.edgeIndex){
    case face.northBlind:case face.northFold:case face.northShort:return northFace(w);
    case face.southStair:return stair(w);
    case face.southOchre:return nearOchre(w);
    default:return undefined;
  }
}
