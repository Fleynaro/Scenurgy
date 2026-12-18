import type {Survey} from "../../../../../construction/observed-model";
import {vodoprovodnayaThree} from "./g105894263";
import {vodoprovodnayaThreeOne} from "./g6763971994";
import {terminalFrontWalkBounds,drawTerminalFrontWalk} from "./walk";
type Box=readonly [number,number,number,number];
export const vodoprovodnayaEndOwners=[vodoprovodnayaThree,vodoprovodnayaThreeOne] as const;
export const vodoprovodnayaEndFrontCards=vodoprovodnayaEndOwners.map(o=>o.card);
const boxes:Record<string,Box>={};
for(const m of [...vodoprovodnayaEndOwners.map(o=>o.frame.cellBounds),terminalFrontWalkBounds])
 for(const [id,b] of Object.entries(m)){
  const a=boxes[id];boxes[id]=a?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:b;
 }
export const vodoprovodnayaEndFrontBounds=Object.freeze(boxes);
export function drawVodoprovodnayaEndFront(s:Survey,cell?:string,showArchiveShells=true,detailed=true){
 drawTerminalFrontWalk(s,cell);
 if(!showArchiveShells)return;
 for(const o of vodoprovodnayaEndOwners)o.place(s,cell,detailed);
}