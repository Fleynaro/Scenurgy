import {signalCard} from "../../signs/public-signal";
import {acceptedAddressCards,drawAcceptedAddresses} from "./chunks/accepted-addresses.generated";
import {northwestRoofRevisitCards,drawNorthwestRoofRevisit} from "./chunks/area-northwest-roof-revisit";
import {northwestHouseCards,drawNorthwestHouses} from "./chunks/area-northwest-houses";
import {smallFrontageCards,drawSmallFrontages} from "./chunks/area-small-frontages";
import {outerRoofSurveyCards,drawOuterRoofSurvey} from "./chunks/area-outer-roof-survey";
import {publicSideExteriorCards,drawPublicSideExteriors} from "./chunks/area-public-sides";
import {westPhotoHouseCards,drawWestPhotoHouses} from "./chunks/area-west-photo";
import {northernOrdinaryCards,drawNorthernOrdinary} from "./chunks/area-northern-ordinary";
import {southeastPublicCards,drawSoutheastPublic} from "./chunks/area-southeast-public";
import {centralShopCards,drawCentralShops} from "./chunks/area-central-public-shops";
import {lowSouthRoofCards,drawLowSouthRoofs} from "./chunks/area-low-south-roofs";
import {kamaFrontageCards,drawKamaFrontages} from "./chunks/area-kama-frontages";
import {northernSilhouetteCards,drawNorthernSilhouettes} from "./chunks/area-northern-silhouettes";
import {observedStreetCards,drawObservedStreetBuildings} from "./chunks/area-observed-street-buildings";
import {renewedHousingCards,drawRenewedHousing} from "./chunks/area-renewed-housing";
import { Survey, type LOD } from "../../construction/observed-model";
import { signCards } from "../../signs/public-street-signs";
import {houseEleven} from "./chunks/15-21490-9903/surveyed-houses/eleven-karl-marx";
import {southernLowProvisionalCards} from "./chunks/15-21490-9903/houses-southern-low-provisional";
import {southeastHousingCards,drawSoutheastHousing} from "./chunks/15-21490-9903/houses-block-southeast";
import {eastHousingCards,drawEastHousing} from "./chunks/15-21491-9903/houses-block-east";
import {northCentralHousingCards,drawNorthCentralHousing} from "./chunks/15-21490-9902/houses-block-central-extension";
import {southCentralHousingCards,drawSouthCentralHousing} from "./chunks/15-21490-9903/houses-block-central-extension";
import {kioskCard,drawKiosk} from "./chunks/15-21490-9902/kiosk-4165200289";
import {houseSeven,placeSeven} from "./chunks/15-21490-9903/houses/number-seven/builder";
import {southwestHousingCards,drawSouthwestHousing} from "./chunks/15-21490-9903/houses-block-southwest";
import {northHousingCards,drawNorthHousing} from "./chunks/15-21490-9902/houses-block-north";
import {westHousingCards,drawWestHousing} from "./chunks/15-21490-9903/houses-block-west";
import {houseEight,placeEight} from "./chunks/15-21490-9902/houses/number-eight/builder";
import {redResidenceCard,drawRedResidence} from "./chunks/15-21490-9903/houses/residential-105861801";
import { houseFour, placeFour } from "./chunks/15-21490-9903/houses/number-four";
import { houseSix, placeSix } from "./chunks/15-21490-9903/houses/number-six";
import { houseSixA, placeSixA } from "./chunks/15-21490-9903/houses/number-six-a";
import { furnitureCards,drawFixtures } from "./chunks/15-21490-9903/street-furniture";
import type { GalleryBuilder,GalleryModel } from "@scenurgy/asset-sdk";
import type { HeightMode } from "./chunks/15-21490-9903/houses/vertical-survey";
export type { HeightMode } from "./chunks/15-21490-9903/houses/vertical-survey";
export {parkingSlots,parkingAreas} from "./chunks/15-21490-9903/street-observations";
export const featureCards: readonly GalleryBuilder[] = [signalCard,...acceptedAddressCards,...northwestRoofRevisitCards,...northwestHouseCards,...smallFrontageCards,...outerRoofSurveyCards,...publicSideExteriorCards,...westPhotoHouseCards,...northernOrdinaryCards,...southeastPublicCards,...centralShopCards,...kamaFrontageCards,...lowSouthRoofCards,...observedStreetCards,...northernSilhouetteCards,...renewedHousingCards,houseEleven.card,...southernLowProvisionalCards,...southeastHousingCards,...eastHousingCards,...northCentralHousingCards,...southCentralHousingCards,kioskCard,houseFour,houseSix,houseSixA,houseEight,houseSeven,redResidenceCard,...southwestHousingCards,...northHousingCards,...westHousingCards,...furnitureCards,...signCards];
/** Full street reference frame only: independent house cards recenter for orbital inspection. */
export function buildStreetDressing(lod:LOD,mode:HeightMode="panorama"):GalleryModel{
  const survey=new Survey(lod), a=placeFour(survey,mode), b=placeSixA(survey,mode),c=placeSix(survey,mode),props=drawFixtures(survey);
  return survey.model({residentialBuildings:2,mixedUseGroups:1,sourceBuildingVolumes:a.sourceParts+b.sourceParts+c.sourceParts,
    residentialSourceEntrances:a.doors+b.doors,windowGroups:a.windows+b.windows+c.windows,projectingLoggias:a.loggias+b.loggias+c.loggias,
    buildingHeightMode:mode,photoRoofParts:a.photoRoofParts+b.photoRoofParts+c.photoRoofParts,...props});
}
/** New address owners are composed without mutating the original three-house pilot goldens. */
export function buildDistrictDressing(lod:LOD,mode:HeightMode="panorama"):GalleryModel{
 const pilot=buildStreetDressing(lod,mode),d=new Survey(lod),red=drawRedResidence(d,false,mode),north=drawNorthHousing(d,mode),west=drawWestHousing(d,mode),sw=drawSouthwestHousing(d,mode);houseEleven.place(d,mode);placeEight(d,mode);placeSeven(d,mode);const east=drawEastHousing(d,mode),southeast=drawSoutheastHousing(d,mode),centralNorth=drawNorthCentralHousing(d),centralSouth=drawSouthCentralHousing(d,mode),kiosk=drawKiosk(d,mode);
 const acceptedCount=drawAcceptedAddresses(d,mode),nwRoofs=drawNorthwestRoofRevisit(d,mode),nw=drawNorthwestHouses(d,mode);const small=drawSmallFrontages(d,mode);const outer=drawOuterRoofSurvey(d,mode),sides=drawPublicSideExteriors(d,mode);const westPhoto=drawWestPhotoHouses(d,mode);const northernOrdinary=drawNorthernOrdinary(d,mode);const southeastPublic=drawSoutheastPublic(d,mode);const centralShops=drawCentralShops(d,mode);const low=drawLowSouthRoofs(d,mode),kama=drawKamaFrontages(d,mode);const silhouettes=drawNorthernSilhouettes(d,mode);drawObservedStreetBuildings(d,mode);const renewed=drawRenewedHousing(d,mode);const extension=d.model();return {meshes:[...pilot.meshes,...extension.meshes.map(m=>({...m,part:"district/"+m.part}))],facts:{...pilot.facts,...nwRoofs,...nw,...small,...outer,...sides,...westPhoto,...northernOrdinary,...southeastPublic,...centralShops,...low,...kama,...silhouettes,...renewed,...north,...west,...sw,...east,...southeast,...centralNorth,...centralSouth,streetKioskSurvey:kiosk.sourceGroup,additionalPhotoMatchedGroups:(4+acceptedCount+nwRoofs.northwestRoofBuildings+nw.northwestHouses+small.smallFrontages+outer.outerRoofs+sides.publicSideExteriorCount+westPhoto.westPhotoOwnerCount+northernOrdinary.northOrdinaryBuildings+southeastPublic.southeastPublicOwnerCount+centralShops.centralShopBuildings+low.lowSouthBuildings+kama.kamaFrontageOwners+observedStreetCards.length+silhouettes.silhouetteBuildings+renewed.renewedBuildings+southeast.southeastBuildings+east.eastBuildings+northCentralHousingCards.length+southCentralHousingCards.length)+north.northBuildings+west.westBuildings+sw.southwestBuildings,visibleRedLoggiaRows:red.photoVisibleLightLoggiaRows}};
}

