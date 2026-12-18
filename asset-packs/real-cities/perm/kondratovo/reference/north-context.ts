import type {GalleryModel} from "@scenurgy/asset-sdk";
import type {PlanPoint} from "../coords";
import {buildSurfaces,northernApronPart,type StreetFeature,type StreetLod} from "../street-surface";
import {reviewedAnchorMesh} from "../chunks/15-21490-9902/reviewed-corridor-ids";
import {survey} from "./survey-north";
import {referenceFurniture} from "./reference-furniture";
/** Comparison frame only. This file is NOT installed as a world chunk or an object
 * builder. These named source roads/lawns provide a neutral, removable foreground
 * between the original camera and the authored tile. No new authored buildings,
 * people or vehicles are authored by this reference layer; separately authorized northern street objects keep their own owners. */
export function originalContext(lod:StreetLod,includeApron=true,includeReviewed=true):GalleryModel{
 if(survey.usage!=="read-only-reference")throw Error("Non-context survey in reference preview");
 const layers=buildSurfaces(survey,undefined,lod);
 const projected:GalleryModel["meshes"][number][]=[...layers.meshes.filter(m=>(includeApron||m.part!==northernApronPart)&&(includeReviewed||!reviewedAnchorMesh(m.part))),...(includeReviewed?referenceFurniture(lod).meshes:[])].map(m=>({...m,part:"preview/reference/"+m.part}));
 // Photo-visible unmapped grass band: its west boundary is the actual east sidewalk;
 // its south end is the actual driveway to the residential arch, not an arbitrary park.
 // Only the defensible foreground portion seen on the reference is classified. The far
 // side is an estimate, explicitly separated from archive-authored vegetation outlines.
 const walk=survey.objects.find(f=>f.id==="2104640")?.paths[0],drive=survey.objects.find(f=>f.id==="6504970")?.paths[0];
 if(walk?.length===2&&drive?.length){
  const pt=(z:number):PlanPoint=>{const [a,b]=walk as readonly [PlanPoint,PlanPoint];
    return [a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+.875,z];};
  const n=walk[1]![1],s=drive[0]![1]+1.9;
  const outer:readonly PlanPoint[]=[pt(n),pt(s),[11.55,s-.45],[12.54,-23.65],[13.46,-18.95],[13.95,-15.75],[14.5,-12.5],[14.5,n]];
  const swatch:StreetFeature={key:"observed-residential-verge",layer:"visual-estimate",kind:"lawn",id:"original-verge",sourceIndex:-1,component:0,class:"unmapped-verge",paths:[outer]};
  for(const m of buildSurfaces({...survey,objects:[swatch]},"green",lod).meshes)
   projected.push({...m,part:"preview/estimated-surface/"+m.part});
 }
 return {meshes:projected,facts:{"Read-only visible source features":survey.objects.length,
   "North foreground":"Archived public surfaces. Selected sign posts, streetlight, low parking-side planting rail and east verge inferred from the registered original image. Not an authored chunk."}};
}
