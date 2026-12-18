import source from "./g4123371212.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";

export const vodoprovodnayaTallBlueFrontage=observedFrontage({...source,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — синий двухуровневый корпус",category:"Дома",
 description:"Прямой тёмно-синий фасад, четыре светлых верхних оконных рамы и низкая планка кровли.",
 witnesses:["1408487846_648904369_23_1758790320","1408489778_648906908_23_1758790330","1408483805_648907506_23_1788419573"],
 mainInk:"darkBlue",base:"darkBlue",roof:"roof",partNamespace:"archiveSouthwestCourtHighBlue",
 draw(w){
  if(w.edge!==1&&w.edge!==2)return;
  const l=w.length;
  w.wall("sheetBlueMain","corrugatedPaintedSteel","blue",.013,l-.014,.48,5.82,.013);
  w.wall("flatRoofEdge","metalEave","fadedZincRoof",.008,l-.008,5.81,5.988,.037);
  // Positions estimated along the fixed front from the photo. The lower
  // level is screened in both views; no gate or doors are fabricated there.
  const stations=w.edge===2?[.16,.37,.62,.855]:[.34,.73];
  for(const [i,t] of stations.entries()){
   const u=t*l,half=w.edge===2?.37:.36;
   windows(w,"upstairsBlueWindow"+i,u-half,u+half,4.14,5.08,w.lod==="near"?2:1,"smokeGlass","frame");
  }
  if(w.lod!=="far")w.wall("horizontalSplice","steelFloorSplice","darkBlue",.014,l-.014,3.07,3.14,.027);
  if(w.lod==="near")for(let i=1;i*.44<l-.06;i++){
   const u=i*.44;
   w.wall("sheetPaintJoint"+i,"sheetSteelJoint","darkBlue",u-.008,u+.008,.54,3.05,.022);
  }
 },
});
