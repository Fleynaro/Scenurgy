import source from "./g2001227067.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import {quadFrontageRoof} from "./quad-frontage-roof";

const pitched=quadFrontageRoof(source,2,3.54);
export const shosseynayaLogFrontage=observedFrontage({...source,pitched,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — тёмный деревянный дом на Шоссейной",category:"Дома",
 description:"Тёмное дерево, видимые венцы под кровлей. Нижний фасад закрыт оградой.",
 witnesses:["1408454190_648886309_23_1758789333","1408456504_648884467_23_1758789340"],
 mainInk:"shopWalnut",base:"bark",roof:"weatheredAnthraciteRoof",gableInk:"shopWalnut",partNamespace:"archiveSouthwestLogs",
 draw(w){
  if(w.edge!==2&&w.edge!==3)return;
  const l=w.length;
  w.wall("darkEave","plainTimberEave","bark",.017,l-.017,3.47,3.55,.020);
  const step=w.lod==="near"?.225:w.lod==="mid"?.40:.71;
  for(let i=0;i*step<1.6;i++){
   const y=2.26+i*step,x=w.edge===2&&y>3.54?l*.5*(y+.047-3.54)/(5-3.54):0;
   if(w.edge===3&&y>3.43)continue;
   w.wall("darkLogCourse"+i,"visibleTimberJoint",i%3?"bark":"black",x+.028,l-x-.028,y,y+.034,.023);
  }
 },
});
