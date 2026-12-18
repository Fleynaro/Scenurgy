import {buildNorthernApron} from "../../street-surface";
import {survey} from "../../reference/survey-north";
/** Permanent geographical owner in 9902; the local game cell is a separate spatial subdivision. */
export const ownedNorthernApron=()=>buildNorthernApron(survey.objects);
