import source from "./g6457134602.json";
import {archiveOwner} from "./source-shell";
import {shosseynayaLeanFrontage as detail} from "./lean-6457134602-frontage";
import type {Survey} from "../../../../../construction/observed-model";
const archive=archiveOwner(source);
export const owner={...archive,place:(s:Survey,mode:"archive"|"panorama"="archive")=>mode==="archive"?archive.place(s):detail.place(s),
 card:{...detail.card,id:archive.card.id}};
