import { surveyedHouse, type HouseReview,type SurveyedHouse, type SurveyFacade, type StudyHeightMode } from "../../../construction/surveyed-house";
import type {Survey} from "../../../../../construction/observed-model";

/** Aggregate adjacent distant glazing groups instead of reducing every building
 * to a box. Exact edges, five bands and surveyed entries remain independent.
 * @param source One immutable residential source owner.
 * @param review Photo-derived facade profile for Near/Mid.
 * @returns Gallery and district generation with the same archive shell throughout. */
export function eastResidence(source:SurveyedHouse,review:HouseReview) {
  const compact=(face:SurveyFacade)=>({...face,bayM:face.bayM*1.68});
  const profile:HouseReview={...review,unobserved:compact(review.unobserved),
    fronts:Object.fromEntries(Object.entries(review.fronts).map(([side,face])=>[side,compact(face)]))};
  const full=surveyedHouse(source,review),far=surveyedHouse(source,profile);
  return {
    card:{...full.card,build:(values:Parameters<typeof full.card.build>[0])=>(values.lod==="far"?far:full).card.build(values)},
    place:(draw:Survey,mode:StudyHeightMode="panorama")=>(draw.lod==="far"?far:full).place(draw,mode),
  };
}
