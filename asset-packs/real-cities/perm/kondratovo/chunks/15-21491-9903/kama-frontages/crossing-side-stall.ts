import source from "./crossing-side-stall.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";
/** This small near-square booth is the separate closed object immediately off the produce stall. */
export const kamaCrossingSideStall=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • киоск у перекрёстка",category:"Магазины",
 description:"Самостоятельный небольшой павильон с кофейно-коричневыми стенами и светлыми вертикальными стойками у края перекрёстка.",
 witnesses:["1408443434_649008985_23_1759222397","1408444037_649010927_23_1759224098","1408442277_649011870_23_1759224104"],
 mainInk:"shopWalnut",base:"door",roof:"black",
 draw(w){
  const l=w.length;
  if(w.edge===2||w.edge===3){
   w.solid("darkFlatFascia","roofFascia","black",l*.5,2.86,l*.99,.16,.17);
   for(const [i,f] of [.11,.85].entries())w.solid("verticalIvory"+i,"cornerTrim","creamSlat",l*f,1.58,.22,2.31,.126);
   if(w.edge===2)windows(w,"narrowCustomerPane",l*.32,l*.65,.86,2.10,1,"smokeGlass","shopWalnut");
   if(w.edge===3)w.wall("smallShopSticker","shopPanel","shutterBuff",l*.24,l*.32,1.12,1.37,.045);
  }
 }
});
