import type {Survey} from "../../../../../construction/observed-model";
import type {Bounds} from "./survey-home";
import {g1562720968} from "./g1562720968";
import {g1562720972} from "./g1562720972";
import {g4556209091} from "./g4556209091";
import {g5650946687} from "./g5650946687";
import {g6013127916} from "./g6013127916";

import {g6708719854} from "./g6708719854";
import {drawSadovyiWalk,sadovyiWalkBounds} from "./sadovyi-walk";
export const yablokovaHousingStrip=[g1562720968,g1562720972,g4556209091,g5650946687,g6013127916,g6708719854] as const;
const extents:Record<string,Bounds>={...sadovyiWalkBounds};
for(const {cell,bounds:b} of yablokovaHousingStrip){
 const a=extents[cell];
 extents[cell]=a?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:b;
}
export const yablokovaHousingCellBounds=Object.freeze(extents);

/** Emit each whole source group exactly once, in its deterministic owner cell.
 * Combined preview uses the same builders and independent source street surfaces. */
export function drawYablokovaHousingStrip(s:Survey,cell?:string,base=false){
 drawSadovyiWalk(s,cell);
 let count=0;for(const house of yablokovaHousingStrip)if(base?house.placeBase(s,cell):house.place(s,cell))count++;
 return count;
}