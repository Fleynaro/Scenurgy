import type {Survey} from "../../../../construction/observed-model";
import {houseSevenEdge} from "./surveyed-houses/seven-edge";
import {houseTwelveSouth} from "./surveyed-houses/twelve-south";
import type {StudyHeightMode} from "../../construction/surveyed-house";
const owners=[houseSevenEdge,houseTwelveSouth] as const;
export const southeastHousingSourceIds=["105869863","105880519"] as const;
export const southeastHousingCards=owners.map(owner=>owner.card);
export function drawSoutheastHousing(draw:Survey,mode:StudyHeightMode="panorama"){
 const facts=owners.map(owner=>owner.place(draw,mode));
 return {southeastBuildings:owners.length,
   southeastVolumes:facts.reduce((a,f)=>a+f.sourceVolumes,0),southeastFacadeStations:facts.reduce((a,f)=>a+f.facadeObservations,0),
   southeastResidentialDoors:facts.reduce((a,f)=>a+f.anchoredDoors,0)};
}
