import source from "./dark-path-pavilion.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";

/** Separate compact dark pavilion photographed from Kultura; the “Монетка”
 * advertising behind it belongs to a different storefront and is not
 * copied here. Only the observed wide pane and the pale trim are designed. */
export const kulturaDarkPathPavilion=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • тёмный павильон у дорожки на Культуры",category:"Магазины",
 description:"Самостоятельный узкий павильон у дорожки: тёмная облицовка, широкое низкое окно и узкая светлая отделка. Без предположения о вывеске или скрытых проёмах.",
 witnesses:["1408417527_649010209_23_1759224142","1408420421_649010400_23_1759224137","1408420415_649009030_23_1691910879"],
 mainInk:"shopWalnut",base:"stone",roof:"roof",
 draw(w,mode){
  if(mode==="archive")return;
  const l=w.length;
  w.solid("projectingDarkFascia","metalRoofFlashing","shopCharcoal",l*.5,2.79,l-.024,.34,.14);
  if(w.edge===3){
   windows(w,"lowWindow",l*.10,l*.52,.64,1.77,2,"smokeGlass","shopCharcoal");
   w.wall("paleSmallPlate","unletteredFacadePanel","chalk",l*.66,l*.74,1.73,2.28,.074);
   w.wall("paleReturn","lightTrim","creamSlat",l*.94,l*.97,.34,2.63,.033);
   if(w.lod!=="far")w.wall("mutedTransom","windowCrossbar","shopCharcoal",l*.108,l*.511,1.04,1.11,.088);
  }else if(w.edge===0||w.edge===1) {
   const u=l*.47;
   w.wall("narrowIvoryJoint","lightCladding","creamSlat",u-.10,u+.10,.36,2.58,.042);
   if(w.lod==="near")for(let k=0;k<Math.min(9,Math.floor(l/.5));k++){
    const x=.25+k*.48;w.wall("standingSheetJoint"+k,"wallPanelSeam","shopCharcoal",x,x+.022,.49,2.64,.020);
   }
  }
 }
});
