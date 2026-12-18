import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {houseTwoTwoBlueTower} from "./15-21491-9902/surveyed-houses/two-two-blue-tower";
import {houseTwoFourStepped} from "./15-21491-9902/surveyed-houses/two-four-stepped";
import {houseThreeNorthTower} from "./15-21490-9902/surveyed-houses/three-north-tower";
import {houseElevenLowGable} from "./15-21490-9903/surveyed-houses/eleven-low-gable";
import {houseTwoABrickLoggias} from "./15-21491-9903/surveyed-houses/two-a-brick-loggias";

const cases={
  "2003425807":houseTwoTwoBlueTower,
  "3908350720":houseTwoFourStepped,
  "772956065":houseThreeNorthTower,
  "1580485474":houseElevenLowGable,
  "1580618124":houseTwoABrickLoggias,
} as const;
export const northernSilhouetteIds=["2003425807","3908350720","772956065","1580485474","1580618124"] as const;
export const northernSilhouetteByGroup:Readonly<Record<string,(typeof cases)[keyof typeof cases]|undefined>>=cases;
const ordered=northernSilhouetteIds.map(group=>cases[group]);
export const northernSilhouetteCards=ordered.map(owner=>owner.card);
export function drawNorthernSilhouettes(draw:Survey,mode:StudyHeightMode="panorama"){
  const facts=ordered.map(owner=>owner.place(draw,mode));
  return {
    silhouetteBuildings:ordered.length,
    silhouetteVolumes:facts.reduce((n,f)=>n+f.sourceVolumes,0),
    silhouetteFacadeStations:facts.reduce((n,f)=>n+f.facadeObservations,0),
    silhouetteResidentialDoors:facts.reduce((n,f)=>n+f.anchoredDoors,0),
  };
}
