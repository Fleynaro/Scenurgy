import type {Survey} from "../../../construction/observed-model";
import {drawKondratovoYablokovaApproach,yablokovaApproachCellBounds} from "./yablokova-approach";
import {drawYablokovaFirstPublicBlock,yablokovaFirstPublicBlockCellBounds} from "./15-21491-9901/northeast-expansion/first-public-block";

import {drawKondratovoYablokovaFour,yablokovaFourCellBounds} from "./15-21491-9901/northeast-expansion/yablokova-four";

import {drawKondratovoYablokovaPublicAdvance,yablokovaPublicAdvanceCellBounds} from "./15-21492-9901/yablokova-public-advance/public-advance";

import {drawKondratovoYablokovaSix,yablokovaSixCellBounds} from "./15-21492-9901/northeast-expansion/yablokova-six";

import {drawYablokovaHousingStrip,yablokovaHousingCellBounds} from "./15-21492-9901/yablokova-housing-strip";
import {drawWestMulyankaTrack,westMulyankaTrackCellBounds} from "./15-21492-9901/river-west-public-track";

import {drawNorthwestResidentialRow,northwestRowBounds} from "./15-21491-9901/northwest-residential-row";
import {drawNortheastMulyankaFirstBlock,mulyankaFirstBlockCellBounds} from "./15-21492-9900/northeast-mulyanka-first-block";

import {drawEastMidDistrict,eastMidDistrictBounds} from "./15-21492-9901/east-mid-archive/district-layer";

import {drawYablokovaSchoolLink,yablokovaSchoolLinkCellBounds} from "./15-21492-9901/yablokova-school-link";
import {drawSouthMulyankaTrack,southMulyankaTrackCellBounds} from "./15-21492-9901/river-west-southern-track";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "./15-21492-9900/northeast-mulyanka-outer";

import {drawMulyankaOuterOverview} from "./15-21492-9900/northeast-mulyanka-outer/geometry";

import {drawStroiteleyJunction,stroiteleyJunctionBounds} from "./15-21491-9901/stroiteley-source-junction";
import {drawShkolnayaWestSeam,shkolnayaWestSeamBounds} from "./15-21491-9901/yablokova-school-west-seam";

import {drawNortheastMulyankaCrossing,mulyankaCrossingCellBounds} from "./15-21492-9900/northeast-mulyanka-crossing";

import {drawNorthwestHousing,drawNorthwestHousingOverview,northwestHousingBounds} from "./15-21491-9900/northwest-source-housing";
import {drawMulyankaRiverSurface,mulyankaSurfaceCellBounds} from "./15-21492-9901/river-west-surface";
import {drawArtemyevskayaLink,artemyevskayaCellBounds} from "./15-21492-9901/artemyevskaya-source-link";

import {drawNortheastNifantovaConnector,northeastNifantovaCellBounds} from "./15-21492-9900/northeast-nifantova-connector";
import {drawShosseynayaNetwork,shosseynayaNetworkBounds} from "./15-21491-9900/shosseynaya-public-network";
import {drawWestMulyankaNeighborhood,westMulyankaNeighborhoodCellBounds} from "./15-21492-9901/river-west-neighborhood";

import {drawYablokovaMiddleLink,yablokovaMiddleLinkBounds} from "./15-21492-9901/yablokova-middle-link";

import {drawNortheastKrasavinskayaNetworkGaps,northeastKrasavinskayaNetworkCellBounds} from "./15-21492-9900/northeast-krasavinskaya-network-gaps";
import {drawNorthwestPublicBranches,northwestPublicBranchesBounds} from "./15-21491-9900/northwest-public-branches";
import {drawShkolnayaFootways,shkolnayaFootwaysBounds} from "./15-21492-9901/shkolnaya-public-footway-infill";
import {drawSouthwestMidStreets,southwestMidStreetBounds} from "./15-21491-9901/southwest-mid-streets";
import {drawNorthMulyankaSurface,northMulyankaSurfaceBounds} from "./15-21492-9900/river-north-surface";

import {drawKrasavinskayaWest,krasavinskayaWestBounds} from "./15-21491-9901/krasavinskaya-west-gap";
import {drawWestMulyankaLoopCompletion,westMulyankaLoopBounds} from "./15-21492-9901/river-west-loop-completion";
import {drawArtemyevskayaPublicShell,artemyevskayaPublicCellBounds} from "./15-21492-9901/artemyevskaya-public-shell";

import {drawObservedStroiteley,observedStroiteleyBounds} from "./15-21491-9901/stroiteley-observed-row";
import {drawSouthwestMidStreetDetails,southwestMidStreetDetailBounds} from "./15-21491-9901/southwest-mid-streets/street-detail";

import {drawEastShkolnayaCourtApproach,eastShkolnayaCourtApproachBounds} from "./15-21492-9901/east-shkolnaya-court-approach";
import {drawLowerSlobodskayaSouth,lowerSlobodskayaSouthBounds} from "./15-21491-9902/lower-slobodskaya-south";
import {drawMedovySourceLoop,medovySourceLoopBounds} from "./15-21492-9901/medovy-source-loop";
import {drawPodlesnayaEastCourt,podlesnayaEastCourtBounds} from "./15-21493-9900/podlesnaya-east-court";
import {drawPodlesnayaNorthServices,podlesnayaNorthServicesBounds} from "./15-21493-9900/podlesnaya-north-services";
import {drawPodlesnayaResidentialSpur,podlesnayaResidentialSpurBounds} from "./15-21493-9900/podlesnaya-residential-spur";
import {drawPodlesnayaForestAccess,podlesnayaForestAccessBounds} from "./15-21493-9900/podlesnaya-forest-access";
import {drawPodlesnayaSouthForestLoop,podlesnayaSouthForestLoopBounds} from "./15-21493-9901/podlesnaya-south-forest-loop";
import {drawPodlesnayaDeepForest,podlesnayaDeepForestBounds} from "./15-21493-9902/podlesnaya-deep-forest";
import {drawSouthernForestNetwork,southernForestNetworkBounds} from "./15-21493-9903/southern-forest-network";
import {drawVodVisibleNeighbors,vodVisibleNeighborsCellBounds} from "./15-21491-9902/vodoprovodnaya-visible-neighbors";
import {drawVodLowerVisible,vodLowerVisibleCellBounds} from "./15-21491-9902/vodoprovodnaya-lower-visible-front";
import {drawUpperMulyanskaTowerCourt,upperMulyanskaTowerCourtBounds} from "./15-21493-9900/upper-mulyanska-tower-court";
import {drawUpperMulyanskaPublicCorner,upperMulyanskaPublicCornerBounds} from "./15-21493-9900/upper-mulyanska-public-corner";
import {drawSecondMulyanskaNorthSideApproach,secondMulyanskaNorthSideApproachBounds} from "./15-21493-9900/second-mulyanska-north-side-approach";
import {drawVstrechnayaMulyanskaBlock,vstrechnayaMulyanskaBlockBounds} from "./15-21493-9900/vstrechnaya-mulyanska-block";
import {drawVstrechnayaNorthForest,vstrechnayaNorthForestBounds} from "./15-21493-9901/vstrechnaya-north-forest";
import {drawVstrechnayaForestEdge,vstrechnayaForestEdgeBounds} from "./15-21493-9902/vstrechnaya-forest-edge";
import {drawSoutheastLeisurePavilions,southeastLeisurePavilionsBounds} from "./15-21492-9902/southeast-leisure-pavilions";
import {drawSoutheastLeisureWalkLinks,southeastLeisureWalkLinksBounds} from "./15-21492-9902/southeast-leisure-walk-links";
import {drawEastFootpathCourts,eastFootpathCourtsBounds} from "./15-21492-9901/east-footpath-courts";
import {drawEastResidentialCrossingLink,eastResidentialCrossingLinkBounds} from "./15-21492-9901/east-residential-crossing-link";
import {drawEastCivicSidewalkNetwork,eastCivicSidewalkNetworkBounds} from "./15-21492-9901/east-civic-sidewalk-network";
import {drawEastCivicCourtBranches,eastCivicCourtBranchesBounds} from "./15-21492-9901/east-civic-court-branches";
import {drawEastArtemyevskayaWalkSeam,eastArtemyevskayaWalkSeamBounds} from "./15-21492-9901/east-artemyevskaya-walk-seam";
import {drawEastRetailWalkInfill,eastRetailWalkInfillBounds} from "./15-21492-9901/east-retail-walk-infill";
import {drawNorthRetailTransverseWalk,northRetailTransverseWalkBounds} from "./15-21492-9900/north-retail-transverse-walk";

import {drawKamskayaWestInnerCourt,kamskayaWestInnerCourtBounds} from "./15-21491-9902/kamskaya-west-inner-court";
import {drawLowerSlobodskayaVerge,lowerSlobodskayaVergeBounds} from "./15-21491-9902/lower-slobodskaya-verge";
import {drawVodOpenVerge,vodOpenVergeCellBounds} from "./15-21491-9902/vodoprovodnaya-open-verge";
import {drawVodNabFootway,vodNabFootwayCellBounds} from "./15-21491-9902/naberezhnaya-vodoprovodnaya-footway";
import {drawLowerSlobodskayaRoad,lowerSlobodskayaRoadBounds} from "./15-21491-9902/lower-slobodskaya-road";
import {drawShkolnayaObservedGround,shkolnayaObservedGroundBounds} from "./15-21492-9901/shkolnaya-observed-ground";

import {drawShosseynayaStroiteleyVerges,shosseynayaStroiteleyVergeBounds} from "./15-21491-9900/observed-shosseynaya-stroiteley-verges";

import {drawEastCabinLink,eastCabinLinkBounds} from "./15-21491-9901/east-cabin-link";
import {drawEastStreetfront,eastStreetfrontBounds} from "./15-21492-9901/river-west-streetfront";

import {drawKrasavinskayaStreet,krasavinskayaStreetCellBounds} from "./15-21492-9900/northeast-krasavinskaya-street";
import {drawSouthwestFrontageSite,southwestFrontageSiteBounds} from "./15-21491-9901/southwest-mid-streets/frontage-site";
import {drawSouthwestApartmentDiagonal,southwestApartmentDiagonalBounds} from "./15-21491-9901/southwest-mid-streets/apartment-diagonal";
import {drawSouthwestObservedPlaycourt,southwestObservedPlaycourtBounds} from "./15-21491-9901/southwest-mid-streets/observed-south-playcourt";
import {drawSouthwestEdgeServiceCourt,southwestEdgeServiceCourtBounds} from "./15-21491-9901/southwest-mid-streets/edge-service-court";
import {drawSouthwestShosseynayaEastFront,southwestShosseynayaEastFrontBounds} from "./15-21491-9901/southwest-mid-streets/shosseynaya-east-front";
import {drawIndustrialFrontage,industrialFrontageBounds} from "./15-21491-9901/vodoprovodnaya-industrial";
import {drawVodoprovodnayaFrontage,vodoprovodnayaFrontageBounds} from "./15-21491-9902/vodoprovodnaya-frontage";
import {drawVodoprovodnayaBrickFront,vodoprovodnayaBrickFrontBounds} from "./15-21491-9902/vodoprovodnaya-brick-front";
import {drawVodoprovodnayaEndFront,vodoprovodnayaEndFrontBounds} from "./15-21491-9902/vodoprovodnaya-end-front";
import {drawLowerVodoprovodnayaCourt,lowerVodoprovodnayaCourtBounds} from "./15-21491-9902/lower-vodoprovodnaya-court";
import {drawLowerVodoprovodnayaServiceFront,lowerVodoprovodnayaServiceFrontBounds} from "./15-21491-9902/lower-vodoprovodnaya-service-front";
import {drawLowerSlobodskayaFront,lowerSlobodskayaFrontBounds} from "./15-21491-9902/lower-slobodskaya-fronts";
import {drawLowerVodoprovodnayaGreenFront,lowerVodoprovodnayaGreenFrontBounds} from "./15-21491-9902/lower-vodoprovodnaya-green-front";

import {drawNorthStroiteleyVerge,northStroiteleyVergeBounds} from "./15-21492-9900/north-stroiteley-streetfront";

import {drawKrasavinskayaNorthFrontage,krasavinskayaNorthFrontageBounds} from "./15-21492-9900/krasavinskaya-north-frontage";
import {drawShosseynayaLinkYard,shosseynayaLinkYardBounds} from "./15-21491-9900/shosseynaya-stroiteley-link-yard";

type Box=readonly [number,number,number,number];
const bounds:Record<string,Box>={...yablokovaApproachCellBounds};
for(const [id,b] of [...Object.entries(yablokovaFirstPublicBlockCellBounds),...Object.entries(yablokovaFourCellBounds),...Object.entries(yablokovaPublicAdvanceCellBounds),...Object.entries(yablokovaSixCellBounds),...Object.entries(yablokovaHousingCellBounds),...Object.entries(westMulyankaTrackCellBounds),...Object.entries(northwestRowBounds),...Object.entries(mulyankaFirstBlockCellBounds),...Object.entries(eastMidDistrictBounds),...Object.entries(yablokovaSchoolLinkCellBounds),...Object.entries(southMulyankaTrackCellBounds),...Object.entries(mulyankaOuterCellBounds),...Object.entries(stroiteleyJunctionBounds),...Object.entries(shkolnayaWestSeamBounds),...Object.entries(mulyankaCrossingCellBounds),...Object.entries(northwestHousingBounds),...Object.entries(mulyankaSurfaceCellBounds),...Object.entries(artemyevskayaCellBounds),...Object.entries(northeastNifantovaCellBounds),...Object.entries(shosseynayaNetworkBounds),...Object.entries(westMulyankaNeighborhoodCellBounds),...Object.entries(yablokovaMiddleLinkBounds),...Object.entries(northeastKrasavinskayaNetworkCellBounds),...Object.entries(northwestPublicBranchesBounds),...Object.entries(shkolnayaFootwaysBounds),...Object.entries(southwestMidStreetBounds),...Object.entries(northMulyankaSurfaceBounds),...Object.entries(krasavinskayaWestBounds),...Object.entries(westMulyankaLoopBounds),...Object.entries(artemyevskayaPublicCellBounds),...Object.entries(observedStroiteleyBounds),...Object.entries(southwestMidStreetDetailBounds),...Object.entries(shkolnayaObservedGroundBounds),...Object.entries(eastFootpathCourtsBounds),...Object.entries(eastResidentialCrossingLinkBounds),...Object.entries(eastCivicSidewalkNetworkBounds),...Object.entries(eastCivicCourtBranchesBounds),...Object.entries(eastArtemyevskayaWalkSeamBounds),...Object.entries(eastRetailWalkInfillBounds),...Object.entries(northRetailTransverseWalkBounds),...Object.entries(southeastLeisurePavilionsBounds),...Object.entries(southeastLeisureWalkLinksBounds),...Object.entries(vstrechnayaForestEdgeBounds),...Object.entries(vstrechnayaNorthForestBounds),...Object.entries(vstrechnayaMulyanskaBlockBounds),...Object.entries(upperMulyanskaTowerCourtBounds),...Object.entries(upperMulyanskaPublicCornerBounds),...Object.entries(secondMulyanskaNorthSideApproachBounds),...Object.entries(podlesnayaEastCourtBounds),...Object.entries(podlesnayaNorthServicesBounds),...Object.entries(podlesnayaResidentialSpurBounds),...Object.entries(podlesnayaForestAccessBounds),...Object.entries(podlesnayaSouthForestLoopBounds),...Object.entries(podlesnayaDeepForestBounds),...Object.entries(southernForestNetworkBounds),...Object.entries(vodVisibleNeighborsCellBounds),...Object.entries(vodLowerVisibleCellBounds),...Object.entries(medovySourceLoopBounds),...Object.entries(eastShkolnayaCourtApproachBounds),...Object.entries(lowerSlobodskayaSouthBounds),...Object.entries(lowerSlobodskayaRoadBounds),...Object.entries(vodNabFootwayCellBounds),...Object.entries(vodOpenVergeCellBounds),...Object.entries(lowerSlobodskayaVergeBounds),...Object.entries(kamskayaWestInnerCourtBounds),...Object.entries(shosseynayaStroiteleyVergeBounds),...Object.entries(eastStreetfrontBounds),...Object.entries(eastCabinLinkBounds),...Object.entries(krasavinskayaStreetCellBounds),...Object.entries(southwestFrontageSiteBounds),...Object.entries(southwestApartmentDiagonalBounds),...Object.entries(southwestObservedPlaycourtBounds),...Object.entries(southwestEdgeServiceCourtBounds),...Object.entries(southwestShosseynayaEastFrontBounds),...Object.entries(industrialFrontageBounds),...Object.entries(vodoprovodnayaFrontageBounds),...Object.entries(vodoprovodnayaBrickFrontBounds),...Object.entries(vodoprovodnayaEndFrontBounds),...Object.entries(lowerVodoprovodnayaCourtBounds),...Object.entries(lowerVodoprovodnayaServiceFrontBounds),...Object.entries(lowerSlobodskayaFrontBounds),...Object.entries(lowerVodoprovodnayaGreenFrontBounds),...Object.entries(northStroiteleyVergeBounds),...Object.entries(krasavinskayaNorthFrontageBounds),...Object.entries(shosseynayaLinkYardBounds)]){
 const [e0,n0,e1,n1]=b;
 if(e0===undefined||n0===undefined||e1===undefined||n1===undefined||b.length!==4||!b.every(Number.isFinite)||e0>e1||n0>n1)
  throw Error("Invalid northeast expansion cell bounds: "+id);
 const prev=bounds[id];
 bounds[id]=prev?[Math.min(prev[0],e0),Math.min(prev[1],n0),Math.max(prev[2],e1),Math.max(prev[3],n1)]:[e0,n0,e1,n1];
}
export const northeastExpansionCellBounds:Readonly<Record<string,Box>>=Object.freeze(bounds);

/** Identical authorship for the overview, full preview and individually loaded 96m tiles. */
export function drawNortheastExpansion(s:Survey,id?:string,overview=false,showArchiveShells=true){
 drawKondratovoYablokovaApproach(s,id);
 drawYablokovaFirstPublicBlock(s,id);
 drawKondratovoYablokovaPublicAdvance(s,id);
 drawWestMulyankaTrack(s,id);
 drawYablokovaSchoolLink(s,id);
 drawSouthMulyankaTrack(s,id);
 drawStroiteleyJunction(s,id);
 drawShkolnayaWestSeam(s,id);
 drawMulyankaRiverSurface(s,id);
 drawArtemyevskayaLink(s,id);
 drawNortheastNifantovaConnector(s,id);
 drawYablokovaMiddleLink(s,id);
 drawShosseynayaNetwork(s,id,overview);
 drawWestMulyankaNeighborhood(s,id);
 drawNortheastMulyankaCrossing(s,id);
 drawNortheastKrasavinskayaNetworkGaps(s,id);
 drawNorthwestPublicBranches(s,id,overview);
 drawShkolnayaFootways(s,id);
 drawSouthwestMidStreets(s,id);
 if(!overview){
  drawSouthwestMidStreetDetails(s,id);
  drawShkolnayaObservedGround(s,id);
  drawEastFootpathCourts(s,id,showArchiveShells,true);
  drawEastResidentialCrossingLink(s,id,showArchiveShells,true);
  drawEastCivicSidewalkNetwork(s,id,showArchiveShells,true);
  drawEastCivicCourtBranches(s,id,showArchiveShells,true);
  drawEastArtemyevskayaWalkSeam(s,id,showArchiveShells,true);
  drawEastRetailWalkInfill(s,id,showArchiveShells,true);
  drawNorthRetailTransverseWalk(s,id,showArchiveShells,true);
  drawMedovySourceLoop(s,id);
  drawSoutheastLeisurePavilions(s,id,showArchiveShells,true);
  drawSoutheastLeisureWalkLinks(s,id,showArchiveShells,true);
  drawVstrechnayaForestEdge(s,id,showArchiveShells,true);
  drawVstrechnayaNorthForest(s,id,showArchiveShells,true);
  drawVstrechnayaMulyanskaBlock(s,id,showArchiveShells,true);
  drawUpperMulyanskaTowerCourt(s,id,showArchiveShells,true);
  drawUpperMulyanskaPublicCorner(s,id,showArchiveShells,true);
  drawSecondMulyanskaNorthSideApproach(s,id,showArchiveShells,true);
  drawPodlesnayaEastCourt(s,id,showArchiveShells,true);
  drawPodlesnayaNorthServices(s,id,showArchiveShells,true);
  drawPodlesnayaResidentialSpur(s,id,showArchiveShells,true);
  drawPodlesnayaForestAccess(s,id,showArchiveShells,true);
  drawPodlesnayaSouthForestLoop(s,id,showArchiveShells,true);
  drawPodlesnayaDeepForest(s,id,showArchiveShells,true);
  drawSouthernForestNetwork(s,id,showArchiveShells,true);
  drawVodVisibleNeighbors(s,id,false,true);
  drawVodLowerVisible(s,id,false,true);
  drawEastShkolnayaCourtApproach(s,id,showArchiveShells,true);
  drawLowerSlobodskayaSouth(s,id,true);
  drawLowerSlobodskayaRoad(s,id,overview);
  drawVodNabFootway(s,id,false,true);
  drawVodOpenVerge(s,id,false,true);
  if(!overview){drawLowerSlobodskayaVerge(s,id);drawKamskayaWestInnerCourt(s,id,showArchiveShells);}
  drawShosseynayaStroiteleyVerges(s,id,overview);
  drawEastStreetfront(s,id);
  drawEastCabinLink(s,id,showArchiveShells,true);
  drawKrasavinskayaStreet(s,id);
  drawSouthwestFrontageSite(s,id);
  drawSouthwestApartmentDiagonal(s,id);
  drawSouthwestObservedPlaycourt(s,id);
  drawSouthwestEdgeServiceCourt(s,id);
  drawSouthwestShosseynayaEastFront(s,id);
  drawNorthStroiteleyVerge(s,id);
  drawKrasavinskayaNorthFrontage(s,id);
  drawShosseynayaLinkYard(s,id);
 }
 drawNorthMulyankaSurface(s,id);
 drawKrasavinskayaWest(s,id);
 drawWestMulyankaLoopCompletion(s,id);
 if(overview){
  drawMulyankaOuterOverview(s,showArchiveShells);
  if(showArchiveShells)drawNorthwestHousingOverview(s,false);
 }
 const surveyed=Number(!!drawKondratovoYablokovaFour(s,id))+Number(!!drawKondratovoYablokovaSix(s,id))+
  (overview?(showArchiveShells?drawNorthwestResidentialRow(s,id):0):drawObservedStroiteley(s,id));
 if(!showArchiveShells){
  drawNortheastMulyankaFirstBlock(s,id,false);
  if(!overview)drawNortheastMulyankaOuter(s,id,false);
  return surveyed;
 }
 drawVodoprovodnayaFrontage(s,id,showArchiveShells,!overview);
 drawVodoprovodnayaBrickFront(s,id,showArchiveShells,!overview);
 drawVodoprovodnayaEndFront(s,id,showArchiveShells,!overview);
 drawLowerVodoprovodnayaCourt(s,id,overview?"archive":"panorama",showArchiveShells);
 drawLowerVodoprovodnayaServiceFront(s,id,showArchiveShells,!overview);
 drawLowerSlobodskayaFront(s,id,showArchiveShells,!overview);
 drawLowerVodoprovodnayaGreenFront(s,id,showArchiveShells,!overview);
 drawIndustrialFrontage(s,id,showArchiveShells,!overview);
 return surveyed+drawYablokovaHousingStrip(s,id,!overview)+Number(!!drawArtemyevskayaPublicShell(s,id,!overview))
  +drawNortheastMulyankaFirstBlock(s,id,true,!overview)+drawEastMidDistrict(s,id,!overview)+(overview?0:drawNortheastMulyankaOuter(s,id)+drawNorthwestHousing(s,id));
}
