import source from "./g5197384206.json";
import {archiveOwner} from "./source-shell";
import {vodoprovodnayaStripedTower as detail} from "./tower-5197384206-frontage";
import {drawVodoprovodnayaStripedSite} from "./vodoprovodnaya-stripe-site";
import type {Survey} from "../../../../../construction/observed-model";
const archive=archiveOwner(source);
export const owner={...archive,place:(s:Survey,mode:"archive"|"panorama"="archive")=>{
 if(mode==="archive")return archive.place(s);
 drawVodoprovodnayaStripedSite(s);
 return detail.place(s);
},
 card:{...detail.card,id:archive.card.id}};
