import {houseEightA} from "./surveyed-houses/eight-a";
import {houseEightB} from "./surveyed-houses/eight-b";
import {houseTwentyTwo} from "./surveyed-houses/twenty-two";
import type {Survey} from "../../../../construction/observed-model";
import type {HeightMode} from "./../15-21490-9903/houses/vertical-survey";
const owners=[houseEightA,houseEightB,houseTwentyTwo] as const;
export const northHousingSourceIds=["105880591","105900457","1580516314"] as const;
export const northHousingCards=owners.map(owner=>owner.card);
export function drawNorthHousing(draw:Survey,mode?:HeightMode){
  const facts=owners.map(owner=>owner.place(draw,mode));
  return {northBuildings:owners.length,northVolumes:facts.reduce((sum,f)=>sum+f.sourceVolumes,0),
    northFacadeStations:facts.reduce((sum,f)=>sum+f.facadeObservations,0),northResidentialDoors:facts.reduce((sum,f)=>sum+f.anchoredDoors,0)};
}
