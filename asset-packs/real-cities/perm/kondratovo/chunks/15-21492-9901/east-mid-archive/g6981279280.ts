import source from "./g6981279280.json";
import {archiveOwner} from "./source-shell";
import {drawEastSmallPublic} from "./observed-east-small-public";
import {Survey} from "../../../../../construction/observed-model";
const archive=archiveOwner(source);
export const owner={
 ...archive,
 place:(s:Survey,mode:"panorama"|"archive"="panorama",detail=true)=>
  !detail||mode==="archive"?archive.place(s,mode,detail):drawEastSmallPublic(s,source,"service"),
 card:{...archive.card,build:(v:Parameters<typeof archive.card.build>[0])=>{
  const s=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");
  return s.model(drawEastSmallPublic(s,source,"service",true));
 }},
};
