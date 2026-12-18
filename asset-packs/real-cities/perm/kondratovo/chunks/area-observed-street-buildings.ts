import {magnitOneG} from "./15-21491-9903/observed-frontages/magnit-one-g";
import {krasavinskyMarket} from "./15-21490-9903/observed-frontages/krasavinsky-market";
import {southOne} from "./15-21490-9903/observed-frontages/south-one";
import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
/** Independent exterior assets, never variants of one address, remaining in the owning geo tile. */
const observed=[magnitOneG,krasavinskyMarket,southOne] as const;
export const observedStreetIds=observed.map(o=>o.id);
export const observedStreetCards=observed.map(o=>o.card);
export function drawObservedStreetBuildings(s:Survey,mode:StudyHeightMode){for(const o of observed)o.place(s,mode);}
