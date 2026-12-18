import source from "./g1580368184.json";
import {archiveOwner} from "./source-shell";
import {vodoprovodnayaBrickFrontage as detail} from "./brick-1580368184-frontage";
import type {Survey} from "../../../../../construction/observed-model";
const archive=archiveOwner(source);
export const owner={...archive,place:(s:Survey,mode:"archive"|"panorama"="archive")=>mode==="archive"?archive.place(s):detail.place(s),
 card:{...detail.card,id:archive.card.id}};
