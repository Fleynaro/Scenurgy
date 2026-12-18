import type {Survey,XZ} from "../../../../../construction/observed-model";
import type {SourceShell} from "../kamskaya-south-frontages/facade-frame";
import {drawKamskayaNineteen} from "./kamskaya-19-105885324";
import {drawKamskayaTwentyOne} from "./kamskaya-21-105857809";
export {kamskayaWestRowEvidence} from "./row-frame";

export function drawKamskayaWestRow(d:Survey,id:string,g:SourceShell,o:XZ):boolean{
 if(id==="105885324")return drawKamskayaNineteen(d,g,o);
 if(id==="105857809")return drawKamskayaTwentyOne(d,g,o);
 return false;
}