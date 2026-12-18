import {house2125322591} from "./2125322591";
import {house2125322701} from "./2125322701";
import {house2125322781} from "./2125322781";
import {house2125322851} from "./2125322851";
import {drawShell} from "./shell";
import type {Survey} from "../../../../../construction/observed-model";
/** North-west sector of the new expansion, not the pre-existing NW quadrant in the old centre. */
export const northwestRowHomes=[house2125322591,house2125322701,house2125322781,house2125322851];
type Box=[number,number,number,number];
/** Single owner per house; the true box may extend into a neighbouring 96m cell. */
export const northwestRowBounds:Readonly<Record<string,Box>>=Object.freeze(northwestRowHomes.reduce<Record<string,Box>>((acc,house)=>{
 const [x,z,X,Z]=house.data.bounds as Box,old=acc[house.cell];
 acc[house.cell]=old?[Math.min(old[0],x),Math.min(old[1],z),Math.max(old[2],X),Math.max(old[3],Z)]:[x,z,X,Z];return acc;
},{}));
/** Identical full/overview and streamed ownership; source geometry is inexpensive at every LOD. */
export function drawNorthwestResidentialRow(d:Survey,cell?:string){let n=0;for(const house of northwestRowHomes){
 if(!cell||cell===house.cell){drawShell(d,house.data);n++;}
}return n;}

