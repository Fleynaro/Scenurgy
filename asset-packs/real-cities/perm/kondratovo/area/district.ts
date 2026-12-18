import {drawNortheastRecordedCrossings,northeastCrossingAxisIds} from "../chunks/northeast-kamskaya-crossings";
import {drawNortheastKamskayaHump} from "../chunks/15-21490-9902/northeast-kamskaya-hump";
import {drawNortheastKamskayaVerges} from "../chunks/15-21491-9902/northeast-kamskaya-verges";
import {drawNorthwestPairedSign} from "../chunks/15-21490-9902/northwest-public-roadside";
import {drawNorthwestCheckerApproach} from "../chunks/15-21490-9902/northwest-checker-approach";
import {drawNorthwestCheckerVerges} from "../chunks/15-21490-9902/northwest-checker-verges";
import {buildNorthwestSportgrounds} from "../chunks/15-21490-9902/northwest-sportgrounds";
import {drawEastRingCrossing,eastRingCrossingId} from "../chunks/15-21491-9903/east-ring-crossing";
import {drawNortheastPublicEdges,northeastUnpaintedReviewedAxes} from "../chunks/northeast-public-edges";
import {drawSadovoeWestApproach} from "../chunks/15-21490-9903/streets/sadovoe-west";
import {drawKamaWestWalkEdge,kamaWestWalkEvidence} from "../chunks/15-21491-9903/kama-west-walk-edge";
import {drawSoutheastGreenEdges} from "../chunks/15-21491-9903/southeast-approach-planting";
import {drawSouthCentralCourt} from "../chunks/15-21490-9903/drafts-south-central/streets/public-playground";
import {drawSouthCentralLane} from "../chunks/15-21490-9903/drafts-south-central/streets/lane2293416-verge";
import {drawSouthCentralMemorial} from "../chunks/15-21490-9903/drafts-south-central/streets/public-memorial";
import {drawEightLanePlants} from "../chunks/15-21490-9903/number-eight-public-verge";
import {drawSadovoeEastParking} from "../chunks/15-21490-9903/streets/sadovoe-east-parking";
import {drawNorthCentralPublicStreet} from "../chunks/15-21490-9902/north-central-draft/public-street";
import {drawNorthCentralEightAStreet} from "../chunks/15-21490-9902/north-central-draft/eight-a-street";
import {drawKamaVergeSpan} from "../chunks/15-21491-9903/kama-verge-utility-span";
import {drawSadovoeFrontage} from "../chunks/15-21490-9903/streets/sadovoe-frontage";
import {drawSouthCentralStreets} from "../chunks/15-21490-9903/drafts-south-central/streets/sadovyy-mouth";
import {drawNortheastTowerTrafficPost} from "../chunks/15-21491-9902/northeast-tower-street";
import {Survey} from "../../../construction/observed-model";
import {drawEightVerge} from "../chunks/15-21490-9902/number-eight-verge";
import {drawFourNorthWalk} from "../chunks/15-21490-9902/residential-four-north/draw";
import {drawMarketCanopy} from "../chunks/15-21491-9903/market-canopy";
import {drawSadovoeBusStop} from "../chunks/15-21491-9903/sadovoe-bus-stop";
import {drawKamaIsland} from "../chunks/15-21491-9903/market-green-island";
import {drawKamaPlanting} from "../chunks/15-21491-9903/kama-public-planting";
import {drawSouthCrossings} from "../chunks/south-pedestrian-crossings";
import {drawPublicMarketCrossing} from "../chunks/15-21491-9903/public-market-signal";
import {detailedCrossingAxes} from "../chunks/reviewed-crossing-owners";
import {reviewedRingSeam} from "../chunks/reviewed-source-seams";
import {drawMarketPavedMouth} from "../chunks/15-21491-9903/market-forecourt-seam";
import {drawMarketForecourt} from "../chunks/15-21491-9903/market-forecourt";
import {drawBrickSideParking} from "../chunks/15-21491-9903/brick-side-parking";
import {acceptedAddressIds,partialAddressIds} from "../chunks/accepted-addresses.generated";
import {northwestRoofRevisitIds} from "../chunks/area-northwest-roof-revisit";
import {northwestHouseIds} from "../chunks/area-northwest-houses";
import {smallFrontageIds} from "../chunks/area-small-frontages";
import {outerRoofSurveyIds} from "../chunks/area-outer-roof-survey";
import {publicSideExteriorIds} from "../chunks/area-public-sides";
import {westPhotoHouseIds} from "../chunks/area-west-photo";
import {northernOrdinaryIds} from "../chunks/area-northern-ordinary";
import {southeastPublicIds} from "../chunks/area-southeast-public";
import {centralShopSourceIds} from "../chunks/area-central-public-shops";
import {lowSouthRoofIds} from "../chunks/area-low-south-roofs";
import {kamaFrontageSourceIds} from "../chunks/area-kama-frontages";
import {northernSilhouetteIds} from "../chunks/area-northern-silhouettes";
import {observedStreetIds} from "../chunks/area-observed-street-buildings";
import {renewedHousingSourceIds} from "../chunks/area-renewed-housing";
import type {GalleryValues,GalleryModel} from "@scenurgy/asset-sdk";
import {southeastHousingSourceIds} from "../chunks/15-21490-9903/houses-block-southeast";
import {eastHousingSourceIds} from "../chunks/15-21491-9903/houses-block-east";
import {northCentralSourceIds} from "../chunks/15-21490-9902/houses-block-central-extension";
import {southCentralSourceIds} from "../chunks/15-21490-9903/houses-block-central-extension";
import {kioskSource} from "../chunks/15-21490-9902/kiosk-4165200289";
import {southwestHousingSourceIds} from "../chunks/15-21490-9903/houses-block-southwest";
import {northHousingSourceIds} from "../chunks/15-21490-9902/houses-block-north";
import {westHousingSourceIds} from "../chunks/15-21490-9903/houses-block-west";
import {areaTiles} from "./catalog.generated";
import {archiveDistrict} from "./draw";
import meta from "./manifest.json";
/** These stable archive groups have dedicated address geometry. Never batch gray facades over them. */
export const promotedAddressGroups=new Set([...acceptedAddressIds,...northwestRoofRevisitIds,...northwestHouseIds,...smallFrontageIds,...outerRoofSurveyIds,...publicSideExteriorIds,...westPhotoHouseIds,...northernOrdinaryIds,...southeastPublicIds,...centralShopSourceIds,...lowSouthRoofIds,...kamaFrontageSourceIds,...observedStreetIds,...northernSilhouetteIds,...renewedHousingSourceIds,"57227979",...southeastHousingSourceIds,...eastHousingSourceIds,...northCentralSourceIds,...southCentralSourceIds,"105887111","57228419","57228191","105861801","1580612844","105887807",...southwestHousingSourceIds,...northHousingSourceIds,...westHousingSourceIds]);
export const promotedGroups=new Set([...promotedAddressGroups,...partialAddressIds,kioskSource]);
export function buildRegionalContext(v:GalleryValues, drafts:ReadonlySet<string>=new Set()):GalleryModel {
 const nativeCrossingAxes=v.heightMode==="archive"?detailedCrossingAxes:new Set([...detailedCrossingAxes,...northeastCrossingAxisIds,kamaWestWalkEvidence.axis,eastRingCrossingId,...northeastUnpaintedReviewedAxes]);
 const region=archiveDistrict(areaTiles,new Set([...promotedGroups,...drafts]),v.northContext==="on",undefined,v.archiveBuildings!=="off",true,nativeCrossingAxes,reviewedRingSeam);
 const plants=new Survey(v.lod==="near"||v.lod==="far"?v.lod:"mid"),patch=drawKamaPlanting(plants,areaTiles),island=drawKamaIsland(plants,areaTiles),marketCanopy=drawMarketCanopy(plants,areaTiles);
 const streetExtras=new Survey(plants.lod);
 const sportgrounds=v.heightMode!=="archive"?buildNorthwestSportgrounds(plants.lod).meshes:[];
 const southwestBay=drawSadovoeFrontage(streetExtras,areaTiles),northeastPosts=drawNortheastTowerTrafficPost(streetExtras);
 drawSouthCentralStreets(streetExtras);drawSouthCentralCourt(streetExtras);drawKamaVergeSpan(streetExtras,areaTiles);
 drawNorthwestPairedSign(streetExtras);
 drawNorthCentralPublicStreet(streetExtras,areaTiles);drawSoutheastGreenEdges(streetExtras,areaTiles);
 if(v.heightMode!=="archive"){drawNortheastRecordedCrossings(streetExtras);drawKamaWestWalkEdge(streetExtras,areaTiles);drawNortheastKamskayaVerges(streetExtras);drawNortheastKamskayaHump(streetExtras);drawSouthCentralMemorial(streetExtras);drawEightLanePlants(streetExtras,areaTiles);drawSadovoeEastParking(streetExtras,areaTiles);drawNorthCentralEightAStreet(streetExtras,areaTiles);drawNorthwestCheckerApproach(streetExtras);drawNorthwestCheckerVerges(streetExtras);drawEastRingCrossing(streetExtras,areaTiles);drawSadovoeWestApproach(streetExtras,areaTiles);drawNortheastPublicEdges(streetExtras);drawSouthCentralLane(streetExtras);}
 const westPlanting=new Survey(plants.lod),eightVerge=drawEightVerge(westPlanting,areaTiles);
 const northFront=new Survey(plants.lod),fourNorthWalk=drawFourNorthWalk(northFront,areaTiles);
 const crossingSurvey=new Survey(plants.lod),crossingFacts=drawSouthCrossings(crossingSurvey,areaTiles),marketSignalSites=drawPublicMarketCrossing(crossingSurvey,areaTiles);
 const busStopSurvey=new Survey(plants.lod),busStop=drawSadovoeBusStop(busStopSurvey,areaTiles);
 const markedParking=new Survey(plants.lod),reserved=drawMarketForecourt(markedParking,areaTiles),mouth=drawMarketPavedMouth(markedParking,areaTiles),alongStore=drawBrickSideParking(markedParking,areaTiles);
 return {...region,meshes:[...region.meshes,...sportgrounds,...streetExtras.model().meshes.map(m=>({...m,part:"owned/six-sector-streets/"+m.part})),...busStopSurvey.model().meshes.map(m=>({...m,part:"owned/sadovoe-bus-stop/"+m.part})),...westPlanting.model().meshes.map(m=>({...m,part:"owned/karl-marx-8-verge/"+m.part})),...markedParking.model().meshes.map(m=>({...m,part:"owned/kama-marked-bays/"+m.part})),...crossingSurvey.model().meshes.map(m=>({...m,part:"owned/sadovoe-crossings/"+m.part})),...plants.model().meshes.map(m=>({...m,part:"owned/kama-planting/"+m.part})),...northFront.model().meshes.map(m=>({...m,part:"owned/karl-marx-4-north/"+m.part}))],facts:{...region.facts,...southwestBay,northeastPosts,...island,...marketCanopy,...eightVerge,...fourNorthWalk,...reserved,...mouth,...alongStore,...crossingFacts,...busStop,marketSignalSites,publicFlowerBed:patch>0?"Mapped green area; observed low planting (not individually surveyed trees)":"not present","Исходных чанков":areaTiles.filter(t=>t.available).length,
 "Зданий / групп по карте":areaTiles.reduce((s,t)=>s+t.buildings.length,0),"Отдельные фасады (исходный набор)":promotedAddressGroups.size,"Частично сверено (исходный набор)":partialAddressIds.length,"Отдельно проработанных уличных объектов из слоя зданий":1,
 "Площадь контура, км²":+(meta.extentM2/1e6).toFixed(3),
 "Граница выбранной области":"По пользовательской схеме, погрешность границы около "+meta.borderUncertaintyM+" м; положения домов взяты из геометрии.",
 "Непроверенные объёмы":"Серые модели показывают форму карты, но не подтверждают материал и вид фасада."}};
}
