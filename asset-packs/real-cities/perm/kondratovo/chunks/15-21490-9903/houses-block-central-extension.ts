import type {Survey} from "../../../../construction/observed-model";
import type {StudyHeightMode} from "../../construction/surveyed-house";
import {houseTwoOne} from "./surveyed-houses/two-one";
import {houseNineSouth} from "./surveyed-houses/nine-south";
import {houseFiveSouth} from "./surveyed-houses/five-south";
import {houseTwoSouth} from "./surveyed-houses/two-south";
const owners=[houseTwoOne,houseNineSouth,houseFiveSouth,houseTwoSouth] as const;
export const southCentralSourceIds=["3303596845","105869731","105867342","105902963"] as const;
export const southCentralHousingCards=owners.map(owner=>owner.card);
export function drawSouthCentralHousing(draw:Survey,mode:StudyHeightMode="panorama"){
 const facts=owners.map(owner=>owner.place(draw,mode));
 return {centralSouthVolumes:facts.reduce((a,f)=>a+f.sourceVolumes,0),centralSouthStations:facts.reduce((a,f)=>a+f.facadeObservations,0)};
}
