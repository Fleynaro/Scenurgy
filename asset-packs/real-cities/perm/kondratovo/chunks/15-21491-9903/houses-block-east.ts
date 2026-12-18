import type {Survey} from "../../../../construction/observed-model";
import type {StudyHeightMode} from "../../construction/surveyed-house";
import {houseEastOne} from "./surveyed-houses/east-one";
import {houseEastThreeA} from "./surveyed-houses/east-three-a";
import {houseEastSix} from "./surveyed-houses/east-six";
import {houseEastFive} from "./surveyed-houses/east-five";

const homes=[houseEastOne,houseEastThreeA,houseEastSix,houseEastFive] as const;
/** Each ID replaces only its corresponding eastern source shell. */
export const eastHousingSourceIds=["105867642","105898418","105904287","105875239"] as const;
export const eastHousingCards=homes.map(h=>h.card);
/** Place the registered residences without positioning offsets.
 * @param scene Shared district survey accumulator (east/up/north metres).
 * @param mode Selected roof display. This tranche has nominal roofs only.
 * @returns Read-only proof counts for the newly reconstructed street segment. */
export function drawEastHousing(scene:Survey,mode:StudyHeightMode="panorama"){
  const facts=homes.map(h=>h.place(scene,mode));
  return {eastBuildings:homes.length,eastVolumes:facts.reduce((n,f)=>n+f.sourceVolumes,0),
    eastFacadeStations:facts.reduce((n,f)=>n+f.facadeObservations,0),
    eastResidentialDoors:facts.reduce((n,f)=>n+f.anchoredDoors,0)};
}
