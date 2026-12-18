import source from "./g105870067.source.json";
import {observedFrontage,type FrontWall,type VerifiedSource} from "../../../construction/observed-frontage";

const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
function glazed(w:FrontWall,key:string,l:number,r:number,b:number,t:number,wide:boolean){
 // Four nonoverlapping trim planes. A full white rectangle behind glass would
 // show through alpha blending and create conspicuous white diagonal artifacts.
 const d=.079,e=.041;
 w.wall(key+".glass","northResidentialGlazing","glass2",l,r,b,t,d+.002);
 if(w.lod==="far")return;
 w.wall(key+".left","northLoggiaFrame","frame",l-e,l,b-e,t+e,d);
 w.wall(key+".right","northLoggiaFrame","frame",r,r+e,b-e,t+e,d);
 w.wall(key+".lower","northLoggiaFrame","frame",l,r,b-e,b,d);
 w.wall(key+".upper","northLoggiaFrame","frame",l,r,t,t+e,d);
 const panes=wide?4:2;
 for(let f=1;f<panes;f++){
  const u=l+(r-l)*f/panes;
  w.wall(key+".rail"+f,"northLoggiaMullion","frame",u-.023,u+.023,b,t,d+.014);
 }
}
export const owner=observedFrontage(ref,{
 heading:"Подлесная: 27-метровая северная секция",category:"Дома",
 description:"Видимая часть 27-метровой секции: охристые торцы ритма, тёмная центральная вертикаль и светлые закрытые лоджии. Архивный контур и высота сохранены. Проёмы за границей листа, входы и невидимые стены не достраивались.",
 witnesses:["1408629926_648820925_23_1692013712","1408629418_648820959_23_1692013711","1408630427_648820891_23_1692013714"],
 mainInk:"baseGray",base:"seamConcrete",roof:"weatheredAnthraciteRoof",
 partNamespace:"archivePodlesnayaOchreNorth",useFacadeBudget:true,
 draw(w,mode){
  if(mode==="archive"||w.edge!==2)return;
  const L=w.length;
  w.wall("warmBrick","northOchreMasonry","warmBand",.015,L-.015,.46,26.83,.012);
  w.wall("darkMosaic","northDarkPanelStack","agedBrownRibbedMetal",L*.382,L*.623,.46,26.69,.035);
  w.wall("quietLoggiaBacking","northLoggiaBacking","panelConcrete",L*.623,L*.845,.46,26.70,.037);
  for(let f=0;f<9;f++){
   const y=.96+f*2.82;
   const darkW=f%3===0?.084:.107;
   glazed(w,"northBrick."+f,L*.161,L*.246,y+.85,y+2.12,false);
   glazed(w,"darkStack."+f,L*(.505-darkW/2),L*(.505+darkW/2),y+.79,y+2.04,false);
   glazed(w,"bay."+f,L*.642,L*.829,y+.90,y+2.18,true);
   w.wall("northSill."+f,"northPaleLoggiaSill","sill",L*.625,L*.844,y+.21,y+.88,.070);
   if(w.lod!=="far")w.wall("northFloorJoint."+f,"northFloorJoint","seamConcrete",L*.383,L*.622,y+.08,y+.105,.038);
  }
 },
});
