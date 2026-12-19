import type {Survey,XZ} from "../../../../../construction/observed-model";
import type {WestKamskayaShape} from "./index";
import {sheetShell} from "./quadrilateral-shell";
export const sheetId="4346476106";
/** Low sheet roof seen above the opaque street screen at 2608; hidden openings are unknown. */
export function drawSheetShed(s:Survey,g:WestKamskayaShape,o:XZ){
 if(g.walls.length!==4||g.tops.length!==2||g.plans.length||Math.abs((g.walls[0]?.[2]??0)+263.168)>.004||g.tops.some(t=>t[0]!==3))return false;
 const k="kondratovo.west-kamskaya.observed.b"+sheetId;
 // The photographed low eave is on the long street edge, not the rear wall.
 const street=g.walls[3]!,x=street[2]!,z=street[3]!,dx=street[4]!-x,dz=street[5]!-z,len=Math.hypot(dx,dz);
 const h=(X:number,Z:number)=>1.54+.12*((X-x)*-dz+(Z-z)*dx)/len;
 sheetShell(s,g,o,k,"agedBrownRibbedMetal","weatheredAnthraciteRoof",h);
 return true;
}
