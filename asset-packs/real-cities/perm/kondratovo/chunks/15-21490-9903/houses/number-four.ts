import data from "./karl-marx-4.json";
import { drawHouse, residenceCard, type HouseSource } from "./house-drawing";
import type { Survey } from "../../../../../construction/observed-model";
import { fourRoofSurvey, type HeightMode } from "./vertical-survey";
/** Original white silicate brick, above a rendered ground floor. Photos distinguish
 * the plain first upper row from the four projecting red-brick balcony rows. */
const source:HouseSource=data;
const fiveStoreys = {key:"karlmarx4",style:"silicate" as const,levels:()=>5,roofSurvey:fourRoofSurvey};
export const houseFour=residenceCard(source,fiveStoreys,"Пятиэтажный жилой дом, исходный контур 105887111 и отмеченные жилые подъезды.");
export const placeFour=(s:Survey,mode:HeightMode="panorama")=>drawHouse(s,source,fiveStoreys,false,mode);

