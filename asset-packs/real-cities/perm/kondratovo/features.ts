import { Survey, type LOD } from "../../construction/observed-model";
import { signCards } from "../../signs/public-street-signs";
import { houseFour, placeFour } from "./chunks/15-21490-9903/houses/number-four";
import { houseSix, placeSix } from "./chunks/15-21490-9903/houses/number-six";
import { houseSixA, placeSixA } from "./chunks/15-21490-9903/houses/number-six-a";
import { furnitureCards,drawFixtures } from "./chunks/15-21490-9903/street-furniture";
import type { GalleryBuilder,GalleryModel } from "@scenurgy/asset-sdk";
import type { HeightMode } from "./chunks/15-21490-9903/houses/vertical-survey";
export type { HeightMode } from "./chunks/15-21490-9903/houses/vertical-survey";
export {parkingSlots,parkingAreas} from "./chunks/15-21490-9903/street-observations";
export const featureCards: readonly GalleryBuilder[] = [houseFour,houseSix,houseSixA,...furnitureCards,...signCards];
/** Full street reference frame only: independent house cards recenter for orbital inspection. */
export function buildStreetDressing(lod:LOD,mode:HeightMode="panorama"):GalleryModel{
  const survey=new Survey(lod), a=placeFour(survey,mode), b=placeSixA(survey,mode),c=placeSix(survey,mode),props=drawFixtures(survey);
  return survey.model({residentialBuildings:2,mixedUseGroups:1,sourceBuildingVolumes:a.sourceParts+b.sourceParts+c.sourceParts,
    residentialSourceEntrances:a.doors+b.doors,windowGroups:a.windows+b.windows+c.windows,projectingLoggias:a.loggias+b.loggias+c.loggias,
    buildingHeightMode:mode,photoRoofParts:a.photoRoofParts+b.photoRoofParts+c.photoRoofParts,...props});
}

