import source from "./g4804172896.json";
import {archiveOwner} from "./source-shell";
import {vodoprovodnayaTowerFrontage as detail} from "./tower-4804172896-frontage";
import type {Survey} from "../../../../../construction/observed-model";
const archive=archiveOwner(source);
/** Refines the visible facade without replacing the untouched source asset mode. */
export const owner={...archive,place:(s:Survey,mode:"archive"|"panorama"="archive")=>mode==="archive"?archive.place(s):detail.place(s,mode),
 card:{...detail.card,id:archive.card.id}};
