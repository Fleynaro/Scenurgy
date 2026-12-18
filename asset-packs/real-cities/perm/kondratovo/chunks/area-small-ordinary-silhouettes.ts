import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {smallLogTop} from "./15-21490-9902/surveyed-houses/small-log-top";
import {smallRustVolume} from "./15-21490-9902/surveyed-houses/small-rust-volume";
import {northFifteenAHip} from "./15-21490-9902/surveyed-houses/north-fifteen-a-hip";
import {shortGreyWing} from "./15-21490-9902/surveyed-houses/short-grey-wing";
import {eastOrangeStreetBox} from "./15-21491-9902/surveyed-houses/east-orange-street-box";
export const ordinarySilhouetteIds=["6799072834","4346531936","3904205980","2048267340","4137120736"] as const;
const owners={"6799072834":smallLogTop,"4346531936":smallRustVolume,"3904205980":northFifteenAHip,
 "2048267340":shortGreyWing,"4137120736":eastOrangeStreetBox} as const;
export const ordinarySilhouetteByGroup:Readonly<Record<string,(typeof owners)[keyof typeof owners]|undefined>>=owners;
export const ordinarySilhouetteCards=ordinarySilhouetteIds.map(id=>owners[id].card);
export function drawOrdinarySilhouettes(d:Survey,mode:StudyHeightMode="panorama"){
 const facts=ordinarySilhouetteIds.map(id=>owners[id].place(d,mode));
 return {ordinarySilhouettes:facts.length,ordinarySilhouetteVolumes:facts.reduce((a,b)=>a+b.sourceVolumes,0),
  ordinarySilhouetteObservations:facts.reduce((a,b)=>a+b.facadeObservations,0),ordinarySilhouetteDoors:facts.reduce((a,b)=>a+b.anchoredDoors,0)};
}
