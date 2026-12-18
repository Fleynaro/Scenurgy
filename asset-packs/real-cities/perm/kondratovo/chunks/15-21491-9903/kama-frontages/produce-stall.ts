import source from "./produce-stall.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
/** Long open stall beside the crossing: the canopy is supported and the public bay is actually open. */
export const kamaProduceStall=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • открытый овощной павильон",category:"Магазины",
 description:"Открытый тёмный павильон на исходном месте у перехода. Под голубым козырьком видны прилавок и ящики, без людей и машин.",
 witnesses:["1408443434_649008985_23_1759222397","1408444037_649010927_23_1759224098","1408445624_649011477_23_1759222393"],
 mainInk:"shopWalnut",base:"stone",roof:"shopCharcoal",
 openSide:(_,i)=>i===2,
 draw(w,mode){
  const l=w.length;
  if(w.edge!==2)return;
  w.solid("supportedEave","flatCanopy","roofCyan",l*.50,2.79,l-.09,.152,.55);
  for(const [i,f] of [.05,.25,.75,.95].entries())w.solid("creamPier"+i,"structuralPost","creamSlat",l*f,1.45,.145,2.74,.158);
  if(mode==="archive")return;
  w.wall("closedWestBay","timberScreen","shopWalnut",0,l*.23,.43,2.66);
  w.wall("closedEastBay","timberScreen","shopWalnut",l*.77,l,.43,2.66);
  w.solid("longCounter","produceCounter","bark",l*.53,.483,l*.42,.95,.47);
  if(w.lod==="near")for(const [i,f] of [.38,.50,.64].entries()){
   w.solid("crate"+i,"produceCrate",i%2?"warmBrick":"bark",l*f,1.03,.52,.13,.46);
   w.solid("produce"+i,"marketDisplay",i%2?"faceGreen":"mustardPanel",l*f,1.13,.47,.10,.37);
  }
 }
});
