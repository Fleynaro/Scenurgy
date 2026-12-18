import source from "./g2001227067.json";
import {archiveOwner} from "./source-shell";
import {shosseynayaLogFrontage as detail} from "./log-2001227067-frontage";
import type {Survey} from "../../../../../construction/observed-model";
const archive=archiveOwner(source);
export const owner={...archive,place:(s:Survey,mode:"archive"|"panorama"="archive")=>mode==="archive"?archive.place(s):detail.place(s),
 card:{...detail.card,id:archive.card.id}};
