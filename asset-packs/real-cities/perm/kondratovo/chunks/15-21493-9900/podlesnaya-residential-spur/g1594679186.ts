import source from "./g1594679186.source.json";
import {observedFrontage,type FrontWall,type VerifiedSource} from "../../../construction/observed-frontage";

const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
// The eastern notches are already in the survey. Apply detail to their real
// faces instead of fabricating deep balconies or changing the footprint.
const loggias=new Set([2,6,10,14,18,24,28]);
const narrowBands=new Set([4,8,12,16,20,22,26,30]);
function insetGlass(w:FrontWall,tag:string,l:number,r:number,b:number,t:number,panes:number){
 const d=.055,e=.035;
 w.wall(tag+".pane","verifiedSpurWindow","glass2",l,r,b,t,d+.002);
 w.wall(tag+".left","verifiedSpurLightTrim","frame",l-e,l,b-e,t+e,d);
 w.wall(tag+".right","verifiedSpurLightTrim","frame",r,r+e,b-e,t+e,d);
 w.wall(tag+".top","verifiedSpurLightTrim","frame",l,r,t,t+e,d);
 w.wall(tag+".bottom","verifiedSpurLightTrim","frame",l,r,b-e,b,d);
 if(w.lod==="near")for(let i=1;i<panes;i++){
  const u=l+(r-l)*i/panes;
  w.wall(tag+".mullion"+i,"verifiedSpurMullion","frame",u-.019,u+.019,b,t,d+.011);
 }
}
export const owner=observedFrontage(ref,{
 heading:"Подлесная: длинный панельный дом с закрытыми лоджиями",category:"Дома",
 description:"Восточный фасад по четырём публичным ракурсам: охристая панель, тёмные звенья на стыках и светлые лоджии, совпадающие с выступами исходного плана. Высота 27 м и границы не менялись; скрытые проёмы и входы не дорисованы.",
 witnesses:["1408612722_648814156_23_1727872506","1408616988_648814836_23_1727870791","1408617369_648815162_23_1692013945","1408618347_648815027_23_1692013943"],
 mainInk:"panelConcrete",base:"seamConcrete",roof:"weatheredAnthraciteRoof",partNamespace:"archivePodlesnayaLongSpur",
 useFacadeBudget:true,
 draw(w,mode){
  if(mode==="archive")return;
  const L=w.length,e=w.edge;
  if(e===21){
   w.wall("breakJoint","verifiedSpurRecess","shopCharcoal",.02,L-.02,.46,w.top-.07,.023);
   return;
  }
  if(w.outward[0]<.86||L<3.6)return;
  const glazed=loggias.has(e),band=narrowBands.has(e);
  w.wall("brickColor","verifiedSpurOchreMasonry","warmBand",.01,L-.01,.46,w.top-.065,.011);
  if(band)w.wall("shadeBand","verifiedSpurDarkBand","agedBrownRibbedMetal",L*.235,L*.403,.46,w.top-.17,.020);
  if(glazed)w.wall("lightFacing","verifiedSpurLoggiaPanel","panelConcrete",L*.055,L*.945,.46,w.top-.125,.031);
  if(w.lod==="far")return;
  const n=glazed?1:Math.max(1,Math.min(4,Math.floor(L/2.95)));
  for(let f=0;f<9;f++){
   const h=.62+f*2.83;
   if(glazed){
    const l=L*.075,r=L*.928;
    w.wall("loggiaSill."+f,"verifiedSpurLoggiaSill",f%4===0?"pale":"sill",l,r,h+.37,h+1.00,.050);
    insetGlass(w,"loggia."+f,l,r,h+1.00,h+2.25,4);
   }else{
    for(let i=0;i<n;i++){
     const x=L*(i+.58)/n,m=Math.min(.59,L/(n*3.5));
     insetGlass(w,"bay."+f+"."+i,x-m,x+m,h+1.09,h+2.27,2);
    }
    if(w.lod==="near")w.wall("panelJoint."+f,"verifiedSpurHorizontalJoint","seamConcrete",
     .02,L-.02,h+.36,h+.39,.022);
   }
  }
 },
});
