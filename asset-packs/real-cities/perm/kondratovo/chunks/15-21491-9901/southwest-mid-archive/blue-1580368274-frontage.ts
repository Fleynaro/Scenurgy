import source from "./g1580368274.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import {quadFrontageRoof} from "./quad-frontage-roof";

const pitched=quadFrontageRoof(source,3,2.19);
export const vodoprovodnayaBlueFrontage=observedFrontage({...source,pitched,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — синий низкий корпус у Водопроводной",category:"Дома",
 description:"Низкая тёмная кровля и синий листовой фасад. Примыкающие временные объекты не входят в модель.",
 witnesses:["1408487846_648904369_23_1758790320","1408489778_648906908_23_1758790330"],
 mainInk:"blue",base:"darkBlue",roof:"weatheredAnthraciteRoof",gableInk:"darkBlue",partNamespace:"archiveSouthwestBlue",
 draw(w){
  if(w.edge!==2&&w.edge!==3)return;
  const l=w.length;
  w.wall("westernBlueEave","plainSheetEave","darkBlue",.012,l-.012,2.10,2.217,.025);
  const step=w.lod==="near"?.36:w.lod==="mid"?.84:2*l;
  for(let i=1;i*step<l-.05;i++){
   const u=i*step;
   w.wall("metalLap"+i,"blueSheetSeam","darkBlue",u-.009,u+.009,.44,2.10,.026);
  }
  if(w.edge===2){
   // The narrow pale frames are visible on the long side; the scene does
   // not show enough of the entrance to draw a new threshold or leaf.
   for(const [i,t] of [.46,.64].entries()){
    const X=l*t;
    w.wall("narrowFrame"+i,"visibleSheetTrim","baseGray",X-.12,X+.12,.83,1.76,.051);
    if(w.lod!=="far")w.wall("narrowOpening"+i,"visibleDarkPane","glass2",X-.063,X+.061,.91,1.67,.058);
   }
  }
 },
});
