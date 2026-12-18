import data from "./karl-marx-6.json";
import { drawHouse, residenceCard, type HouseSource } from "./house-drawing";
import type { Survey } from "../../../../../construction/observed-model";
import { sixRoofSurvey, type HeightMode } from "./vertical-survey";
/** This is the entire mixed residential-and-public address. The public POI for
 * children's art school lies in the lower shared volume, NOT in both towers.
 * Compose the eight recorded shapes once and keep the skyline gap unobstructed. */
const source:HouseSource=data;
const architecture={key:"karlmarx6", style:"mixed6" as const,
    levels:(p:HouseSource["parts"][number])=>Math.max(1,Math.round(p.height/3)),roofSurvey:sixRoofSurvey};
export const houseSix=residenceCard(source,architecture,
  "Ул. Карла Маркса, 6: жилые секции с низкой общественной частью, в которой отмечена школа искусств. Восемь исходных объёмов; высоты двух жилых секций уточнены по панорамам. Только наружная архитектура.");
export const placeSix=(d:Survey,mode:HeightMode="panorama")=>drawHouse(d,source,architecture,false,mode);

