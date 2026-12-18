import source from "./g6799076744.json";
import {archiveOwner} from "./source-shell";
import {shosseynayaBlueWoodFrontage as detail} from "./bluewood-6799076744-frontage";
import type {Survey} from "../../../../../construction/observed-model";
const archive=archiveOwner(source);
export const owner={...archive,place:(s:Survey,mode:"archive"|"panorama"="archive")=>mode==="archive"?archive.place(s):detail.place(s),
 card:{...detail.card,id:archive.card.id}};
