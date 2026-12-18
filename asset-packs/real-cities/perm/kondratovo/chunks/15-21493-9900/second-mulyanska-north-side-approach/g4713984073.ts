import source from "./g4713984073.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
const survey=observedFrontage(ref,{
 heading:"2-я Мулянская: малый синий павильон",category:"Дома",
 description:"Синяя обшивка, белые переплёты и низкий тёмный карниз видны на нескольких публичных кадрах. Исходный трёхметровый объём с точным скошенным углом. Внутренность, скрытые проёмы и детали доступа не моделировались.",
 witnesses:["1408600147_648822902_23_1758367539","1408600666_648825912_23_1758367531","1408599437_648822205_23_1692014425","1408601407_648822814_23_1727877106"],
 mainInk:"blue",base:"darkBlue",roof:"weatheredAnthraciteRoof",partNamespace:"archiveMulyanskaBluePavilion",
 draw(w,mode){
  if(mode==="archive")return;
  const L=w.length;
  w.wall("lowCap","mulyanskaPavilionCornice","weatheredAnthraciteRoof",.002,L-.002,2.85,2.998,.043);
  if(w.edge===0||w.edge===2||w.edge===3){
   const b=1.18,t=2.28,l=L*.11,r=L*.9,d=.05,e=.055;
   w.wall("panel","mulyanskaPavilionGlazing","glass2",l,r,b,t,d+.003);
   w.wall("frameL","mulyanskaPavilionWhiteFrame","frame",l-e,l,b-e,t+e,d);
   w.wall("frameR","mulyanskaPavilionWhiteFrame","frame",r,r+e,b-e,t+e,d);
   w.wall("frameB","mulyanskaPavilionWhiteFrame","frame",l,r,b-e,b,d);
   w.wall("frameT","mulyanskaPavilionWhiteFrame","frame",l,r,t,t+e,d);
   if(w.lod!=="far")w.wall("join","mulyanskaPavilionMullion","frame",L*.51-.033,L*.51+.033,b,t,d+.011);
  }
  if(w.lod!=="far")for(let i=0;i<5;i++){
   const h=.52+i*.12;
   w.wall("rib"+i,"mulyanskaBlueSidingJoint","darkBlue",.006,L-.006,h,h+.011,.017);
  }
 },
});
export const owner={...survey,card:{...survey.card,category:"Пермь / Кондратово / Строения"}};
