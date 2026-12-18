import data from "./karl-marx-6a.json";
import { drawHouse, residenceCard, type HouseSource } from "./house-drawing";
import type { Survey } from "../../../../../construction/observed-model";
/** A separately pinned building, NOT a preset of №4. Seven archive volumes reserve exact
 * heights. A roughly 3m apartment floor pitch reproduces the visible tiered roof joins. */
const source:HouseSource=data;
const terraces={key:"karlmarx6a",style:"ochre" as const,levels:(p:HouseSource["parts"][number])=>Math.max(1,Math.round(p.height/3))};
export const houseSixA=residenceCard(source,terraces,"Тёплый кирпич, ступенчатые объёмы с отметками от 3 до 30 м; уличный фасад сверен с панорамами.");
export const placeSixA=(s:Survey)=>drawHouse(s,source,terraces);

