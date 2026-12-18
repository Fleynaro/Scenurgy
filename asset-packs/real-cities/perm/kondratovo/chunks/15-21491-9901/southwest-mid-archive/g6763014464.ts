import source from "./g6763014464.json";
import {archiveOwner} from "./source-shell";
import {vodoprovodnayaCoatedFrontage as detail} from "./coated-6763014464-frontage";
import type {Survey} from "../../../../../construction/observed-model";
const archive=archiveOwner(source);
export const owner={...archive,place:(s:Survey,mode:"archive"|"panorama"="archive")=>mode==="archive"?archive.place(s):detail.place(s),
 card:{...detail.card,id:archive.card.id}};
