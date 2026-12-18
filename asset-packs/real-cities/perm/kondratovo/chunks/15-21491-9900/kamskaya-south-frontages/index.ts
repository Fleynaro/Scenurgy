import type {Survey,XZ} from "../../../../../construction/observed-model";
import type {SourceShell} from "./facade-frame";
import {drawSouthKamskayaGrocery,southKamskayaGrocery} from "./grocery-105885972";
import {drawSouthKamskayaRedUtility,southKamskayaRedUtility} from "./red-utility-4335168960";
import {drawSouthKamskayaGlazedTower,southKamskayaGlazedTower} from "./glazed-tower-5650956557";
import {drawSouthKamskayaLowStore,southKamskayaLowStore} from "./storefront-6064055209";

export const southKamskayaFrontageEvidence=[
 southKamskayaGrocery,southKamskayaRedUtility,southKamskayaGlazedTower,southKamskayaLowStore,
] as const;

export function drawKamskayaSouthFrontage(s:Survey,id:string,g:SourceShell,o:XZ):boolean{
 switch(id){
  case southKamskayaGrocery.id:return drawSouthKamskayaGrocery(s,g,o);
  case southKamskayaRedUtility.id:return drawSouthKamskayaRedUtility(s,g,o);
  case southKamskayaGlazedTower.id:return drawSouthKamskayaGlazedTower(s,g,o);
  case southKamskayaLowStore.id:return drawSouthKamskayaLowStore(s,g,o);
  default:return false;
 }
}
