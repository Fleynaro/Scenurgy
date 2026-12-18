import source from "./culture-two-b-two.source.json";
import {observedFrontage,sign,windows,type VerifiedSource} from "../../../construction/observed-frontage";

/** The longer angled kiosk is its own archived address. Its pronounced cream
 * louver column separates dissimilar public bays; do not merge the plan into
 * the square 2Б/1 unit or assume it has unchanged branding. */
export const cultureTwoBTwo=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • угловой павильон 2Б/2 на Культуры",category:"Магазины",
 description:"Продолговатый павильон 2Б/2 со скошенным краем, коричневой планкой и высоким светлым набором ламелей между витринами. Надпись обобщена.",
 witnesses:["1408437684_649010186_23_1691909829","1408437702_649010759_23_1691909828","1408437708_649009591_23_1691909831","1408436055_649011433_23_1759224116"],
 mainInk:"shopWalnut",base:"stone",roof:"roof",
 draw(w,mode){
  if(mode==="archive")return;
  const l=w.length;
  w.solid("projectingFascia","brownMetalCornice","shopWalnut",l*.5,2.80,l-.025,.37,.19);
  if(w.edge===0){
   windows(w,"smallGlazedLeaf",l*.067,l*.28,.17,2.44,2,"glass3","shopCharcoal");
   windows(w,"wideUpperDisplay",l*.46,l*.94,.30,2.41,4,"smokeGlass","shopCharcoal");
   w.wall("verticalLouverBacking","lightVerticalCladding","creamSlat",l*.32,l*.42,.13,2.75,.05);
   if(w.lod!=="far")for(let i=0;i<8;i++){
    const u=l*(.325+i*.0125);
    w.solid("creamRaisedLouver"+i,"slat","shutterBuff",u,1.43,.034,2.61,.077);
   }
   w.wall("glazedWideTransom","shopWindowCrossbar","shopCharcoal",l*.46,l*.94,1.79,1.845,.080);
   w.wall("redCaptionPanel","publicSignBacking","rust",l*.09,l*.29,2.61,2.95,.203);
   sign(w,"foodCaption","КАФЕ",l*.19,2.66,l*.17,.21,"white",.220);
  }else if(w.edge===1||w.edge===2){
   w.wall("closedPanel","brownSiding","shopWalnut",l*.12,l*.86,.50,2.42,.016);
   if(w.lod==="near")for(let i=0;i<6;i++){
    const u=l*(i+1)/8;w.wall("smallPanelLap"+i,"metalSeam","shopCharcoal",u,u+.020,.58,2.40,.027);
   }
  }
 }
});
