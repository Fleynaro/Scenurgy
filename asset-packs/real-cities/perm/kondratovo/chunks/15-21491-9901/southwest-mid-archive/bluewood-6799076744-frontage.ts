import source from "./g6799076744.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import {quadFrontageRoof} from "./quad-frontage-roof";

const pitched=quadFrontageRoof(source,1,4.0);
export const shosseynayaBlueWoodFrontage=observedFrontage({...source,pitched,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — деревянный объём под синей кровлей",category:"Дома",
 description:"Тёмное дерево и синий листовой скат, прочитанный через зелень. Невидимый вход не добавлен.",
 witnesses:["1408451798_648888106_23_1758789328","1408449310_648889881_23_1758789323"],
 mainInk:"shopWalnut",base:"bark",roof:"darkBlue",gableInk:"shopWalnut",partNamespace:"archiveSouthwestBlueWood",
 draw(w){
  if(w.edge!==1&&w.edge!==2)return;
  const l=w.length;
  w.wall("blueRakeShadow","visibleBlueMetalEdge","darkBlue",.014,l-.014,3.83,4.005,.028);
  const step=w.lod==="near"?.172:w.lod==="mid"?.35:.72;
  for(let i=0;i*step<1.38;i++){
   const y=2.55+i*step;
   w.wall("brownBoardCourse"+i,"visibleWoodJoint",i%3?"bark":"black",.016,l-.016,y,y+.027,.022);
  }
  if(w.edge===1&&w.lod!=="far"){
   // Only the upper rake is sufficiently legible through the spruce. No
   // facade openings or private fencing behind it are inferred.
   w.strut("gableRakeL","darkBlue",.022,4.01,l*.5,5.91,.023,.042);
   w.strut("gableRakeR","darkBlue",l*.5,5.91,l-.022,4.01,.023,.042);
  }
 },
});
