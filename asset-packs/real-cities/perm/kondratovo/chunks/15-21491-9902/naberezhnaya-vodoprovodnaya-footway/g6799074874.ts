import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import source from "./g6799074874.source.json";

/** Small rust-red roadside metal volume, independently identifiable from three stations. */
export const redRoadsideShed=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово — красная хозяйственная постройка у Водопроводной",
 category:"Дома",description:"Исходный контур и высота, различимый ржаво-красный фасад. Скрытые проёмы не добавлены.",
 witnesses:["1408458330_648957815_23_1758789065","1408460364_648955647_23_1758789062","1408462601_648953289_23_1758789059"],
 mainInk:"terra",base:"seamConcrete",roof:"brownSlateRoof",partNamespace:"kondratovo.vodFootwaySheds",
 draw(w,m){
  if(m==="archive"||w.outward[0]>-.42||w.length<4||w.lod==="far")return;
  w.wall("mutedEave","metalFascia","umber",.06,w.length-.06,2.77,2.97,.012);
  const n=w.lod==="near"?8:4;
  for(let i=1;i<n;i++){
   const x=w.length*i/n;
   w.wall("sheet"+i,"sheetJoint","deepBrick",x-.014,x+.014,.49,2.79,.019);
  }
 },
});