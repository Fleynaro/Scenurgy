import source from "./g1580884284.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import type {Ink} from "../../../../../construction/observed-model";
const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
export const owner=observedFrontage(ref,{
 heading:"Подлесная: серая башня с оранжевыми лоджиями",category:"Дома",
 description:"Обе исходные части 75 и 54 м. Серые панели, светлые вставки и оранжевые лоджии сверены по публичным видам, расположение входов не додумано.",
 witnesses:["1408619055_648833027_23_1727948806","1408616082_648834958_23_1727948837","1408616474_648826991_23_1758367449"],
 mainInk:"baseGray",base:"civicFoundation",roof:"weatheredAnthraciteRoof",gableInk:"baseGray",
 useFacadeBudget:true,
 partNamespace:"archivePodlesnayaEastTower",
 draw(w,mode){
  const L=w.length,h=w.top,[dx,dz]=w.outward;
  if(mode==="archive"||L<3||h<5)return;
  const orangeFace=dz>.58,glassBands=(dx<-.30||dz<-.43),floors=Math.round(h/3)-1,spacing=(h-2.85)/floors;
  const count=Math.max(1,Math.min(18,Math.round(L/(orangeFace?2.16:2.31))));
  const pastel:readonly Ink[]=["chalk","baseGray","panelConcrete","creamSlat","seamConcrete","baseGray"];
  const stripe=(n:number):Ink=>orangeFace&&(n===0||n===4||n===8)?"terra":pastel[(n*5+w.edge*2+(h>60?0:1))%pastel.length]!;
  // Preserve the archive envelope. Light/divider panels are inset material bands, not bent roof or stacked grids.
  for(let n=0;n<count;n++){
   if(w.lod==="far"&&n%2!==0)continue;
   const k=L*(n+.5)/count,c=L/count,left=k-c*.46,right=k+c*.46;
   if(w.lod!=="far")w.wall("panel"+n,"mutedCladdingPanel",stripe(n),left,right,.48,h-.21,.021);
   for(let f=0;f<floors;f++){
    if(w.lod==="far"&&f%2!==0)continue;
    const lo=2.28+f*spacing,hi=lo+(glassBands?1.63:1.55),openLoggia=orangeFace&&n%5>=2&&L>=9;
    const half=Math.min(openLoggia?c*.43:c*(glassBands?.37:.27),openLoggia?1.39:1.04),a=k-half,b=k+half;
    const key="podlesnayaBay"+n+"_"+f,ink=glassBands?"chalk":"baseGray";
    if(openLoggia){
     w.wall(key+".slab","orangeLoggiaBand","terra",left,right,lo-.49,lo-.031,.106);
     w.wall(key+".shade","shadowedLoggia","shopCharcoal",left,right,lo+.045,hi,.065);
    }
    w.wall(key+".glass","windowGlazing",(f*7+n*13)%16===0?"glass":"glass2",a,b,lo,hi,.090);
    if(w.lod==="far")continue;
    const s=.044;
    w.wall(key+".L","windowTrim",ink,a-s,a,lo-s,hi+s,.098);
    w.wall(key+".R","windowTrim",ink,b,b+s,lo-s,hi+s,.098);
    w.wall(key+".B","windowTrim",ink,a,b,lo-s,lo,.098);
    w.wall(key+".T","windowTrim",ink,a,b,hi,hi+s,.098);
    if(w.lod!=="far"&&(glassBands||openLoggia))
     w.wall(key+".mullion","windowMullion",ink,k-.024,k+.024,lo,hi,.106);
   }
  }
 },
});
