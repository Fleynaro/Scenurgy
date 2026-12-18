import type {Survey} from "../../../../../construction/observed-model";
import {house2125322591} from "./house-2125322591";
import {house2125322701} from "./house-2125322701";
import {house2125322781} from "./house-2125322781";
import {house2125322851} from "./house-2125322851";
export const observedStroiteleyHouses=[house2125322591,house2125322701,house2125322781,house2125322851] as const;
/** Suppress the matching old envelopes only when dispatching these observed replacements. */
export const observedStroiteleySourceIds:ReadonlySet<string>=new Set(observedStroiteleyHouses.map(b=>b.id));
type Box=readonly [number,number,number,number];
/** Expanded limits for small porch pieces and facade trim; physical game owner stays stable. */
export const observedStroiteleyBounds=Object.freeze(observedStroiteleyHouses.reduce<Record<string,Box>>((acc,b)=>{
 const [x,z,X,Z]=b.bounds,a=acc[b.cell];
 acc[b.cell]=a?[Math.min(x,a[0]),Math.min(z,a[1]),Math.max(X,a[2]),Math.max(Z,a[3])]:b.bounds;return acc;
},{}));
/** Full scene or one immutable gameplay owner. @param d destination metric Survey.
 * @param cell omitted for the four distinct buildings. @returns authored building count. */
export function drawObservedStroiteley(d:Survey,cell?:string):number{
 let n=0;
 for(const b of observedStroiteleyHouses)if(cell===undefined||cell===b.cell){b.place(d);n++;}
 return n;
}
