import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {northBlueHipKiosk} from "./15-21490-9902/surveyed-houses/north-blue-hip-kiosk";
import {northWhiteHipOutbuilding} from "./15-21490-9902/surveyed-houses/north-white-hip-outbuilding";
import {fiveBStorefronts} from "./15-21490-9903/surveyed-houses/shop-five-b-split";
export const smallFrontageIds=["3319952095","6799052784","1592679997"] as const;
const owners={"3319952095":northBlueHipKiosk,"6799052784":northWhiteHipOutbuilding,"1592679997":fiveBStorefronts} as const;
export const smallFrontageByGroup:Readonly<Record<string,(typeof owners)[keyof typeof owners]|undefined>>=owners;
export const smallFrontageCards=smallFrontageIds.map(id=>owners[id].card);
export function drawSmallFrontages(d:Survey,mode:StudyHeightMode="panorama"){
  const facts=smallFrontageIds.map(id=>owners[id].place(d,mode));
  return {smallFrontages:facts.length,volumes:facts.reduce((n,f)=>n+f.sourceVolumes,0),
    photoObservations:facts.reduce((n,f)=>n+f.facadeObservations,0),doors:facts.reduce((n,f)=>n+f.anchoredDoors,0)};
}
