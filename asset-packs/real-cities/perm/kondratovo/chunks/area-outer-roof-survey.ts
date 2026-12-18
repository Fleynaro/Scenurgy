import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {fortyEightZinc} from "./15-21490-9903/surveyed-houses/forty-eight-zinc";
import {fiftyPaleGable} from "./15-21490-9903/surveyed-houses/fifty-pale-gable";
import {twoSixEastHip} from "./15-21491-9903/surveyed-houses/two-six-east-hip";
export const outerRoofSurveyIds=["1580479574","1580479504","6151909149"] as const;
const owners={"1580479574":fortyEightZinc,"1580479504":fiftyPaleGable,"6151909149":twoSixEastHip} as const;
export const outerRoofSurveyByGroup:Readonly<Record<string,(typeof owners)[keyof typeof owners]|undefined>>=owners;
export const outerRoofSurveyCards=outerRoofSurveyIds.map(id=>owners[id].card);
/** Outward roofs only, no fabricated courtyard access; the house code can
 * also be imported one at a time by the streaming loader. */
export function drawOuterRoofSurvey(d:Survey,mode:StudyHeightMode="panorama"){
 const placed=outerRoofSurveyIds.map(id=>owners[id].place(d,mode));
 return {outerRoofs:placed.length,outerRoofSourceVolumes:placed.reduce((n,p)=>n+p.sourceVolumes,0),
  outerRoofObservations:placed.reduce((n,p)=>n+p.facadeObservations,0),outerRoofDoors:placed.reduce((n,p)=>n+p.anchoredDoors,0)};
}
