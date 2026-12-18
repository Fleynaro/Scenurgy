import source from "./g6763014464.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";

export const vodoprovodnayaCoatedFrontage=observedFrontage({...source,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — тёмный двухуровневый корпус у проезда",category:"Дома",
 description:"Тёмный вертикальный листовой фасад. Белые верхние окна на двух наблюдаемых сторонах, вход не виден.",
 witnesses:["1408487846_648904369_23_1758790320","1408489778_648906908_23_1758790330","1408483805_648907506_23_1788419573"],
 mainInk:"agedBrownRibbedMetal",base:"darkBrick",roof:"weatheredAnthraciteRoof",partNamespace:"archiveSouthwestCourtCoated",
 draw(w){
  if(w.edge!==0&&w.edge!==1)return;
  const l=w.length;
  // The actual pale windows are on the upper part of two visible elevations.
  // Lower panels and opaque street barriers cannot tell us where a door is.
  w.wall("thinCoatedCoping","coatedMetalRoofEdge","black",.009,l-.009,5.80,5.994,.034);
  const x=w.edge===0?.58:.42;
  windows(w,"upperCoatedSash",l*(x-.155),l*(x+.155),3.93,5.13,w.lod==="far"?1:2,"glass2","frame");
  w.wall("paleUpperSill","lightSmallSill","seamConcrete",l*(x-.174),l*(x+.172),3.86,3.98,.081);
  const step=w.lod==="near"?.36:w.lod==="mid"?.78:2*l;
  for(let i=1;i*step<l-.08;i++){
   const u=i*step;
   w.wall("exteriorSheetJoint"+i,"foldedMetalJoint","roof",u-.009,u+.009,.55,5.84,.022);
  }
 },
});
