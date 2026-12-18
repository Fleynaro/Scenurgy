import type {GalleryBuilder} from "@scenurgy/asset-sdk";
import {observedCard} from "../../../construction/observed-model";
import {nativeModel} from "../native-frame";
import {northwestRoadInspectors} from "../stream/roads-nw";

/** These cards inspect source-owned road segments without adding any geometry
 * to the main district. Their loaders never fetch a provider or a panorama. */
export const roadInspectionCards:readonly GalleryBuilder[]=Object.entries(northwestRoadInspectors).map(([id,load])=>({
  ...observedCard("perm-kondratovo-road-"+id,"Дорога "+id,"Пермь / Кондратово / Улицы",
    "Отдельный участок по карте в масштабе 1:1. Ширина по классу дороги, не обмер.",()=>({meshes:[]})),
  build:async v=>nativeModel(await (await load()).card.build(v)),
}));
