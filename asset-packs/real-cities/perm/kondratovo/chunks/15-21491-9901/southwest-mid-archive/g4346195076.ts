import source from "./g4346195076.json";
import {archiveOwner} from "./source-shell";
import {shosseynayaZincFrontage as detail} from "./zinc-4346195076-frontage";
import type {Survey} from "../../../../../construction/observed-model";
const archive=archiveOwner(source);
export const owner={...archive,place:(s:Survey,mode:"archive"|"panorama"="archive")=>mode==="archive"?archive.place(s):detail.place(s),
 card:{...detail.card,id:archive.card.id}};
