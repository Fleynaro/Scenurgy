import {houseEightWest} from "./surveyed-houses/eight-west";
import {houseTwentyWest} from "./surveyed-houses/twenty-west";
import type {Survey} from "../../../../construction/observed-model";
import type {HeightMode} from "./houses/vertical-survey";
const owners=[houseEightWest,houseTwentyWest] as const;
export const westHousingSourceIds=["57228219","57228228"] as const;
export const westHousingCards=owners.map(owner=>owner.card);
export function drawWestHousing(draw:Survey,mode?:HeightMode){
  const facts=owners.map(owner=>owner.place(draw,mode));
  return {westBuildings:owners.length,westVolumes:facts.reduce((sum,f)=>sum+f.sourceVolumes,0),
    westFacadeStations:facts.reduce((sum,f)=>sum+f.facadeObservations,0),westResidentialDoors:facts.reduce((sum,f)=>sum+f.anchoredDoors,0)};
}
