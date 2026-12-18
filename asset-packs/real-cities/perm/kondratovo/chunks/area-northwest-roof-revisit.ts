import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {northwestSixtyFourBlueGable} from "./15-21490-9902/surveyed-houses/nw-sixty-four-blue-gable";
import {northwestEighteenGreenRidge} from "./15-21490-9902/surveyed-houses/nw-eighteen-green-ridge";
import {northwestThirteenARedHip} from "./15-21490-9902/surveyed-houses/nw-thirteen-a-red-hip";
export const northwestRoofRevisitIds=["2048267370","1580473654","1580473324"] as const;
const owners={"2048267370":northwestSixtyFourBlueGable,"1580473654":northwestEighteenGreenRidge,"1580473324":northwestThirteenARedHip} as const;
export const northwestRoofRevisitByGroup:Readonly<Record<string,(typeof owners)[keyof typeof owners]|undefined>>=owners;
export const northwestRoofRevisitCards=northwestRoofRevisitIds.map(id=>owners[id].card);
export function drawNorthwestRoofRevisit(d:Survey,mode:StudyHeightMode="panorama"){
 const facts=northwestRoofRevisitIds.map(id=>owners[id].place(d,mode));
 return {northwestRoofBuildings:facts.length,northwestRoofSourceVolumes:facts.reduce((n,p)=>n+p.sourceVolumes,0),
   northwestRoofObservations:facts.reduce((n,p)=>n+p.facadeObservations,0),northwestRoofDoors:facts.reduce((n,p)=>n+p.anchoredDoors,0)};
}
