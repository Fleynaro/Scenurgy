import { Survey, type LOD } from "../../construction/observed-model";
import { signCards } from "../../signs/public-street-signs";
import { houseFour, placeFour } from "./chunks/15-21490-9903/houses/number-four";
import { houseSixA, placeSixA } from "./chunks/15-21490-9903/houses/number-six-a";
import { furnitureCards,drawFixtures } from "./chunks/15-21490-9903/street-furniture";
import type { GalleryBuilder,GalleryModel } from "@scenurgy/asset-sdk";
export {parkingSlots,parkingAreas} from "./chunks/15-21490-9903/street-observations";
export const featureCards: readonly GalleryBuilder[] = [houseFour,houseSixA,...furnitureCards,...signCards];
/** Full street reference frame only: independent house cards recenter for orbital inspection. */
export function buildStreetDressing(lod:LOD):GalleryModel{
  const survey=new Survey(lod), a=placeFour(survey), b=placeSixA(survey),props=drawFixtures(survey);
  return survey.model({residentialBuildings:2,sourceBuildingVolumes:a.sourceParts+b.sourceParts,
    residentialSourceEntrances:a.doors+b.doors,windowGroups:a.windows+b.windows,projectingLoggias:a.loggias+b.loggias,...props});
}

