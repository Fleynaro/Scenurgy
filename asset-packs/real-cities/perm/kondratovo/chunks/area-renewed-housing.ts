import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {houseOneBTerraces} from "./15-21490-9902/surveyed-houses/one-b-terraces";
import {houseTwoCrossroads} from "./15-21490-9903/surveyed-houses/two-crossroads";
import {houseOnePaintedEast} from "./15-21491-9903/surveyed-houses/one-painted-east";
import {houseThreeContinuousEast} from "./15-21491-9903/surveyed-houses/three-continuous-east";
import {houseFourLoggiasEast} from "./15-21491-9903/surveyed-houses/four-loggias-east";
import {houseTwoRedBaseEast} from "./15-21491-9903/surveyed-houses/two-red-base-east";

/** Canonical source groups, not displayed street numbers. Source-defined owner
 * groups can be compiled independently into gallery and smaller runtime cells. */
const byGroup={
  "57228551":houseOneBTerraces,
  "57228192":houseTwoCrossroads,
  "57228040":houseOnePaintedEast,
  "105861121":houseThreeContinuousEast,
  "105869640":houseFourLoggiasEast,
  "105885168":houseTwoRedBaseEast,
} as const;
type RenewalHouse=(typeof byGroup)[keyof typeof byGroup];
export const renewedHousingByGroup:Readonly<Record<string,RenewalHouse|undefined>>=byGroup;
export const renewedHousingSourceIds=["57228551","57228192","57228040","105861121","105869640","105885168"] as const;
const owners=renewedHousingSourceIds.map(id=>byGroup[id]);
export const renewedHousingCards=owners.map(owner=>owner.card);
export function drawRenewedHousing(draw:Survey,mode:StudyHeightMode="panorama"){
  const facts=owners.map(owner=>owner.place(draw,mode));
  return {
    renewedBuildings:owners.length,
    renewedVolumes:facts.reduce((a,x)=>a+x.sourceVolumes,0),
    renewedFacadeStations:facts.reduce((a,x)=>a+x.facadeObservations,0),
    renewedResidentialDoors:facts.reduce((a,x)=>a+x.anchoredDoors,0),
  };
}
