import source from "./g105887947.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";
const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
export const owner=observedFrontage(ref,{
 heading:"Подлесная: светлый магазин с оранжевой полосой",category:"Магазины",
 description:"Исходный гнутый контур и высота 6 м. Светлая облицовка и сплошной оранжевый фриз по уличным видам, без копирования вывесок и фототекстур.",
 witnesses:["1408616474_648826991_23_1758367449","1408618324_648821088_23_1727871294"],
 mainInk:"chalk",base:"seamConcrete",roof:"fadedZincRoof",gableInk:"chalk",
 partNamespace:"archivePodlesnayaNorthStore",
 draw(w,mode){
  if(mode==="archive"||w.length<4.2)return;
  const L=w.length,[dx,dz]=w.outward;
  if(dz<-.75){
   w.wall("orangeFascia","paintedMetalFascia","storeOrange",.015,L-.015,5.15,5.88,.054);
   const max=L>=22?3:1;
   for(let j=0;j<max;j++){
    const u=L*(.21+j*.17),half=Math.min(L*.107,2.14);
    windows(w,"shopfront"+j,u-half,u+half,1.56,4.12,3,"glass2","frame");
   }
  }else if(dx>.77){
   // The side wall, beside the service court, reads as plain pale cladding with a small clerestory.
   const n=Math.min(6,Math.max(1,Math.floor(L/3.15)));
   for(let j=0;j<n;j++){
    const u=L*(j+.5)/n;
    windows(w,"highSideWindow"+j,u-.52,u+.52,3.8,4.6,1,"glass2","frame");
   }
  }
 },
});
