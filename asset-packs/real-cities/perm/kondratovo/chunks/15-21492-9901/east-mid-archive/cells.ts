import type {Survey} from "../../../../../construction/observed-model";
import {eastMidArchiveLoads} from "./loads";

/** Stable ownership by complete outer bounds, not by whether a wall touches a cell.
 * This module performs no source JSON import. The references for each cell are lazy. */
export const eastMidOwnersByCell:Readonly<Record<string,readonly string[]>>={
 "x11-z9":["6166030229"],"x11-z10":["4556209861"],
 "x11-z11":["4292480328","4595906213"],
 "x12-z10":["6984818400"],"x12-z11":["4622388623","4622394713","6981279280"],
};
export async function drawEastMidArchiveCell(s:Survey,cell:string,mode:"archive"|"panorama"="archive"){
 const ids=eastMidOwnersByCell[cell]??[];
 for(const place of await Promise.all(ids.map(id=>eastMidArchiveLoads[id]!())))place(s,mode);
 return ids.length;
}
