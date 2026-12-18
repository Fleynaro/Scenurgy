import type {Survey} from "../../../construction/observed-model";
import {southwestMidLoads,southwestMidOwnerCells} from "./15-21491-9901/southwest-mid-archive/cells";
import {drawSouthwestMidOverview} from "./15-21491-9901/southwest-mid-archive/overview";
import survey from "./15-21491-9901/southwest-mid-archive/survey.json";

type Box=readonly [number,number,number,number];
const boxes:Record<string,Box>={};
for(const [id,entry] of Object.entries(survey.owners)){
 const [x,z,X,Z]=entry.bboxCm,cell=entry.ownerCell;
 if(!southwestMidOwnerCells[cell]?.includes(id))throw Error("Missing archive cell for southwest owner "+id);
 const b:Box=[x!/100-.001,z!/100-.001,X!/100+.001,Z!/100+.001],a=boxes[cell];
 boxes[cell]=a?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:b;
}
export const bulkDistrictCellBounds=Object.freeze(boxes);


/** Load source-backed full shells only for requested cells; one explicit opt-out
 * when assembling the complete desktop preview results in an all-owner pass. */
export async function drawBulkDistrictOwners(s:Survey,cell?:string,mode:"archive"|"panorama"="panorama"):Promise<number>{
 const ids=cell===undefined?Object.keys(southwestMidLoads):southwestMidOwnerCells[cell]??[];
 for(const place of await Promise.all(ids.map(id=>southwestMidLoads[id]!())))place(s,mode);
 return ids.length;
}
export const drawBulkDistrictOverview=drawSouthwestMidOverview;
