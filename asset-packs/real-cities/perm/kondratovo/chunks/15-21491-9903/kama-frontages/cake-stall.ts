import source from "./cake-stall.source.json";
import {observedFrontage,sign,windows,type VerifiedSource} from "../../../construction/observed-frontage";
/** Reference year 2023. The composition, not the food advertising, is represented. */
export const kulturaCakeStall=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • кондитерский павильон",category:"Магазины",
 description:"Кондитерская с тёмными вертикальными рамами, высокой широкоформатной витриной, светлыми ламелями и вывеской «Торты». Состояние на доступной съёмке 2023 года.",
 witnesses:["1408437726_649008962_23_1691909833","1408437708_649009591_23_1691909831","1408437738_649008446_23_1691909834","1408437744_649007896_23_1691909835"],
 mainInk:"shopWalnut",base:"baseGray",roof:"roof",
 draw(w){
  const l=w.length;
  if(w.edge===0){
   w.wall("cabinetFrieze","timberFrieze","darkBrick",.04,l-.04,2.44,2.98,.056);
   windows(w,"bigPublicDisplay",l*.08,l*.59,.29,2.42,4,"glass","shopWalnut");
   windows(w,"glazedPublicDoor",l*.73,l*.93,.10,2.39,1,"smokeGlass","shopCharcoal");
   const n=w.lod==="near"?7:w.lod==="mid"?4:2;
   for(let i=0;i<n;i++){
    const x=l*(.61+i*.09/n);w.solid("ivoryFlute"+i,"timberSlat","creamSlat",x,1.64,.035,2.76,.060);
   }
   w.wall("lowerDisplayStrip","windowCeramic","chalk",l*.08,l*.59,.29,.64,.084);
   sign(w,"cakes","ТОРТЫ",l*.74,2.60,l*.40,.28,"creamSlat");
  }else if(w.edge===3)w.wall("solidSide","sidePanel","shopWalnut",.07,l-.07,.51,2.65,.036);
 }
});
