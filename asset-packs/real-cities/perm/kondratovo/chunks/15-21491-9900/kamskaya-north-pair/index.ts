import type {Survey,XZ} from "../../../../../construction/observed-model";
import type {SourceShell} from "../kamskaya-south-frontages/facade-frame";
import {drawKamskayaTenA} from "./kamskaya-10a-105881015";
import {drawKamskayaTwelve} from "./kamskaya-12-105877334";
export {kamskayaNorthPairEvidence} from "./source";

export function drawKamskayaNorthPair(d:Survey,id:string,g:SourceShell,o:XZ):boolean{
 if(id==="105881015")return drawKamskayaTenA(d,g,o);
 if(id==="105877334")return drawKamskayaTwelve(d,g,o);
 return false;
}
