import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
/** The public passage shows a blind ochre end, not the north-wall window repeats
 * used by the earlier draft. Two east-running source edges meet at a short
 * setback; the perpendicular gallery elevations keep their own treatments. */
export function northPassageEnd(w:ReviewedWall,mode:StudyHeightMode):number|undefined {
  if(mode!=="panorama"||w.partId!=="105874559"||w.base!==0) return;
  const i=w.edgeIndex, primary=i===19||i===21;
  if(!primary&&i!==15&&i!==17&&i!==20&&i!==23) return;
  const L=w.length;
  w.rect("observed20.ochre","passageBlindBrickEnd","warmBand",0,L,w.plinth,w.h,.017);
  w.rect("observed20.base","stoneSocle","seamConcrete",0,L,0,w.plinth,.019);
  if(!primary&&i!==20)return 0;
  // This long thin projecting masonry course runs across the blind end. It
  // is not a new pedestrian entrance: the two entrance anchors are elsewhere.
  const ledgeY=3.47, edgeWidth=Math.max(.08,L-.035);
  w.box("observed20.ledge","brickStringCourse","warmBand",L*.5,ledgeY,edgeWidth,.22,w.lod==="far"?.17:.31);
  if(w.lod!=="far")w.box("observed20.ledgeCap","weatherCap","balconyBrick",L*.5,ledgeY+.13,edgeWidth,.055,.34);
  if(i!==21)return 0;
  const u=L*.4,width=.89,lo=w.plinth+.05,hi=2.78;
  w.rect("observed20.singleLight.reveal","utilityGlazingReveal","deepBrick",u-width*.58,u+width*.58,lo,hi,.034);
  w.rect("observed20.singleLight.glass","utilityLight","glass2",u-width*.5,u+width*.5,lo+.045,hi-.07,.043);
  if(w.lod!=="far"){
    w.rect("observed20.singleLight.transom","utilityTransom","umber",u-width*.5,u+width*.5,lo+.68,lo+.73,.052);
    if(w.lod==="near")w.rect("observed20.singleLight.bar","glazingBar","umber",u-.018,u+.018,lo+.045,hi-.07,.051);
  }
  return 1;
}
