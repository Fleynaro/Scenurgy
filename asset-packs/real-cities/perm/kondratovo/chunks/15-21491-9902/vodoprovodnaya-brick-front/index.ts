import type {Survey} from "../../../../../construction/observed-model";
import {brickFourCard,brickFourFrame,drawBrickFour} from "./g1580375474";
import {podiumCard,podiumFrame,drawPodium} from "./g6342070266";
import {brickFrontWalkBounds,drawBrickFrontWalk} from "./walk";
type Box=readonly [number,number,number,number];
const boxes:Record<string,Box>={};
for(const m of [brickFourFrame.cellBounds,podiumFrame.cellBounds,brickFrontWalkBounds])
 for(const [id,b] of Object.entries(m)){
  const a=boxes[id];boxes[id]=a?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:b;
 }
export const vodoprovodnayaBrickFrontBounds=Object.freeze(boxes);
export const vodoprovodnayaBrickFrontCards=[brickFourCard,podiumCard] as const;
export function drawVodoprovodnayaBrickFront(s:Survey,cell?:string,showArchiveShells=true,detailed=true){
 drawBrickFrontWalk(s,cell);
 if(!showArchiveShells)return;
 drawBrickFour(s,cell,detailed);
 drawPodium(s,cell,detailed);
}