import type {Survey} from "../../../../../construction/observed-model";
import {owner as g4292480328} from "./g4292480328";
import {owner as g4556209861} from "./g4556209861";
import {owner as g4595906213} from "./g4595906213";
import {owner as g4622388623} from "./g4622388623";
import {owner as g4622394713} from "./g4622394713";
import {owner as g6166030229} from "./g6166030229";
import {owner as g6981279280} from "./g6981279280";
import {owner as g6984818400} from "./g6984818400";
import {eastMidOwnersByCell} from "./cells";
import survey from "./survey.json";

const owners={"4292480328":g4292480328,"4556209861":g4556209861,"4595906213":g4595906213,"4622388623":g4622388623,
 "4622394713":g4622394713,"6166030229":g6166030229,"6981279280":g6981279280,"6984818400":g6984818400} as const;
type Id=keyof typeof owners;
type Box=readonly [number,number,number,number];
const boxes:Record<string,Box>={};
for(const [cell,ids] of Object.entries(eastMidOwnersByCell))for(const id of ids){
 const [x,z,X,Z]=survey[id as Id].bboxCm;
 const b:Box=[x!/100-.001,z!/100-.001,X!/100+.001,Z!/100+.001],a=boxes[cell];
 boxes[cell]=a?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:b;
}
export const eastMidDistrictBounds=Object.freeze(boxes);
export const eastMidDistrictCards=Object.values(owners).map(o=>o.card);
export function drawEastMidDistrict(s:Survey,cell?:string):number{
 const ids=(cell===undefined?Object.keys(owners):eastMidOwnersByCell[cell]??[]) as readonly Id[];
 for(const id of ids)owners[id].place(s);
 return ids.length;
}
