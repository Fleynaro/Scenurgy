import source from "./g5733078437.json";
import {archiveOwner} from "./source-shell";
import {vodoprovodnayaWestCourtTower as detail} from "./tower-5733078437-frontage";
import type {Survey} from "../../../../../construction/observed-model";
const archive=archiveOwner(source);
export const owner={...archive,place:(s:Survey,mode:"archive"|"panorama"="archive")=>mode==="archive"?archive.place(s):detail.place(s),
 card:{...detail.card,id:archive.card.id}};
