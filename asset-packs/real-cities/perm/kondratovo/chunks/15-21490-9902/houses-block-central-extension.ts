import {houseFourEast} from "./surveyed-houses/four-east";
import type {Survey} from "../../../../construction/observed-model";
export const northCentralSourceIds=["105891198"] as const;
export const northCentralHousingCards=[houseFourEast.card];
export function drawNorthCentralHousing(draw:Survey){return {centralNorthVolumes:houseFourEast.place(draw).sourceVolumes};}
