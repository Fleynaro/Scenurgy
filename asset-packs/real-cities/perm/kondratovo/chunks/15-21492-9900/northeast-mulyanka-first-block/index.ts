import type {Survey} from "../../../../../construction/observed-model";
import {drawSourceBeds,mulyankaFirstBlockCellBounds} from "./geometry";
import {block5413008086} from "./house-5413008086";
import {block5413011396} from "./house-5413011396";
import {block5170197746} from "./house-5170197746";
import {block6981208850} from "./house-6981208850";
import {block6982546500} from "./house-6982546500";

export {mulyankaFirstBlockCellBounds};
export function drawNortheastMulyankaFirstBlock(s:Survey,cell?:string,showArchiveShells=true,detail=true):number{
 drawSourceBeds(s,cell,detail);
 if(!showArchiveShells)return 0;
 return [block5413008086,block5413011396,block5170197746,block6981208850,block6982546500].reduce((n,b)=>n+Number(b(s,cell,detail)),0);
}
