import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {houseWestTwentyHipped} from "./15-21490-9902/west-photo-houses/twenty-hip";
import {houseWestThirtyNineOne} from "./15-21490-9902/west-photo-houses/thirty-nine-one";

/** Exactly two map footprint groups with missing source heights, not the
 * draw-time creation of new footprint owners or an inferred street extension. */
export const westPhotoHouses=[houseWestTwentyHipped,houseWestThirtyNineOne] as const;
export const westPhotoHouseIds=westPhotoHouses.map(o=>o.id);
export const westPhotoHouseCards=westPhotoHouses.map(o=>o.card);
export function drawWestPhotoHouses(scene:Survey,mode:StudyHeightMode="panorama"){
 let parts=0,references=0;
 for(const owner of westPhotoHouses){const facts=owner.place(scene,mode);parts+=facts.archivedParts;references+=facts.verifiedPublicStations;}
 return {westPhotoOwnerCount:westPhotoHouses.length,westPhotoArchiveParts:parts,westPhotoWitnesses:references};
}
