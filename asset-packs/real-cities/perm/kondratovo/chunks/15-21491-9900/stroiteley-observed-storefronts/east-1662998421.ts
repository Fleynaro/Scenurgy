import type {Survey,XZ} from "../../../../../construction/observed-model";
import {shopWall,type ShopWall} from "./surface";
export const EastStoreObservation={id:"1662998421",refs:[1758789819,1758789826],row:332,sourceTop:6,observedFaces:[0,1]} as const;
/** Dated observed loading-side frontage, not a fictional public entrance. */
export function drawEastStoreWall(d:Survey,id:string,i:number,w:ShopWall,o:XZ){
 if(id!==EastStoreObservation.id||!EastStoreObservation.observedFaces.some(v=>v===i))return false;
 const k="kondratovo.stroiteley.east-store.wall"+i,f=shopWall(d,k,w,o),l=f.len;
 f.rect("yellowSheetMasonry","mustardPanel",0,l,.31,4.55);
 f.rect("concreteBase","seamConcrete",0,l,0,.31);
 f.rect("orangeRoofFascia","storeOrange",0,l,4.57,6);
 f.rect("blueGreyHorizontalBand","baseGray",0,l,3.85,4.57,.026);
 if(i===0){
  const A=l*.18,B=l*.73;
  f.rect("loadingDoorOuterFrame","shopCharcoal",A-.08,B+.08,.28,4.40,.035);
  f.rect("greenLoadingDoor","storefrontGreen",A,B,.31,4.18,.065);
  if(d.lod==="near")for(let x=A+.21;x<B;x+=.31)f.rect("verticalLoadingDoorJoint","faceGreen",x,x+.019,.32,4.18,.078);
  f.rect("sideDoorFrame","shopCharcoal",l*.76,l*.87,.22,3.66,.030);
  f.rect("sideDoorPanel","zinc",l*.776,l*.85,.23,3.60,.045);
  f.rect("upperFasciaSignBacking","storefrontGreen",l*.36,l*.65,4.78,5.08,.042);
 }
 return true;
}
