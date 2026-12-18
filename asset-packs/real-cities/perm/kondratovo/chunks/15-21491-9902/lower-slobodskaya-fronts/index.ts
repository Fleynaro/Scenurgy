import {drawSlobodskaya885,slobodskaya885Bounds,slobodskaya885Card} from "./g1580395064";
import {drawSlobodskaya962,slobodskaya962Bounds,slobodskaya962Card} from "./g1580382994";
import type {Survey} from "../../../../../construction/observed-model";
import {slobodskayaSeventeen} from "./g1580383034";
import {slobodskayaSixteen} from "./g1580384164";
import {drawLowerSlobodskayaFence,lowerSlobodskayaFenceBounds} from "./fence";
type Box=readonly [number,number,number,number];
export const lowerSlobodskayaOwners=[slobodskayaSeventeen,slobodskayaSixteen] as const;
export const lowerSlobodskayaCards=[...lowerSlobodskayaOwners.map(o=>o.card),slobodskaya962Card,slobodskaya885Card];
const boxes:Record<string,Box>={};
for(const m of [...lowerSlobodskayaOwners.map(o=>o.frame.cellBounds),lowerSlobodskayaFenceBounds,slobodskaya962Bounds,slobodskaya885Bounds])
 for(const [id,b] of Object.entries(m)){
  const a=boxes[id];boxes[id]=a?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:b;
 }
export const lowerSlobodskayaFrontBounds=Object.freeze(boxes);
export function drawLowerSlobodskayaFront(s:Survey,cell?:string,showArchiveShells=true,detailed=true){
 if(detailed){drawLowerSlobodskayaFence(s,cell);drawSlobodskaya962(s,cell,true,showArchiveShells);drawSlobodskaya885(s,cell);}
 if(!showArchiveShells)return;
 for(const o of lowerSlobodskayaOwners)o.draw(s,cell,detailed);
}