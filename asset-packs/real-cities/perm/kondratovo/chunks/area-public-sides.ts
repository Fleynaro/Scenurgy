import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {kulturaDarkPathPavilion} from "./15-21490-9903/kultura-side/dark-path-pavilion";
import {centralSteepHip} from "./15-21491-9903/southeast-public/central-steep-hip";

/** Separately matched source exteriors, never the occluding faces from the
 * same image. Dark pavilion and steep hip are not a parameterized template. */
export const publicSideExteriors=[kulturaDarkPathPavilion,centralSteepHip] as const;
export const publicSideExteriorIds=publicSideExteriors.map(e=>e.id);
export const publicSideExteriorCards=publicSideExteriors.map(e=>e.card);
export function drawPublicSideExteriors(scene:Survey,mode:StudyHeightMode="panorama"){
 let observations=0,parts=0;
 for(const owner of publicSideExteriors){const q=owner.place(scene,mode);observations+=q.verifiedPublicStations;parts+=q.archivedParts;}
 return {publicSideExteriorCount:publicSideExteriors.length,publicSideArchiveParts:parts,publicSideObservations:observations};
}
