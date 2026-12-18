import type {Survey} from "../../../../../construction/observed-model";
import {owner as g105902519} from "./g105902519";
import {owner as g105882374} from "./g105882374";
import {owner as g3187303217} from "./g3187303217";
import {owner as g6604238532} from "./g6604238532";
import {owner as g4713982753} from "./g4713982753";
import {owner as g105878937} from "./g105878937";
import {owner as g4713981683} from "./g4713981683";
import {owner as g4987247636} from "./g4987247636";
import {owner as g105859989} from "./g105859989";
import {owner as g105884744} from "./g105884744";
import {owner as g1580074274} from "./g1580074274";
export {drawEastResidentialGround,eastResidentialOwners,eastResidentialBounds,eastResidentialMetrics,eastResidentialSource} from "./geometry";
const owners=[g105859989,g105884744,g1580074274,g105878937,g4713981683,g4987247636,g105902519,g105882374,g3187303217,g6604238532,g4713982753];
export const eastResidentialCards=owners.map(q=>q.card);
export function drawEastResidentialHouses(s:Survey,cell?:string,showArchiveShells=true):number{
 return owners.reduce((n,owner)=>n+Number((showArchiveShells||owner.observed)&&owner.place(s,cell)),0);
}
