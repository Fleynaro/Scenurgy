import source from "./g4123371212.json";
import {archiveOwner} from "./source-shell";
import {vodoprovodnayaTallBlueFrontage as detail} from "./laminated-4123371212-frontage";
import type {Survey} from "../../../../../construction/observed-model";
const archive=archiveOwner(source);
export const owner={...archive,place:(s:Survey,mode:"archive"|"panorama"="archive")=>mode==="archive"?archive.place(s):detail.place(s),
 card:{...detail.card,id:archive.card.id}};
