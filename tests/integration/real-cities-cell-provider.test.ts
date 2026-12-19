import { suvorovaTransitBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9904/suvorova-transit-front";
import { suvorovaSouthAccessBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9904/suvorova-south-access";
import { suvorovaSouthSeamBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9904/suvorova-south-seam";
import { suvorovaFieldTailBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-field-tail";
import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import catalog from "../../asset-packs/real-cities/gallery";
import { buildRegionalContext, promotedGroups } from "../../asset-packs/real-cities/perm/kondratovo/area/district";
import { addressLoads } from "../../asset-packs/real-cities/perm/kondratovo/stream/owners.generated";
import { nativeModel } from "../../asset-packs/real-cities/perm/kondratovo/native-frame";
import { yablokovaApproachCells } from "../../asset-packs/real-cities/perm/kondratovo/chunks/yablokova-approach";
import { northwestRowBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/northwest-residential-row";
import { mulyankaFirstBlockCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block";
import { mulyankaOuterCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";
import { yablokovaSchoolLinkCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-school-link";
import { southMulyankaTrackCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-southern-track";
import { eastMidDistrictBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/district-layer";
import { kirovaTaezhnayaCells } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/kirova-taezhnaya";
import { stroiteleyJunctionBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/stroiteley-source-junction";
import { shkolnayaWestSeamBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/yablokova-school-west-seam";
import { secondDalnyayaCells } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/second-dalnyaya-west";
import { yablokovaMiddleLinkBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-middle-link";
import { northeastNifantovaCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-nifantova-connector";
import { shosseynayaNetworkBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/shosseynaya-public-network";
import { westMulyankaNeighborhoodCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-neighborhood";
import { raduzhnayaNorthwestCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/raduzhnaya-northwest";
import { northwestHousingBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import { mulyankaSurfaceCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-surface";
import { artemyevskayaCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/artemyevskaya-source-link";
import { taezhnayaRaduzhnayaCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/taezhnaya-raduzhnaya";
import { bulkDistrictCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/district-bulk-expansion";
import { mulyankaCrossingCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-crossing";
import { northeastKrasavinskayaNetworkCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-krasavinskaya-network-gaps";
import { northwestPublicBranchesBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import { shkolnayaFootwaysBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-public-footway-infill";
import { southwestMidStreetBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets";
import { northMulyankaSurfaceBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/river-north-surface";
import { poputnayaLesnayaCellBounds } from '../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/poputnaya-lesnaya';
import { krasavinskayaWestBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/krasavinskaya-west-gap";
import { westMulyankaLoopBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-loop-completion";
import { centralPublicVergeCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-public-verges";
import { sportivnayaNikolskayaCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sportivnaya-nikolskaya";
import { krasavinskayaStreetCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-krasavinskaya-street";
import { southwestFrontageSiteBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/frontage-site";
import { northStroiteleyVergeBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/north-stroiteley-streetfront";
import { krasavinskayaNorthFrontageBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/krasavinskaya-north-frontage";
import { shosseynayaLinkYardBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/shosseynaya-stroiteley-link-yard";
import { lowerSlobodskayaStreetBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/slobodskaya-svetlaya/lower-street-context";
import {eastCabinLinkBounds,eastCabinLinkCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/east-cabin-link";
import { eastStreetfrontBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront";
import { shosseynayaStroiteleyVergeBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/observed-shosseynaya-stroiteley-verges";
import {shkolnayaNorthRowBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-shkolnaya-north-row";
import {shkolnayaCourtConnectorBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-shkolnaya-court-connector";
import {kamskayaWestInnerCourtBounds,kamskayaWestInnerCourtCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/kamskaya-west-inner-court";
import {lowerSlobodskayaVergeBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-verge";
import {vodOpenVergeCellBounds,vodOpenVergeCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-open-verge";
import {vodNabFootwayCellBounds,vodNabFootwayCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-vodoprovodnaya-footway";
import {lowerSlobodskayaRoadBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-road";
import { shkolnayaObservedGroundBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";
import { observedStroiteleyBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/stroiteley-observed-row";
import { southwestMidStreetDetailBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/street-detail";
import { slobodskayaSvetlayaCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/slobodskaya-svetlaya";
import {naberezhnayaEastBlockCellBounds,naberezhnayaEastBlockHouses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-east-block";
import {naberezhnayaWestLinkCellBounds,naberezhnayaWestLinkHouses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-west-link";
import {northNaberezhnayaCellBounds,northNaberezhnayaHouses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-north";
import {lowerSlobodskayaSouthBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-south";
import {eastShkolnayaCourtApproachBounds,eastShkolnayaCourtApproachCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-shkolnaya-court-approach";
import {eastResidentialCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential";
import {yablokovaNorthForkCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9899/northeast-yablokova-north-fork";
import {northBoundaryArchiveCards,northCorridorCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-boundary-extension";
import {medovySourceLoopBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/medovy-source-loop";
import {podlesnayaEastCourtBounds,podlesnayaEastCourtCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-east-court";
import {podlesnayaNorthServicesBounds,podlesnayaNorthServicesCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-north-services";
import {podlesnayaResidentialSpurBounds,podlesnayaResidentialSpurCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-residential-spur";
import {podlesnayaForestAccessBounds,podlesnayaForestAccessCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-forest-access";
import {podlesnayaSouthForestLoopBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9901/podlesnaya-south-forest-loop";
import {podlesnayaDeepForestBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9902/podlesnaya-deep-forest";
import {southernForestNetworkBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9903/southern-forest-network";
import {vodVisibleNeighborsCellBounds,vodVisibleNeighborsCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-visible-neighbors";
import {vodLowerVisibleCellBounds,vodLowerVisibleCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-lower-visible-front";
import {upperMulyanskaTowerCourtBounds,upperMulyanskaTowerCourtCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/upper-mulyanska-tower-court";
import {upperMulyanskaPublicCornerBounds,upperMulyanskaPublicCornerCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/upper-mulyanska-public-corner";
import {secondMulyanskaNorthSideApproachBounds,secondMulyanskaNorthSideApproachCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/second-mulyanska-north-side-approach";
import {vstrechnayaMulyanskaBlockBounds,vstrechnayaMulyanskaBlockCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/vstrechnaya-mulyanska-block";
import {vstrechnayaNorthForestBounds,vstrechnayaNorthForestCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9901/vstrechnaya-north-forest";
import {vstrechnayaForestEdgeBounds,vstrechnayaForestEdgeCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9902/vstrechnaya-forest-edge";
import {southeastLeisurePavilionsBounds,southeastLeisurePavilionsCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9902/southeast-leisure-pavilions";
import {southeastLeisureWalkLinksBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9902/southeast-leisure-walk-links";
import {eastFootpathCourtsBounds,eastFootpathCourtsCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-footpath-courts";
import {eastResidentialCrossingLinkBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-residential-crossing-link";
import {eastCivicSidewalkNetworkBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-civic-sidewalk-network";
import {eastCivicCourtBranchesBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-civic-court-branches";
import {eastArtemyevskayaWalkSeamBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-artemyevskaya-walk-seam";
import {eastRetailWalkInfillBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-retail-walk-infill";
import {northRetailTransverseWalkBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/north-retail-transverse-walk";
import {naberezhnayaCellBounds,naberezhnayaHouses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/naberezhnaya";
import { centralSlobodskayaCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import { lesnayaSouthBlockCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/lesnaya-south-block";
import { lesnayaWestBlockCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/lesnaya-west-block";
import { lesnayaNorthBlockCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/lesnaya-north-block";
import { artemyevskayaPublicCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/artemyevskaya-public-shell";
import { districtExpansionCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/district-expansion";
import { suvorovaFrontageCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-frontage";
import { suvorovaFieldJunctionBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-field-junction";
import { g6708719854 } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/g6708719854";
import { yablokovaHousingCellBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip";
import { southwestObservedPlaycourtBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/observed-south-playcourt";
import { vodoprovodnayaFrontageBounds,vodoprovodnayaFrontageCards } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-frontage";
import { centralTownhouseApproachBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-townhouse-approach";
import { southwestEdgeServiceCourtBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/edge-service-court";
import { southwestShosseynayaEastFrontBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/shosseynaya-east-front";
import { industrialFrontageBounds,industrialFrontageCards } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/vodoprovodnaya-industrial";
import { vodoprovodnayaBrickFrontBounds,vodoprovodnayaBrickFrontCards } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-brick-front";
import { lowerVodoprovodnayaCourtBounds,lowerVodoprovodnayaCourtCards } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-court";
import { vodoprovodnayaEndFrontBounds,vodoprovodnayaEndFrontCards } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-end-front";
import { lowerVodoprovodnayaServiceFrontBounds,lowerVodoprovodnayaServiceFrontCards } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-service-front";
import { centralGardenWalkBounds } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-garden-walk";
import {vodJunctionWalkCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-vodoprovodnaya-junction-walk";
import {slobodskayaBrickRowBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/slobodskaya-terraced-brick-row";
import {slobodskayaEastBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/slobodskaya-east-cottages";
import {lowerSlobodskayaFrontBounds,lowerSlobodskayaCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-fronts";
import {lowerVodoprovodnayaGreenFrontBounds,lowerVodoprovodnayaGreenFrontCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-green-front";
import { validSpatialPlan } from "../../apps/client/gallery/spatial-plan";
const card = catalog.find((c) => c.id === "perm-kondratovo-karl-marx")!,
  v = card.presets[0]!.values!;
it("offers streaming only to the composite; opens 10 framing triangles without assembling a district", async () => {
  expect(catalog.filter((c) => c.spatial)).toHaveLength(1);
  for(const entry of [...vodoprovodnayaFrontageCards,...vodoprovodnayaBrickFrontCards,...vodoprovodnayaEndFrontCards,...lowerVodoprovodnayaCourtCards,...lowerVodoprovodnayaServiceFrontCards,...lowerSlobodskayaCards,...lowerVodoprovodnayaGreenFrontCards,...kamskayaWestInnerCourtCards,...eastCabinLinkCards,...Object.values(naberezhnayaHouses).map(x=>x.card),...Object.values(northNaberezhnayaHouses).map(x=>x.card),...Object.values(naberezhnayaWestLinkHouses).map(x=>x.card),...Object.values(naberezhnayaEastBlockHouses).map(x=>x.card),...eastFootpathCourtsCards,...eastShkolnayaCourtApproachCards,...northBoundaryArchiveCards,...northCorridorCards,...eastResidentialCards,...yablokovaNorthForkCards,...southeastLeisurePavilionsCards,...vstrechnayaForestEdgeCards,...vstrechnayaNorthForestCards,...vstrechnayaMulyanskaBlockCards,...upperMulyanskaTowerCourtCards,...upperMulyanskaPublicCornerCards,...secondMulyanskaNorthSideApproachCards,...podlesnayaEastCourtCards,...podlesnayaNorthServicesCards,...podlesnayaResidentialSpurCards,...podlesnayaForestAccessCards,...vodVisibleNeighborsCards,...vodLowerVisibleCards,...vodNabFootwayCards,...vodOpenVergeCards,...industrialFrontageCards])expect(catalog.some(c=>c.id===entry.id)).toBe(true);
  const { model, plan } = await card.spatial!.open(v);
  expect(model.meshes.map((m) => m.indices.length / 3)).toEqual([10]);
  expect(validSpatialPlan(plan)).toBe(true);
  const archive = await card.spatial!.open({ ...v, heightMode: "archive" });
  expect(archive.plan.cells).toHaveLength(71);
  const oldIds = new Set(archive.plan.cells.map(c=>c.id));
  const expandedIds=Object.keys(districtExpansionCellBounds);
  expect(new Set(expandedIds)).toEqual(new Set([...yablokovaApproachCells,"x10-z8","x10-z9","x10-z7","x9-z11","x10-z11","x10-z10","x8-z9","x9-z6","x13-z8","x14-z8","x14-z9","x15-z9","x13-z9",...Object.keys(northwestRowBounds),...Object.keys(yablokovaHousingCellBounds),...Object.keys(southwestObservedPlaycourtBounds),...Object.keys(southwestEdgeServiceCourtBounds),...Object.keys(southwestShosseynayaEastFrontBounds),...Object.keys(industrialFrontageBounds),...Object.keys(vodoprovodnayaFrontageBounds),...Object.keys(vodoprovodnayaBrickFrontBounds),...Object.keys(vodoprovodnayaEndFrontBounds),...Object.keys(lowerVodoprovodnayaCourtBounds),...Object.keys(lowerVodoprovodnayaServiceFrontBounds),...Object.keys(lowerSlobodskayaFrontBounds),...Object.keys(lowerVodoprovodnayaGreenFrontBounds),...Object.keys(mulyankaFirstBlockCellBounds),...Object.keys(eastMidDistrictBounds),...secondDalnyayaCells,...Object.keys(mulyankaOuterCellBounds),...Object.keys(yablokovaSchoolLinkCellBounds),...Object.keys(southMulyankaTrackCellBounds),...kirovaTaezhnayaCells,...Object.keys(stroiteleyJunctionBounds),...Object.keys(shkolnayaWestSeamBounds),...Object.keys(bulkDistrictCellBounds),...Object.keys(mulyankaCrossingCellBounds),...Object.keys(northwestHousingBounds),...Object.keys(mulyankaSurfaceCellBounds),...Object.keys(artemyevskayaCellBounds),...Object.keys(taezhnayaRaduzhnayaCellBounds),...Object.keys(northeastNifantovaCellBounds),...Object.keys(shosseynayaNetworkBounds),...Object.keys(westMulyankaNeighborhoodCellBounds),...Object.keys(raduzhnayaNorthwestCellBounds),...Object.keys(yablokovaMiddleLinkBounds),...Object.keys(northeastKrasavinskayaNetworkCellBounds),...Object.keys(northwestPublicBranchesBounds),...Object.keys(shkolnayaFootwaysBounds),...Object.keys(southwestMidStreetBounds),...Object.keys(northMulyankaSurfaceBounds),...Object.keys(poputnayaLesnayaCellBounds),...Object.keys(krasavinskayaWestBounds),...Object.keys(westMulyankaLoopBounds),...Object.keys(lesnayaNorthBlockCellBounds),...Object.keys(artemyevskayaPublicCellBounds),...Object.keys(lesnayaWestBlockCellBounds),...Object.keys(lesnayaSouthBlockCellBounds),...Object.keys(centralSlobodskayaCellBounds),...Object.keys(naberezhnayaCellBounds),...Object.keys(northNaberezhnayaCellBounds),...Object.keys(naberezhnayaWestLinkCellBounds),...Object.keys(naberezhnayaEastBlockCellBounds),...Object.keys(eastFootpathCourtsBounds),...Object.keys(eastResidentialCrossingLinkBounds),...Object.keys(eastCivicSidewalkNetworkBounds),...Object.keys(eastCivicCourtBranchesBounds),...Object.keys(eastArtemyevskayaWalkSeamBounds),...Object.keys(eastRetailWalkInfillBounds),...Object.keys(northRetailTransverseWalkBounds),...Object.keys(southeastLeisurePavilionsBounds),...Object.keys(southeastLeisureWalkLinksBounds),...Object.keys(vstrechnayaForestEdgeBounds),...Object.keys(vstrechnayaNorthForestBounds),...Object.keys(vstrechnayaMulyanskaBlockBounds),...Object.keys(upperMulyanskaTowerCourtBounds),...Object.keys(upperMulyanskaPublicCornerBounds),...Object.keys(secondMulyanskaNorthSideApproachBounds),...Object.keys(podlesnayaEastCourtBounds),...Object.keys(podlesnayaNorthServicesBounds),...Object.keys(podlesnayaResidentialSpurBounds),...Object.keys(podlesnayaForestAccessBounds),...Object.keys(podlesnayaSouthForestLoopBounds),...Object.keys(podlesnayaDeepForestBounds),...Object.keys(southernForestNetworkBounds),...Object.keys(vodVisibleNeighborsCellBounds),...Object.keys(vodLowerVisibleCellBounds),...Object.keys(medovySourceLoopBounds),...Object.keys(eastShkolnayaCourtApproachBounds),...Object.keys(lowerSlobodskayaSouthBounds),...Object.keys(slobodskayaSvetlayaCellBounds),...Object.keys(sportivnayaNikolskayaCellBounds),...Object.keys(observedStroiteleyBounds),...Object.keys(southwestMidStreetDetailBounds),...Object.keys(shkolnayaObservedGroundBounds),...Object.keys(shkolnayaCourtConnectorBounds),...Object.keys(shkolnayaNorthRowBounds),...Object.keys(lowerSlobodskayaRoadBounds),...Object.keys(vodNabFootwayCellBounds),...Object.keys(vodOpenVergeCellBounds),...Object.keys(lowerSlobodskayaVergeBounds),...Object.keys(kamskayaWestInnerCourtBounds),...Object.keys(shosseynayaStroiteleyVergeBounds),...Object.keys(centralPublicVergeCellBounds),...Object.keys(eastStreetfrontBounds),...Object.keys(eastCabinLinkBounds),...Object.keys(krasavinskayaStreetCellBounds),...Object.keys(southwestFrontageSiteBounds),...Object.keys(northStroiteleyVergeBounds),...Object.keys(krasavinskayaNorthFrontageBounds),...Object.keys(shosseynayaLinkYardBounds),...Object.keys(lowerSlobodskayaStreetBounds),...Object.keys(suvorovaFrontageCellBounds),...Object.keys(suvorovaFieldJunctionBounds),...Object.keys(suvorovaFieldTailBounds),...Object.keys(suvorovaSouthSeamBounds),...Object.keys(suvorovaSouthAccessBounds),...Object.keys(suvorovaTransitBounds),...Object.keys(centralTownhouseApproachBounds),...Object.keys(centralGardenWalkBounds),...Object.keys(vodJunctionWalkCellBounds),...Object.keys(slobodskayaBrickRowBounds),...Object.keys(slobodskayaEastBounds)]));
  expect(plan.cells.map(c=>c.id)).toEqual([...new Set([...oldIds,...expandedIds])]);
  expect([plan.near, plan.mid, plan.far]).toEqual([66, 144, 236]);
  const xs = Array.from(archive.model.meshes[0]!.positions).filter((_, i) => i % 3 === 0);
  expect(Math.min(...xs)).toBeCloseTo(-293.01, 2);
  expect(Math.max(...xs)).toBeCloseTo(472.44, 2);
  expect(new Set(Object.keys(addressLoads))).toEqual(promotedGroups);
});
it("includes the new Suvorova street in overview and the pedestrian approach in detailed cells", async () => {
  const overview=await card.spatial!.cell(v,"overview","far");
  expect(overview.meshes.some(m=>m.surfaces?.some(s=>s.part.startsWith("suvorovaFrontage.13565979-11852634.")))).toBe(true);
  expect(overview.meshes.some(m=>m.surfaces?.some(s=>s.part.startsWith("suvorovaField.3642986.")))).toBe(true);
  const originalFetch=globalThis.fetch;
  try {
    globalThis.fetch=async input=>{
      const match=String(input).match(/\/stream-data\/cells\/(x-?\d+-z-?\d+\.json)\?/);
      if(!match?.[1])throw new Error("Unexpected request from the cell provider: "+String(input));
      return new Response(readFileSync(resolve("asset-packs/real-cities/perm/kondratovo/stream-data/cells",match[1]),"utf8"));
    };
    const cells=await Promise.all(Object.keys(suvorovaFrontageCellBounds).map(id=>card.spatial!.cell(v,id,"near")));
    expect(cells.some(model=>model.meshes.some(m=>m.surfaces?.some(s=>s.part.startsWith("suvorovaFrontage.6155426."))))).toBe(true);
  } finally {globalThis.fetch=originalFetch;}
});
it("its overview is much smaller than the full scene and is not made from detailed address builders", async () => {
  const far = await card.spatial!.cell(v, "overview", "far"),
    tris = far.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
  expect(tris).toBeGreaterThan(2000);
  // Over twice the old source coverage, while all high-elevation expansions use caps.
  expect(tris).toBeLessThan(16000);
  expect(far.meshes.some(m=>(m.part.startsWith("region/")||m.part.includes("/region/"))&&m.part.endsWith("/walls"))).toBe(false);
  const archived=await card.spatial!.cell({...v,heightMode:"archive"},"overview","far");
  expect(archived.meshes.reduce((n,m)=>n+m.indices.length/3,0)).toBeLessThan(13000);
  const outerFootprints=far.meshes.flatMap(m=>m.surfaces??[]).filter(s=>s.part.startsWith("overview-mulyanka."));
  expect(new Set(outerFootprints.map(s=>s.part.split(".")[1])).size).toBe(76);
  const northwest=far.meshes.flatMap(m=>m.surfaces??[]).filter(s=>s.part.startsWith("kondratovo.archive.northwest.b"));
  expect(new Set(northwest.map(s=>s.part.split(".")[3])).size).toBe(208);
  expect(northwest.some(s=>s.part.endsWith(".wall"))).toBe(false);
  expect(new Set(catalog.map(c=>c.id)).size).toBe(catalog.length);
  expect(far.meshes.some((m) => m.part.startsWith("overview-reviewed/"))).toBe(true);
  // Persistent public catalog is data-only; branch's generated geo data never passes through this import.
  const descriptor = readFileSync(resolve("asset-packs/real-cities/gallery.ts"), "utf8");
  expect(descriptor).not.toContain("area/catalog.generated");
  expect(descriptor).not.toMatch(/import [^()]+ from ["']\.\/gallery-full/);
});

it("streams the Yablokova approach from the same geometry as the full map without loading old payloads", async () => {
  const cellId="x9-z8";
  const parts=["kondratovo.expansion.road.7678982."+cellId+".", "kondratovo.expansion.yablokovaPublic."];
  const detail = await card.spatial!.cell(v, "x9-z8", "far");
  const overview = await card.spatial!.cell(v, "overview", "far");
  const section = (model:GalleryModel)=>model.meshes.flatMap(m=>(m.surfaces??[]).filter(s=>parts.some(p=>s.part.startsWith(p))&&(s.part.startsWith(parts[0]!)||s.part.endsWith("."+cellId))).map(s=>[
    s.part,
    Array.from(m.indices.subarray(s.firstIndex,s.firstIndex+s.indexCount)).flatMap(i=>Array.from(m.positions.subarray(i*3,i*3+3))),
  ] as const)).sort(([a],[b])=>a<b?-1:a>b?1:0);
  const local=section(detail);
  const global=section(overview);
  expect(local.some(r=>String(r[0]).startsWith(parts[0]!))).toBe(true);
  expect(local.some(r=>String(r[0]).startsWith(parts[1]!))).toBe(true);
  const {plan}=await card.spatial!.open(v);
  const b=districtExpansionCellBounds[cellId]!;
  expect(plan.cells.find(c=>c.id===cellId)?.box).toEqual([b[0],-b[3],b[2],-b[1]]);
  expect(local).toEqual(global);
  expect(local).toEqual(section(nativeModel(buildRegionalContext({...v,lod:"far"}))));
  await expect(card.spatial!.cell({...v,heightMode:"archive"}, "x9-z8", "far")).rejects.toThrow("Unknown game cell");
});
it("frames the same legacy and extended views with or without streaming", async () => {
  const overview = (await card.spatial!.open(v)).model.stage?.camera;
  const expanded = { ...v, view:"expandedOverview", heightMode:"panorama", lod:"far" };
  const expected = (await card.spatial!.open(expanded)).model.stage?.camera;
  const full = await card.build(expanded);
  expect(expected).toHaveLength(7);
  expect(expected).not.toEqual(overview);
  expect(full.stage?.camera).toEqual(expected);
  expect((await card.spatial!.open({...expanded,heightMode:"archive"})).model.stage?.camera).toEqual(overview);
});
it("has one Yablokova 4 owner, the same full and streamed facade, and an independent asset card",async()=>{
  const key="x9-z7",prefix="kondratovo.5733085417.",mode={...v,lod:"far",heightMode:"panorama"};
  const collect=(m:GalleryModel)=>m.meshes.flatMap(g=>(g.surfaces??[]).filter(s=>s.part.startsWith(prefix)).map(s=>[
    s.part,Array.from(g.indices.subarray(s.firstIndex,s.firstIndex+s.indexCount)).flatMap(i=>Array.from(g.positions.subarray(i*3,i*3+3))),
  ]));
  const owner=await card.spatial!.cell(mode,key,"far");
  expect(owner.facts?.nativeOwnerDraws).toBe(1);
  expect(collect(owner).length).toBeGreaterThan(0);
  expect(collect(owner).sort()).toEqual(collect(await card.build(mode)).sort());
  expect(collect(owner).sort()).toEqual(collect(await card.spatial!.cell(mode,"overview","far")).sort());
  expect(collect(await card.spatial!.cell(mode,"x9-z8","far"))).toEqual([]);
  const standalone=catalog.find(c=>c.id==="perm-kondratovo-yablokova-4")!;
  expect(standalone.spatial).toBeUndefined();
  expect((await standalone.build(mode)).facts?.sourceGroup).toBe("5733085417");
});
it("loads Yablokova 6 once using bounds covering its real cross-cell footprint", async()=>{
  const vals={...v,lod:"far",heightMode:"panorama"}, provider=card.spatial!;
  const id="x10-z7", prefix="kondratovo.6013131836.";
  const parts=(m:GalleryModel)=>m.meshes.flatMap(g=>(g.surfaces??[]).map(s=>s.part).filter(p=>p.startsWith(prefix))).sort();
  const owner=await provider.cell(vals,id,"far");
  expect(owner.facts?.nativeOwnerDraws).toBe(1);
  expect(parts(owner).length).toBeGreaterThan(0);
  expect(parts(owner)).toEqual(parts(await card.build(vals)));
  expect(parts(owner)).toEqual(parts(await provider.cell(vals,"overview","far")));
  expect(parts(await provider.cell(vals,"x9-z7","far"))).toEqual([]);
  const bounds=(await provider.open(vals)).plan.cells.find(c=>c.id===id)!.box;
  expect(bounds[0]).toBeLessThan(960);
  expect(bounds[3]).toBeGreaterThan(-672);
  const standalone=catalog.find(c=>c.id==="perm-kondratovo-yablokova-6")!;
  expect((await standalone.build(vals)).facts?.sourceGroup).toBe("6013131836");
});
it("registers the five coarse Yablokova sources individually and streams each exactly once", async()=>{
  const vals={...v,lod:"far",heightMode:"panorama"}, provider=card.spatial!;
  const routes=[["1562720968","x9-z11"],["1562720972","x10-z11"],["4556209091","x10-z10"],["5650946687","x8-z9"],["6013127916","x9-z6"]] as const;
  const layer=await provider.cell(vals,"overview","far");
  for(const [gid,id] of routes){
    const c=catalog.find(c=>c.id==="perm-kondratovo-yablokova-shell-"+gid)!;
    expect((await c.build(vals)).facts?.sourceGroup).toBe(gid);
    const owner=await provider.cell(vals,id,"far");
    const parts=(m:GalleryModel)=>m.meshes.flatMap(g=>(g.surfaces??[]).map(s=>s.part).filter(p=>p.startsWith("kondratovo."+gid+"."))).sort();
    expect(parts(owner).length).toBeGreaterThan(0);
    expect(parts(owner).some(p=>p.includes(".base.schematicWindow."))).toBe(true);
    expect(parts(layer).some(p=>p.includes(".base."))).toBe(false);
    expect(parts(owner).filter(p=>p.includes(".roof."))).toEqual(parts(layer).filter(p=>p.includes(".roof.")));
    expect(owner.facts?.nativeOwnerDraws).toBeGreaterThanOrEqual(1);
  }
  expect((await provider.cell(vals,"x15-z9","far")).meshes.length).toBeGreaterThan(0);
});
it("opens the new Sadovyi 4A both as its own asset and in its streamed owner cell", async()=>{
  const vals={...v,lod:"near",heightMode:"panorama"}, provider=card.spatial!;
  const own=catalog.find(c=>c.id===g6708719854.card.id);
  expect(own).toBeDefined();
  expect((await own!.build(vals)).facts?.sourceGroup).toBe("6708719854");
  const {plan}=await provider.open(vals);
  expect(plan.cells.filter(c=>c.id===g6708719854.cell)).toHaveLength(1);
  const city=await provider.cell(vals,g6708719854.cell,"near");
  expect(city.meshes.some(m=>m.surfaces?.some(s=>s.part.startsWith("kondratovo.6708719854.")&&s.part.endsWith(".verticalGlazing")))).toBe(true);
});

it("streams a source-height southwest bulk building only through its owner cell",async()=>{
  const vals={...v,lod:"far",heightMode:"panorama"};
  const loader=card.spatial!,parts=(m:GalleryModel)=>m.meshes.flatMap(g=>(g.surfaces??[]).map(s=>s.part).filter(p=>p.startsWith("archiveSouthwestMid.1580110684.")||p.startsWith("rough1580110684.")));
  const c=await loader.cell(vals,"x5-z11","far");
  expect(parts(c).some(p=>p.includes(".base.baseWall."))).toBe(true);
  expect(parts(await loader.cell(vals,"x4-z11","far"))).toEqual([]);
  const overview=parts(await loader.cell(vals,"overview","far"));
  expect(overview.length).toBeGreaterThan(0);
  expect(overview.every(p=>!p.includes(".wall")&&!p.includes(".base."))).toBe(true);
  const full=await card.build(vals);
  expect(parts(full).sort()).toEqual(parts(c).sort());
  expect(full.facts?.bulkExpansionSourceOwners).toBe(120);
});
it("streams the surveyed brick-border roofs without a second schematic owner", async () => {
  const values = {...v, lod: "near", heightMode: "panorama"};
  const originalFetch = globalThis.fetch;
  const cells = await (async () => {
    try {
      globalThis.fetch = async input => {
        const match = String(input).match(/\/stream-data\/cells\/(x-?\d+-z-?\d+\.json)\?/);
        if (!match?.[1]) throw new Error("Unexpected request from the cell provider: " + String(input));
        return new Response(readFileSync(resolve("asset-packs/real-cities/perm/kondratovo/stream-data/cells", match[1]), "utf8"));
      };
      return await Promise.all(["x3-z2", "x4-z2"].map(id => card.spatial!.cell(values, id, "near")));
    } finally { globalThis.fetch = originalFetch; }
  })();
  const faces = cells.flatMap(cell => cell.meshes.flatMap(mesh => mesh.surfaces ?? []));
  expect(faces.some(face => face.part.startsWith("kondratovo.vodBrickBorder."))).toBe(true);
  for (const id of ["4155247406", "3904604730"]) {
    const owner = faces.filter(face => face.part.includes(id));
    expect(owner.some(face => face.partType?.includes("partialPhotoRoof"))).toBe(true);
    expect(owner.some(face => face.part.startsWith("rough" + id + "."))).toBe(false);
  }
});
