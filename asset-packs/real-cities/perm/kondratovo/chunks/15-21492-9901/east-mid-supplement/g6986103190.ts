import source from "./g6986103190.json";
import {archiveOwner} from "./source-shell";
import {drawEastSmallPublic} from "../east-mid-archive/observed-east-small-public";
import {observedCard,Survey} from "../../../../../construction/observed-model";

const archive=archiveOwner(source);
export const owner={
 place:(s:Survey,mode:"panorama"|"archive"="panorama",detail=true)=>
  mode==="archive"||!detail?archive.place(s,"archive",false):drawEastSmallPublic(s,source,"retailUtility"),
 card:observedCard("perm-kondratovo-archive-6986103190","Серый служебный блок возле торгового проезда",
 "Пермь / Кондратово / Постройки","Светло-серая обшивка видимой стороны; основание, кровля и высота исходные.",
 lod=>{const s=new Survey(lod);return s.model(drawEastSmallPublic(s,source,"retailUtility",true));})
};
