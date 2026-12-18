import data from "./karl-marx-4.json";
import { drawHouse, residenceCard, type HouseSource } from "./house-drawing";
import type { Survey } from "../../../../../construction/observed-model";
/** Original five storeys of white silicate brick above a pale plinth. Long street elevations
 * have closed, projecting red-brick-bottomed balconies. The archived 15m height is not a knob. */
const source:HouseSource=data;
const fiveStoreys = {key:"karlmarx4",style:"silicate" as const,levels:()=>5};
export const houseFour=residenceCard(source,fiveStoreys,"Пятиэтажный жилой дом, исходный контур 105887111 и отмеченные жилые подъезды.");
export const placeFour=(s:Survey)=>drawHouse(s,source,fiveStoreys);

