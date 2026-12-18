import type {Survey} from "../../../../../construction/observed-model";
import {owner as g4292480328} from "./g4292480328";
import {owner as g4556209861} from "./g4556209861";
import {owner as g4595906213} from "./g4595906213";
import {owner as g4622388623} from "./g4622388623";
import {owner as g4622394713} from "./g4622394713";
import {owner as g6166030229} from "./g6166030229";
import {owner as g6981279280} from "./g6981279280";
import {owner as g6984818400} from "./g6984818400";
import {owner as g5170196486} from "../east-mid-supplement/g5170196486";
import {owner as g6793837554} from "../east-mid-supplement/g6793837554";
import {owner as g6799066504} from "../east-mid-supplement/g6799066504";
import {owner as g6799068504} from "../east-mid-supplement/g6799068504";
import {owner as g6986103190} from "../east-mid-supplement/g6986103190";
import {owner as g7075335830} from "../east-mid-supplement/g7075335830";
import supplementalSurvey from "../east-mid-supplement/survey.json";
import survey from "./survey.json";

const owners={"4292480328":g4292480328,"4556209861":g4556209861,"4595906213":g4595906213,"4622388623":g4622388623,
 "4622394713":g4622394713,"6166030229":g6166030229,"6981279280":g6981279280,"6984818400":g6984818400,
 "5170196486":g5170196486,"6793837554":g6793837554,"6799066504":g6799066504,"6799068504":g6799068504,
 "6986103190":g6986103190,"7075335830":g7075335830} as const;
type Id=keyof typeof owners;
type Box=readonly [number,number,number,number];
const boxes:Record<string,Box>={};
const idsByCell:Record<string,Id[]>={};
for(const [id,entry] of Object.entries({...survey,...supplementalSurvey})){
 const cell=entry.ownerCell;
 (idsByCell[cell]??=[]).push(id as Id);
 const [x,z,X,Z]=entry.bboxCm;
 const b:Box=[x!/100-.001,z!/100-.001,X!/100+.001,Z!/100+.001],a=boxes[cell];
 boxes[cell]=a?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:b;
}
export const eastMidDistrictBounds=Object.freeze(boxes);
export const eastMidDistrictCards=Object.values(owners).map(o=>o.card);
export function drawEastMidDistrict(s:Survey,cell?:string,detail=true):number{
 const ids=(cell===undefined?Object.keys(owners):idsByCell[cell]??[]) as readonly Id[];
 for(const id of ids)owners[id].place(s,"panorama",detail);
 return ids.length;
}
