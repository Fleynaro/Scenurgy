import {sixANorthElevation} from "./six-a-north-public";
import data from "./karl-marx-6a.json";
import { drawHouse, residenceCard, type HouseSource } from "./house-drawing";
import type { Survey } from "../../../../../construction/observed-model";
import { sixARoofSurvey, type HeightMode } from "./vertical-survey";
/** A separately pinned building, NOT a preset of №4. Seven archive volumes reserve exact
 * heights in archive mode. The photo view checks the two major roof level differences. */
const source:HouseSource=data;
const terraces={key:"karlmarx6a",style:"ochre" as const,levels:(p:HouseSource["parts"][number])=>Math.max(1,Math.round(p.height/3)),roofSurvey:sixARoofSurvey,overlappingExteriorParts:true,publicElevation:sixANorthElevation};
export const houseSixA=residenceCard(source,terraces,"Тёплый кирпич и ступенчатые объёмы; уличный фасад и две высоты крыши сверены по панорамам.");
export const placeSixA=(s:Survey,mode:HeightMode="panorama")=>drawHouse(s,source,terraces,false,mode);

