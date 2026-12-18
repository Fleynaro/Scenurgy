import source from "./g4123504462.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";
import {quadFrontageRoof} from "./quad-frontage-roof";

const pitched=quadFrontageRoof(source,3,2.14);
export const shosseynayaSilverFrontage=observedFrontage({...source,pitched,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — дом со светлой кровлей на Шоссейной",category:"Дома",
 description:"Светлая оцинкованная кровля и узкое остекление над непросматриваемым с улицы нижним фасадом.",
 witnesses:["1408451798_648888106_23_1758789328","1408454190_648886309_23_1758789333"],
 mainInk:"creamSlat",base:"bark",roof:"zinc",gableInk:"creamSlat",partNamespace:"archiveSouthwestSilver",
 draw(w){
  if(w.edge!==3)return;
  const l=w.length;
  // Only the upper slit and the light horizontal pattern are visible above
  // the existing fence. Lower openings are deliberately not inferred.
  windows(w,"upperNarrowSlit",l*.482,l*.515,2.29,2.65,1,"glass2","frame");
  w.strut("silverRakeLeft","fadedZincRoof",.05,2.16,l*.5,2.95,.022,.028);
  w.strut("silverRakeRight","fadedZincRoof",l*.5,2.95,l-.05,2.16,.022,.028);
  const step=w.lod==="near"?.105:w.lod==="mid"?.21:.36;
  for(let i=1;i*step<.69;i++){
   const x=i*step*l*.5/(3-2.14);
   w.wall("upperTimberCourse"+i,"visibleBoardCourse","bark",x+.025,l-x-.025,2.14+i*step,2.14+i*step+.011,.019);
  }
 },
});
