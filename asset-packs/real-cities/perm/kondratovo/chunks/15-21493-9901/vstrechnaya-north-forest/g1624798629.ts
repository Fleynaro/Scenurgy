import source from "./g1624798629.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";

const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
export const owner=observedFrontage(ref,{
 heading:"Встречная: красный объём у въезда",
 category:"Магазины",
 description:"Оригинальные контур и высота 5 м. Покраска и простые светлые ворота сверены по двум уличным видам, без вывесок и фототекстур.",
 witnesses:["1408592971_648891397_23_1759400279","1408594969_648884928_23_1759400284"],
 mainInk:"marketWarmFascia",base:"seamConcrete",roof:"weatheredAnthraciteRoof",gableInk:"marketWarmFascia",
 partNamespace:"archiveVstrechnayaNorth",
 draw(w,mode){
  if(mode==="archive"||(w.edge!==1&&w.edge!==3))return;
  const L=w.length;
  for(const [j,t] of [.29,.71].entries()){
   const x=L*t;
   w.wall("serviceRoller"+j,"lightRollerGate","zinc",x-1.10,x+1.10,.09,2.50,.033);
   if(w.lod==="near")for(let i=1;i<8;i++){
    const y=.12+i*.27;
    w.wall("shutterSlat"+j+"_"+i,"foldedMetalSlat","shutterJoint",x-1.065,x+1.065,y,y+.022,.040);
   }
   windows(w,"upperBay"+j,x-.43,x+.43,3.39,4.27,1,"glass2","frame");
  }
 },
});
