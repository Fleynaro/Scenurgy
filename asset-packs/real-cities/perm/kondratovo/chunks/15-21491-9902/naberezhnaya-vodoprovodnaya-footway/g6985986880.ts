import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import source from "./g6985986880.source.json";

/** Separate dark low volume beside the red shed. Lower openings are occluded. */
export const darkRoadsideShed=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово — тёмная хозяйственная постройка у Водопроводной",
 category:"Дома",description:"Тёмный верх и серо-коричневая плоскость. План и высота из исходного архива; скрытые двери и окна не додуманы.",
 witnesses:["1408458330_648957815_23_1758789065","1408460364_648955647_23_1758789062"],
 mainInk:"umber",base:"seamConcrete",roof:"weatheredAnthraciteRoof",partNamespace:"kondratovo.vodFootwaySheds",
 draw(w,m){
  if(m==="archive"||w.outward[0]>-.42||w.length<4||w.lod==="far")return;
  w.wall("darkEave","roofFascia","door",.075,w.length-.075,2.77,2.96,.014);
 },
});