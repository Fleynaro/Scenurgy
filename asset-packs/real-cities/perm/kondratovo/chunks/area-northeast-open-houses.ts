import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {northeastFortyOneOchreHip} from "./15-21491-9902/surveyed-houses/northeast-forty-one-ochre-hip";
import {northeastFortyFivePaleGable} from "./15-21491-9902/surveyed-houses/northeast-forty-five-pale-gable";
export const openNortheastIds=["1580387494","3530479445"] as const;
const owners={"1580387494":northeastFortyOneOchreHip,"3530479445":northeastFortyFivePaleGable} as const;
export const openNortheastByGroup:Readonly<Record<string,(typeof owners)[keyof typeof owners]|undefined>>=owners;
export const openNortheastCards=openNortheastIds.map(id=>owners[id].card);
export function drawOpenNortheast(d:Survey,mode:StudyHeightMode="panorama"){
 const rows=openNortheastIds.map(id=>owners[id].place(d,mode));
 return {openNortheastHouses:rows.length,openNortheastParts:rows.reduce((a,b)=>a+b.sourceVolumes,0),
  openNortheastObservations:rows.reduce((a,b)=>a+b.facadeObservations,0),openNortheastDoors:rows.reduce((a,b)=>a+b.anchoredDoors,0)};
}
