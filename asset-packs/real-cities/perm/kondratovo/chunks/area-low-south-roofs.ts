import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {houseSeventeenLowHip} from "./15-21490-9903/surveyed-houses/seventeen-low-hip";
import {houseElevenOneBrick} from "./15-21490-9903/surveyed-houses/eleven-one-brick";
import {houseFourSouthDormers} from "./15-21490-9903/surveyed-houses/four-south-dormers";
import {houseFortySixLightRoof} from "./15-21490-9903/surveyed-houses/forty-six-light-roof";
const exactOwners={
 "1580487354":houseSeventeenLowHip,
 "1580487994":houseElevenOneBrick,
 "1580484764":houseFourSouthDormers,
 "5621080727":houseFortySixLightRoof,
} as const;
export const lowSouthRoofIds=["1580487354","1580487994","1580484764","5621080727"] as const;
export const lowSouthRoofByGroup:Readonly<Record<string,(typeof exactOwners)[keyof typeof exactOwners]|undefined>>=exactOwners;
const owners=lowSouthRoofIds.map(id=>exactOwners[id]);
export const lowSouthRoofCards=owners.map(owner=>owner.card);
export function drawLowSouthRoofs(draw:Survey,mode:StudyHeightMode="panorama"){
 const facts=owners.map(owner=>owner.place(draw,mode));
 return {lowSouthBuildings:owners.length,lowSouthVolumes:facts.reduce((n,x)=>n+x.sourceVolumes,0),
   lowSouthFacadeStations:facts.reduce((n,x)=>n+x.facadeObservations,0),lowSouthResidentialDoors:facts.reduce((n,x)=>n+x.anchoredDoors,0)};
}
