import type {Survey} from "../../../../../construction/observed-model";
import {industrial1562720919} from "./g1562720919";
import {industrial1562720920} from "./g1562720920";
import {industrial1562720913} from "./g1562720913";
import {drawIndustrialFrontEdge,industrialFrontEdgeBounds} from "./public-edge";
type Box=readonly [number,number,number,number];
export const industrialFrontageBuildings=[industrial1562720919,industrial1562720920,industrial1562720913] as const;
export const industrialFrontageCards=industrialFrontageBuildings.map(b=>b.card);
const boxes:Record<string,Box>={};
for(const m of [...industrialFrontageBuildings.map(b=>b.cellBounds),industrialFrontEdgeBounds])
 for(const [id,b] of Object.entries(m)){
  const a=boxes[id];boxes[id]=a?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:b;
 }
export const industrialFrontageBounds=Object.freeze(boxes);
export function drawIndustrialFrontage(s:Survey,cell?:string,showArchiveShells=true,detailed=true){
 drawIndustrialFrontEdge(s,cell);
 if(!showArchiveShells)return;
 for(const p of industrialFrontageBuildings)p.place(s,cell,detailed);
}