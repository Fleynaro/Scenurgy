import source from "./g4123504462.json";
import {archiveOwner} from "./source-shell";
import {shosseynayaSilverFrontage as detail} from "./silver-4123504462-frontage";
import {drawShosseynayaVisibleVerge} from "./shosseynaya-verge";
import type {Survey} from "../../../../../construction/observed-model";
const archive=archiveOwner(source);
export const owner={...archive,place:(s:Survey,mode:"archive"|"panorama"="archive")=>{
 if(mode==="archive")return archive.place(s);
 drawShosseynayaVisibleVerge(s);
 return detail.place(s);
},
 card:{...detail.card,id:archive.card.id}};
