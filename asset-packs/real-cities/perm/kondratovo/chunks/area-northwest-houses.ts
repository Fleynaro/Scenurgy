import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {northwestSeventeenSiding} from "./15-21490-9902/surveyed-houses/nw-seventeen-siding";
import {northwestSevenACrossed} from "./15-21490-9902/surveyed-houses/nw-seven-a-crossed";
import {northwestSevenBrick} from "./15-21490-9902/surveyed-houses/nw-seven-brick";
export const northwestHouseIds=["1580473604","2048267090","1580457014"] as const;
const owners={"1580473604":northwestSeventeenSiding,"2048267090":northwestSevenACrossed,"1580457014":northwestSevenBrick} as const;
export const northwestHouseByGroup:Readonly<Record<string,(typeof owners)[keyof typeof owners]|undefined>>=owners;
export const northwestHouseCards=northwestHouseIds.map(id=>owners[id].card);
export function drawNorthwestHouses(d:Survey,mode:StudyHeightMode="panorama"){
 const facts=northwestHouseIds.map(id=>owners[id].place(d,mode));
 return {northwestHouses:facts.length,northwestSourceVolumes:facts.reduce((n,p)=>n+p.sourceVolumes,0),
  northwestObservations:facts.reduce((n,p)=>n+p.facadeObservations,0),northwestDoors:facts.reduce((n,p)=>n+p.anchoredDoors,0)};
}
