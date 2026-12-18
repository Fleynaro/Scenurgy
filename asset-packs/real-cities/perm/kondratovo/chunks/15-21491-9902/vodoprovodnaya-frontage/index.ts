
import type {Survey} from "../../../../../construction/observed-model";
import {drawVodoprovodnayaHousing,vodoprovodnayaHousingBounds,vodoprovodnayaHousingCard} from "./g5651297277";
import {drawVodoprovodnayaShelter,shelterBounds,vodoprovodnayaShelterCard} from "./g6982540800";
import {drawVodoprovodnayaWalk,vodoprovodnayaWalkBounds} from "./walk";
type Box=readonly [number,number,number,number];
const boxes:Record<string,Box>={};
for(const [id,b] of [...Object.entries(vodoprovodnayaHousingBounds),...Object.entries(shelterBounds),...Object.entries(vodoprovodnayaWalkBounds)]){
 const a=boxes[id];boxes[id]=a?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:b;
}
export const vodoprovodnayaFrontageBounds=Object.freeze(boxes);
export const vodoprovodnayaFrontageCards=[vodoprovodnayaHousingCard,vodoprovodnayaShelterCard] as const;
export function drawVodoprovodnayaFrontage(s:Survey,cell?:string,showArchiveShells=true,detailed=true){
 drawVodoprovodnayaWalk(s,cell);
 if(!showArchiveShells)return;
 drawVodoprovodnayaHousing(s,cell,detailed);
 if(detailed)drawVodoprovodnayaShelter(s,cell);
}
