import type {BaseFacadeEvidence} from "../../../construction/base-facade";
import type {Ink} from "../../../../../construction/observed-model";
import evidence from "./facade-evidence.json";

export const eastFacadeEvidence=evidence;
type Group=keyof typeof evidence;
interface Profile {
 readonly kind:"urban-residential"|"urban-shopping";
 readonly wall:Ink; readonly accent:Ink; readonly glass:Ink;
 readonly repeatM:number;readonly motif:"upper-bays"|"vertical-bays"|"none";
}
/** Per-group public appearance cues. Row cadence is inferred from photographs;
 * cadastral elevations, original polygons and exact entrance points stay untouched. */
const looks:Readonly<Record<Group,Profile>>={
 "4292480328":{kind:"urban-residential",wall:"chalk",accent:"storefrontGreen",glass:"glass3",repeatM:3,motif:"vertical-bays"},
 "4556209861":{kind:"urban-residential",wall:"chalk",accent:"yablokovaMuralOlive",glass:"glass",repeatM:3,motif:"vertical-bays"},
 "4595906213":{kind:"urban-residential",wall:"baseGray",accent:"yablokovaMuralGold",glass:"glass3",repeatM:3,motif:"upper-bays"},
 "4622388623":{kind:"urban-residential",wall:"chalk",accent:"mint",glass:"glass3",repeatM:3,motif:"vertical-bays"},
 "4622394713":{kind:"urban-residential",wall:"chalk",accent:"yablokovaMuralGold",glass:"glass3",repeatM:3,motif:"vertical-bays"},
 "6166030229":{kind:"urban-shopping",wall:"baseGray",accent:"mustardPanel",glass:"glass2",repeatM:6,motif:"upper-bays"},
};

/** Preserve neutral backing walls on unobserved short returns and do not infer
 * doors from daylight strips. The profile is an approximation, not masonry tracing.
 * @param id Continuous archive owner. @param h Unchanged source part height.
 * @param b Unchanged minimum part height. @returns Only supported appearance. */
export function eastProfile(id:string,h:number,b:number):{style:BaseFacadeEvidence;kind:string}|undefined{
 const p=looks[id as Group],r=evidence[id as Group];if(!p||!r)return;
 return {kind:p.kind,style:{wall:p.wall,roof:"roof",glass:p.glass,accent:p.accent,
   roofForm:"flat",accentPattern:p.motif,floors:Math.max(1,Math.round((h-b)/p.repeatM)),basis:r.stations.join(",")}};
}
