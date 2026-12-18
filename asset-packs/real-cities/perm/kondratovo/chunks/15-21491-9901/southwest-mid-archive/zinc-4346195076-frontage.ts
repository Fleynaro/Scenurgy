import source from "./g4346195076.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

/** The short corrugated structure in front of the wooden gable is a distinct
 * source owner. Do not copy the gable, window or the adjoining timber fence. */
export const shosseynayaZincFrontage=observedFrontage({...source,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — серый короб на Шоссейной",category:"Дома",
 description:"Две видимые стороны с профлистом, выцветшая кровля; видимого входа нет.",
 witnesses:["1408458950_648882536_23_1758789347"],
 mainInk:"zinc",base:"zinc",roof:"fadedZincRoof",partNamespace:"archiveSouthwestZinc",
 draw(w){
  if(w.edge!==1&&w.edge!==2)return; // Only the two planes in the close public view.
  const l=w.length;
  w.wall("thinSheetEave","plainSheetFlashing","fadedZincRoof",.015,l-.015,2.88,2.997,.035);
  w.wall("bottomWeathering","weatheredSheetFoot","baseGray",.014,l-.014,.09,.21,.018);
  if(w.lod==="far")return;
  // A subtle vertical folded joint, not an array of extra steel boxes.
  const spacing=w.lod==="near"?.36:.75;
  for(let i=1;i*spacing<l-.08;i++){
   const u=i*spacing;
   w.wall("fold"+i,"corrugatedSheetSeam",i%4?"baseGray":"fadedZincRoof",u-.009,u+.009,.44,2.88,.028);
  }
 },
});
