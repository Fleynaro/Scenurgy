import input from "./dark-pitched-pavilion.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import type {XYZ} from "../../../../../construction/observed-model";

/** Each vertical fit uses the opposite roof side, a common ground datum from
 * the visible plinth, and the same archived ENU ridge/edge plan. Independent
 * ridge measurements relative to that local datum: 5.21 m and 5.24 m.
 * The 3 m map height remains available in Archive mode. */
export const darkPavilionEvidence={
 ridgeM:5.23,eavesM:2.36,verticalUncertaintyM:.25,coveredNorthLengthM:1.28,
 stations:["1408450235_649012971_23_1759224409","1408456176_649011107_23_1759224422"],
} as const;
const source=input as unknown as VerifiedSource,old=source.pitched!,ev=darkPavilionEvidence;
const scale=([e,y,n]:XYZ):XYZ=>[e,y<=old.eaveM!+.0001?ev.eavesM:ev.ridgeM,n];
const pitch={...old,eaveM:ev.eavesM,triangles:old.triangles.map(a=>a.map(scale)),borders:old.borders.map(a=>a.map(scale))};

/** The opposite street views show the same open end under the continuous
 * timber roof. Model just that external recess, not adjacent gates, barriers,
 * nonpublic access or a guessed interior. */
export const darkPitchedPavilion=observedFrontage({...source,pitched:pitch},{
 heading:"Строение с тёмной скатной кровлей",category:"Дома",
 description:"Два наружных вида подтвердили высокий тёмный скат и крытый открытый северный край. В режиме Archive остаётся исходная высота 3 м; положение и план не менялись.",
 witnesses:ev.stations,mainInk:"shopWalnut",base:"stone",roof:"brownSlateRoof",gableInk:"shopWalnut",
 openSide:(_part,i)=>i===0||i===2||i===3,
 draw(w,mode) {
  if(mode==="archive")return;
  const L=w.length,h=ev.eavesM;
  w.solid("darkContinuousEave","projectingRoofFascia","shopWalnut",L/2,h-.045,L-.012,.15,.132);
  if(w.edge===3){
   // The north gable stays on the native ring; the wall below is set back
   // along the porch. Two existing long walls close against the same plane.
   w.wall("recessedOpaqueEnd","northCanopyBack","shopWalnut",.018,L-.018,.105,h-.015,-ev.coveredNorthLengthM);
   return;
  }
  const endsAtNorth=w.edge===2,northSide=w.edge===0||endsAtNorth, recess=ev.coveredNorthLengthM;
  const a=w.edge===0?recess:.012,b=endsAtNorth?L-recess:L-.012;
  if(northSide){
   w.wall("timberRecessBody","opaqueExteriorTimberWall","shopWalnut",a,b,.108,h-.062,.01);
   const p=endsAtNorth?L-.16:.16;
   w.solid("visibleCanopyPost","openCanopyPost","shopWalnut",p,1.190,.159,2.38,.13);
   // One small light opaque rectangle on each visible long face. Neither
   // image establishes text, glazing or an opening behind these rectangles.
   const u=endsAtNorth?b-.54:a+1.07;
   w.wall("smallLightExteriorPanel","opaqueExteriorNoticeSurface","baseGray",u-.35,u+.35,1.29,1.75,.068);
   if(w.lod!=="far")w.wall("panelLowerLedge","timberPanelTrim","umber",u-.41,u+.41,1.23,1.30,.079);
  }
  if(w.lod!=="far"){
   const stride=w.lod==="near"?.172:.342;
   for(let j=1;j<=11;j++){
    const y=.32+j*stride;if(y+.014>=h-.07)break;
    w.wall("horizontalWeatherboard"+j,"timberBoardLap","umber",a,b,y,y+.014,.021);
   }
  }
 }
});
