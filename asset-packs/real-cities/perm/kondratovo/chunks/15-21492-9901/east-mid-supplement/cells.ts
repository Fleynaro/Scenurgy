import type {Survey} from "../../../../../construction/observed-model";
import {eastMidSupplementLoads} from "./loads";

/** Complete source groups are assigned exactly once, by their ENU bounds center. */
export const eastMidSupplementOwnersByCell:Readonly<Record<string,readonly string[]>>={
 "x10-z9":["6799068504"],"x10-z10":["6793837554"],"x10-z11":["6986103190"],
 "x13-z8":["7075335830"],"x13-z10":["5170196486","6799066504"],
};
export async function drawEastMidSupplementCell(s:Survey,cell:string,mode:"archive"|"panorama"="archive"){
 const ids=eastMidSupplementOwnersByCell[cell]??[];
 for(const place of await Promise.all(ids.map(id=>eastMidSupplementLoads[id]!())))place(s,mode);
 return ids.length;
}
