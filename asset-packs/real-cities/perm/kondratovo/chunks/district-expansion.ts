import {drawSuvorovaTransitFront,suvorovaTransitBounds} from "./15-21491-9904/suvorova-transit-front";
import {drawSuvorovaSouthAccess,suvorovaSouthAccessBounds} from "./15-21491-9904/suvorova-south-access";
import {drawSuvorovaSouthSeam,suvorovaSouthSeamBounds} from "./15-21491-9904/suvorova-south-seam";
import {drawSuvorovaFieldTail,suvorovaFieldTailBounds} from "./15-21491-9903/suvorova-field-tail";
import type {Survey} from "../../../construction/observed-model";
import {drawNortheastExpansion,northeastExpansionCellBounds} from "./northeast-expansion";
import {drawVodJunctionWalk,vodJunctionWalkCellBounds} from "./15-21491-9902/northeast-vodoprovodnaya-junction-walk";
import {drawSlobodskayaBrickRow,slobodskayaBrickRowBounds} from "./15-21491-9902/slobodskaya-terraced-brick-row";
import {drawSlobodskayaEastCottages,slobodskayaEastBounds} from "./15-21491-9902/slobodskaya-east-cottages";
import {drawSadovoeEastOuterMouth} from "./15-21491-9903/sadovoe-east-outer-mouth";
import {drawSadovoeRetailApproach} from "./15-21491-9903/sadovoe-retail-approach";
import {drawSadovoeRetailForecourt} from "./15-21491-9903/sadovoe-retail-forecourt";
import {drawSecondDalnyayaWest,secondDalnyayaCellBounds} from "./15-21490-9902/second-dalnyaya-west";

import {drawKirovaTaezhnaya,kirovaTaezhnayaCellBounds} from "./15-21489-9902/kirova-taezhnaya";

import {bulkDistrictCellBounds} from "./district-bulk-expansion";

import {drawTaezhnayaRaduzhnaya,taezhnayaRaduzhnayaCellBounds} from "./15-21489-9902/taezhnaya-raduzhnaya";

import {drawRaduzhnayaNorthwest,raduzhnayaNorthwestCellBounds} from "./15-21489-9902/raduzhnaya-northwest";

import {drawPoputnayaLesnaya,poputnayaLesnayaCellBounds} from './15-21488-9901/poputnaya-lesnaya';

import {drawLesnayaNorthBlock,lesnayaNorthBlockCellBounds} from "./15-21488-9901/lesnaya-north-block";

import {drawLesnayaWestBlock,lesnayaWestBlockCellBounds} from "./15-21488-9901/lesnaya-west-block";

import {drawLesnayaSouthBlock,lesnayaSouthBlockCellBounds} from "./15-21488-9901/lesnaya-south-block";

import {drawNaberezhnayaEastBlock,naberezhnayaEastBlockCellBounds} from "./15-21491-9902/naberezhnaya-east-block";
import {drawNaberezhnayaWestLink,naberezhnayaWestLinkCellBounds} from "./15-21491-9902/naberezhnaya-west-link";
import {drawNorthNaberezhnaya,northNaberezhnayaCellBounds} from "./15-21491-9902/naberezhnaya-north";
import {drawNaberezhnaya,naberezhnayaCellBounds} from "./15-21491-9903/naberezhnaya";
import {drawCentralSlobodskaya,centralSlobodskayaCellBounds} from "./15-21491-9903/central-slobodskaya";

import {drawSlobodskayaSvetlaya,slobodskayaSvetlayaCellBounds} from "./15-21491-9903/slobodskaya-svetlaya";

import {drawSportivnayaNikolskaya,sportivnayaNikolskayaCellBounds} from "./15-21491-9903/sportivnaya-nikolskaya";

import {drawCentralPublicVerges,centralPublicVergeCellBounds} from "./15-21491-9903/central-public-verges";

import {drawLowerSlobodskayaStreet,lowerSlobodskayaStreetBounds} from "./15-21491-9903/slobodskaya-svetlaya/lower-street-context";

import {drawSlobodyNikolskayaPerimeter,slobodyNikolskayaPerimeterBounds} from "./15-21491-9903/sportivnaya-nikolskaya/slobody-corner-perimeters";

import {suvorovaFrontageCellBounds} from "./15-21491-9903/suvorova-frontage";
import {suvorovaFieldJunctionBounds} from "./15-21491-9903/suvorova-field-junction";
import {drawSuvorovaFrontagesWithCrossing} from "./15-21491-9903/suvorova-retail-crossing";
import {drawCentralTownhouseApproach,centralTownhouseApproachBounds} from "./15-21491-9903/central-townhouse-approach";
import {drawCentralGardenWalk,centralGardenWalkBounds} from "./15-21491-9903/central-garden-walk";

type Box=readonly [number,number,number,number];
const bounds:Record<string,Box>={...northeastExpansionCellBounds};
for(const [id,b] of [...Object.entries(secondDalnyayaCellBounds),...Object.entries(kirovaTaezhnayaCellBounds),...Object.entries(bulkDistrictCellBounds),...Object.entries(taezhnayaRaduzhnayaCellBounds),...Object.entries(raduzhnayaNorthwestCellBounds),...Object.entries(poputnayaLesnayaCellBounds),...Object.entries(lesnayaNorthBlockCellBounds),...Object.entries(lesnayaWestBlockCellBounds),...Object.entries(lesnayaSouthBlockCellBounds),...Object.entries(centralSlobodskayaCellBounds),...Object.entries(naberezhnayaCellBounds),...Object.entries(northNaberezhnayaCellBounds),...Object.entries(naberezhnayaWestLinkCellBounds),...Object.entries(naberezhnayaEastBlockCellBounds),...Object.entries(slobodskayaSvetlayaCellBounds),...Object.entries(sportivnayaNikolskayaCellBounds),...Object.entries(centralPublicVergeCellBounds),...Object.entries(lowerSlobodskayaStreetBounds),...Object.entries(slobodyNikolskayaPerimeterBounds),...Object.entries(suvorovaFrontageCellBounds),...Object.entries(suvorovaFieldJunctionBounds),...Object.entries(suvorovaFieldTailBounds),...Object.entries(suvorovaSouthSeamBounds),...Object.entries(suvorovaSouthAccessBounds),...Object.entries(suvorovaTransitBounds),...Object.entries(centralTownhouseApproachBounds),...Object.entries(centralGardenWalkBounds),...Object.entries(vodJunctionWalkCellBounds),...Object.entries(slobodskayaBrickRowBounds),...Object.entries(slobodskayaEastBounds)]){
 const [e0,n0,e1,n1]=b;
 if(e0===undefined||n0===undefined||e1===undefined||n1===undefined||b.length!==4||!b.every(Number.isFinite)||e0>e1||n0>n1)
  throw Error("Invalid district expansion cell bounds: "+id);
 const a=bounds[id];
 bounds[id]=a?[Math.min(a[0],e0),Math.min(a[1],n0),Math.max(a[2],e1),Math.max(a[3],n1)]:[e0,n0,e1,n1];
}
export const districtExpansionCellBounds:Readonly<Record<string,Box>>=Object.freeze(bounds);

/** One ENU frame and one owner per original group. Infrastructure stays
 * visible independently of the unreviewed archive-shell display flag. */
export function drawDistrictExpansion(s:Survey,id?:string,overview=false,showArchiveShells=true){
 drawCentralPublicVerges(s,id,overview);
 drawLowerSlobodskayaStreet(s,id,overview);
 drawSlobodyNikolskayaPerimeter(s,id,overview);
 drawSuvorovaFrontagesWithCrossing(s,id,overview);
 drawSuvorovaFieldTail(s,id,overview);
 // The new section keeps its full surveyed shape in streamed cells, not the global preview.
 if(!overview)drawSuvorovaSouthSeam(s,id);
 if(!overview)drawSuvorovaSouthAccess(s,id);
 if(!overview)drawSuvorovaTransitFront(s,id);
 if(!overview){drawSadovoeEastOuterMouth(s,id);drawSadovoeRetailApproach(s,id);drawSadovoeRetailForecourt(s,id);}
 drawCentralTownhouseApproach(s,id,overview);
 drawCentralGardenWalk(s,id,overview);
 drawVodJunctionWalk(s,id,overview);
 if(!overview)drawSlobodskayaBrickRow(s,id,false,true,showArchiveShells);
 if(!overview)drawSlobodskayaEastCottages(s,id,false,showArchiveShells);
 const naberezhnaya=drawNaberezhnaya(s,id,overview,!overview&&showArchiveShells);
 return (overview?0:drawNorthNaberezhnaya(s,id,false,showArchiveShells).groups+drawNaberezhnayaWestLink(s,id,false,showArchiveShells).groups+drawNaberezhnayaEastBlock(s,id,false,showArchiveShells).groups)+naberezhnaya.groups+drawNortheastExpansion(s,id,overview,showArchiveShells)+drawSecondDalnyayaWest(s,id,overview,showArchiveShells).groups+drawKirovaTaezhnaya(s,id,overview,showArchiveShells).groups+drawTaezhnayaRaduzhnaya(s,id,overview,showArchiveShells).groups+drawRaduzhnayaNorthwest(s,id,overview,showArchiveShells).groups+drawPoputnayaLesnaya(s,id,overview,showArchiveShells).groups+drawLesnayaNorthBlock(s,id,overview,showArchiveShells).groups+drawLesnayaWestBlock(s,id,overview,showArchiveShells).groups+drawLesnayaSouthBlock(s,id,overview,showArchiveShells).groups+drawCentralSlobodskaya(s,id,overview,showArchiveShells).groups+drawSlobodskayaSvetlaya(s,id,overview,showArchiveShells).groups+drawSportivnayaNikolskaya(s,id,overview,showArchiveShells).groups;
}
