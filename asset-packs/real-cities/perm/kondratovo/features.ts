import { Survey, type LOD } from "../../construction/observed-model";
import { houseFour, placeFour } from "./chunks/15-21490-9903/houses/number-four";
import { houseSixA, placeSixA } from "./chunks/15-21490-9903/houses/number-six-a";
import type { GalleryBuilder,GalleryModel } from "@scenurgy/asset-sdk";
export const featureCards: readonly GalleryBuilder[] = [houseFour,houseSixA];
/** Full street reference frame only: independent house cards recenter for orbital inspection. */
export function buildStreetDressing(lod:LOD):GalleryModel{
  const survey=new Survey(lod), a=placeFour(survey), b=placeSixA(survey);
  return survey.model({residentialBuildings:2,sourceBuildingVolumes:a.sourceParts+b.sourceParts,
    residentialSourceEntrances:a.doors+b.doors,windowGroups:a.windows+b.windows,projectingLoggias:a.loggias+b.loggias});
}

