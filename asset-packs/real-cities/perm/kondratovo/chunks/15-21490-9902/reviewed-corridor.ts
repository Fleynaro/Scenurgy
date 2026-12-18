import type {GalleryModel} from "@scenurgy/asset-sdk";
import {buildSurfaces,type StreetLod} from "../../street-surface";
import {survey} from "../../reference/survey-north";
import {referenceFurniture} from "../../reference/reference-furniture";
import {reviewedAnchorMesh} from "./reviewed-corridor-ids";
/** Source measurements remain exactly as in the audited comparison pilot. Only the public
 * foreground strip that was physically checked in photographs is promoted. Geometry has
 * an owning geographic tile; its artist-interpreted plant/pole and pavement treatments
 * do not more widely annotate other streets or mutate 3-D building shell positions. */
export function ownedNorthernStreet(lod:StreetLod):GalleryModel{
 const surfaces=buildSurfaces(survey,undefined,lod).meshes.filter(m=>reviewedAnchorMesh(m.part));
 const furniture=referenceFurniture(lod).meshes;
 return {meshes:[...surfaces,...furniture].map(m=>({...m,part:"owner/15-21490-9902/karl-marx-public/"+m.part})),
 facts:{surfaceSource:"existing street, pedestrian path, lawn polygons and photograph-confirmed paint",objectEvidence:"Public crossing posts, street lamp and short low lawn rail estimated from registered panorama. No source-mapped head poses, no institution access details."}};
}
