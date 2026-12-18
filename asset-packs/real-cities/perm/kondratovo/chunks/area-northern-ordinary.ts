import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {northNineteenGarages} from "./15-21490-9902/surveyed-houses/north-nineteen-garages";
import {northLongLowShell} from "./15-21490-9902/surveyed-houses/north-long-service-shell";
import {northGreyLowBrick} from "./15-21490-9902/surveyed-houses/north-grey-low-brick";
import {northRedBandedBrick} from "./15-21490-9902/surveyed-houses/north-banded-red-brick";
import {northPublicHallOneA} from "./15-21490-9902/surveyed-houses/north-one-a-public-hall";
import {northBlueSmallPavilion} from "./15-21490-9902/surveyed-houses/north-blue-small-pavilion";
import {northBlindOchreBlock} from "./15-21490-9903/surveyed-houses/north-blind-ochre-block";
const entries={
 "3695014464":northNineteenGarages,
 "1580613074":northLongLowShell,
 "1580615934":northGreyLowBrick,
 "1580615994":northRedBandedBrick,
 "57228590":northPublicHallOneA,
 "3319951865":northBlueSmallPavilion,
 "105867266":northBlindOchreBlock,
} as const;
export const northernOrdinaryIds=["3695014464","1580613074","1580615934","1580615994","57228590","3319951865","105867266"] as const;
export const northernOrdinaryByGroup:Readonly<Record<string,(typeof entries)[keyof typeof entries]|undefined>>=entries;
const ordered=northernOrdinaryIds.map(id=>entries[id]);
export const northernOrdinaryCards=ordered.map(asset=>asset.card);
export function drawNorthernOrdinary(draw:Survey,mode:StudyHeightMode="panorama"){
 const facts=ordered.map(asset=>asset.place(draw,mode));
 return {northOrdinaryBuildings:ordered.length,northOrdinaryVolumes:facts.reduce((n,x)=>n+x.sourceVolumes,0),
   northOrdinaryVisibleViews:facts.reduce((n,x)=>n+x.facadeObservations,0),
   northOrdinaryResidentialDoors:facts.reduce((n,x)=>n+x.anchoredDoors,0)};
}
