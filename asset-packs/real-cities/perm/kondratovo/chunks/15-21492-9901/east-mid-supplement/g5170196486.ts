import source from "./g5170196486.json";
import {archiveOwner} from "./source-shell";
import {drawEastCivicSchool} from "./observed-school";
import {observedCard,Survey} from "../../../../../construction/observed-model";

const archive=archiveOwner(source);
export const owner={
 place:(s:Survey,mode:"panorama"|"archive"="panorama",detail=true)=>
  mode==="archive"||!detail?archive.place(s,"archive",false):drawEastCivicSchool(s,source),
 card:observedCard("perm-kondratovo-archive-5170196486","Восточный общественный корпус: бело-синий фасад",
  "Пермь / Кондратово / Здания","Западный фасад и видимое северное крыло сверены с четырьмя панорамами. Архивные контур и внутренний двор сохранены.",
  lod=>{const s=new Survey(lod);return s.model(drawEastCivicSchool(s,source,true));})
};
