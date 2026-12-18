import source from "./g6457134482.json";
import {archiveOwner} from "./source-shell";
import {shosseynayaTimberFrontage as detail} from "./timber-6457134482-frontage";
import type {Survey} from "../../../../../construction/observed-model";
const archive=archiveOwner(source);
export const owner={...archive,place:(s:Survey,mode:"archive"|"panorama"="archive")=>mode==="archive"?archive.place(s):detail.place(s,mode),
 card:{...detail.card,id:archive.card.id}};
