import type {Survey} from "../../../../construction/observed-model";
import type {StudyHeightMode} from "../../construction/surveyed-house";
import {houseSixteen} from "./surveyed-houses/sixteen-west";
import {houseEighteen} from "./surveyed-houses/eighteen-west";
import {houseThirtyFiveA} from "./surveyed-houses/thirty-five-a";
import {houseFiftyFour} from "./surveyed-houses/fifty-four";

const owners=[houseSixteen,houseEighteen,houseThirtyFiveA,houseFiftyFour] as const;
export const southwestHousingSourceIds=["57227895","57228042","1580477284","1580478404"] as const;
export const southwestHousingCards=owners.map(owner=>owner.card);
export function drawSouthwestHousing(draw:Survey,mode:StudyHeightMode="panorama"){
 const facts=owners.map(owner=>owner.place(draw,mode));
 return {southwestBuildings:owners.length,southwestVolumes:facts.reduce((a,f)=>a+f.sourceVolumes,0),
   southwestFacadeStations:facts.reduce((a,f)=>a+f.facadeObservations,0),
   southwestResidentialDoors:facts.reduce((a,f)=>a+f.anchoredDoors,0),
 };
}
