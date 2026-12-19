import {drawKamskayaBlueFrontage,kamskayaBlueFrontageBounds} from "../kamskaya-blue-frontage";
import {drawKamskayaWestCourt,kamskayaWestCourtBounds} from "../kamskaya-2292009-west-approach";
import {drawKamskayaSouthCrossings,kamskayaSouthCrossingBounds} from "../kamskaya-south-crossings/index";
import {drawKamskayaSouthGap,kamskayaSouthGapBounds} from "../kamskaya-south-gap/index";
import {drawKamskayaKirova,kamskayaKirovaBounds} from "../kamskaya-kirova-mouth/index";
import {drawKamskayaSidewalk,kamskayaSidewalkBounds} from "../west-kamskaya-sidewalk/index";
import {drawKamskayaEasternPublicMouth,drawKamskayaEasternThrough,kamskayaEasternPublicMouthBounds} from "../west-kamskaya-eastern-public-mouth/index";
import {drawVetvistayaPublicLoop,vetvistayaPublicLoopBounds} from "../west-kamskaya-vetvistaya-loop/index";
import {drawWestKamskayaCrossings,westKamskayaCrossingBounds} from "../west-kamskaya-crossings/index";
import {drawWestKamskayaContinuation,drawWestKamskayaOverviewRoads,westKamskayaContinuationBounds} from "../west-kamskaya-continuation/index";
import {drawGarazhnayaKamskaya,garazhnayaKamskayaBounds} from "../garazhnaya-kamskaya-link/index";
import {drawNorthernVodoprovodnaya,northernVodoprovodnayaBounds} from "../vodoprovodnaya-north-continuation/index";
import {drawIzumrudnayaSourceLane,izumrudnayaSourceLaneBounds} from "../izumrudnaya-source-lane/index";
import {drawVesenniySourceLane,vesenniySourceLaneBounds} from "../vesenniy-source-lane/index";
import {drawZelyonayaSourceContinuation,zelyonayaSourceContinuationBounds} from "../zelyonaya-source-continuation/index";
import {drawZemlyanichnayaSourceLink,zemlyanichnayaSourceLinkBounds} from "../zemlyanichnaya-source-link/index";
import {drawSirenevayaNarodnayaLink,sirenevayaNarodnayaLinkBounds} from "../sirenevaya-narodnaya-link/index";
import {drawVodoprovodnayaSouthwestLoop,vodoprovodnayaSouthwestLoopBounds} from "../vodoprovodnaya-southwest-loop/index";
import {drawVodoprovodnayaSouthBranch,vodoprovodnayaSouthBranchBounds} from "../vodoprovodnaya-south-branch/index";
import {drawPolevayaSouthwestLoop,polevayaSouthwestLoopBounds} from "../polevaya-southwest-loop/index";
import {drawPolevayaLowerWestLoop,polevayaLowerWestLoopBounds} from "../polevaya-lower-west-loop/index";
import {drawPolevayaWestLoop,polevayaWestLoopBounds} from "../polevaya-west-survey-loop/index";
import {drawPolevayaEastLink,polevayaEastLinkBounds} from "../polevaya-detstva-vodoprovodnaya/index";
import {drawDetstvaBerezLink,detstvaBerezLinkBounds} from "../detstva-berezovaya-link/index";
import {drawWestDetstvaLoop,westDetstvaLoopBounds} from "../west-detstva-loop/index";
import {drawStroiteleySharedCourt,stroiteleySharedCourtBounds} from "../stroiteley-shared-court/index";
import {drawOuterStroiteleyGround,outerStroiteleyGroundBounds} from "../stroiteley-outer-frontage/ground";
import {drawStroiteleyBranchWalk,stroiteleyBranchWalkBounds} from "../stroiteley-branch-facades/walk";
import {archivedStroiteleyParkWalkBounds,drawArchivedStroiteleyParkWalk} from "../stroiteley-archived-park-walk/index";
import type {Survey} from "../../../../../construction/observed-model";
import generated from "./network.generated.json";

type Box=readonly [number,number,number,number];
type Triangle=[number[],number[],number[]];
const tiles=generated.cells as unknown as Readonly<Record<string,Partial<Record<"road"|"walk",Triangle[]>>>>;
/** Original centerlines, explicit measured source contacts, and clipped provenance. */
export const northwestPublicBranchesEvidence=generated;
/** Bounds for each exactly-once gameplay owner. Dimensions are east/north metres. */
const bounds:Record<string,Box>={...generated.bounds as unknown as Record<string,Box>};
for(const [id,b] of [...Object.entries(archivedStroiteleyParkWalkBounds),...Object.entries(stroiteleyBranchWalkBounds),...Object.entries(outerStroiteleyGroundBounds),...Object.entries(stroiteleySharedCourtBounds),...Object.entries(westDetstvaLoopBounds),...Object.entries(detstvaBerezLinkBounds),...Object.entries(polevayaEastLinkBounds),...Object.entries(polevayaWestLoopBounds),...Object.entries(polevayaLowerWestLoopBounds),...Object.entries(polevayaSouthwestLoopBounds),...Object.entries(vodoprovodnayaSouthBranchBounds),...Object.entries(vodoprovodnayaSouthwestLoopBounds),...Object.entries(sirenevayaNarodnayaLinkBounds),...Object.entries(zemlyanichnayaSourceLinkBounds),...Object.entries(zelyonayaSourceContinuationBounds),...Object.entries(vesenniySourceLaneBounds),...Object.entries(izumrudnayaSourceLaneBounds),...Object.entries(northernVodoprovodnayaBounds),...Object.entries(garazhnayaKamskayaBounds),...Object.entries(westKamskayaContinuationBounds),...Object.entries(westKamskayaCrossingBounds),...Object.entries(vetvistayaPublicLoopBounds),...Object.entries(kamskayaEasternPublicMouthBounds),...Object.entries(kamskayaSidewalkBounds),...Object.entries(kamskayaKirovaBounds),...Object.entries(kamskayaSouthGapBounds),...Object.entries(kamskayaSouthCrossingBounds),...Object.entries(kamskayaWestCourtBounds),...Object.entries(kamskayaBlueFrontageBounds)]){
 const a=bounds[id];
 bounds[id]=a?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:b;
}
export const northwestPublicBranchesBounds:Readonly<Record<string,Box>>=Object.freeze(bounds);
/** Draw the union of validated public ribbons, or one independently streamed cell.
 * @param d destination metric Survey. @param cell omitted for the complete network.
 * @returns Number of modeled pavement triangles. */
export function drawNorthwestPublicBase(d:Survey,cell?:string):number{
 let n=0;
 for(const [id,t] of Object.entries(tiles)){
  if(cell!==undefined&&cell!==id)continue;
  const key="kondratovo.northwest.public-branches."+id;
  for(const kind of ["road","walk"] as const){
   const walk=kind==="walk",ink=walk?"footwayLinkPaving":"roadWingTarmac",y=walk?.029:.027;
   for(const [a,b,c] of t[kind]??[]){
    d.tri(key+"."+kind,walk?"archivedPedestrianLink":"archivedCarriageway",ink,[a[0]!,y,a[1]!],[b[0]!,y,b[1]!],[c[0]!,y,c[1]!],[0,1,0]);
    n++;
   }
  }
 }return n;
}
export function drawNorthwestPublicBranches(d:Survey,cell?:string,overview=false):number{
 if(!overview)drawKamskayaBlueFrontage(d,cell);
 return drawKamskayaWestCourt(d,cell,overview)+drawKamskayaSouthCrossings(d,cell,overview)+drawNorthwestPublicBase(d,cell)+drawArchivedStroiteleyParkWalk(d,cell)+drawStroiteleyBranchWalk(d,cell)+drawOuterStroiteleyGround(d,cell)+ (overview?drawWestKamskayaOverviewRoads(d,cell)+drawGarazhnayaKamskaya(d,cell)+drawKamskayaEasternPublicMouth(d,cell)+drawKamskayaEasternThrough(d,cell):drawStroiteleySharedCourt(d,cell)+drawWestDetstvaLoop(d,cell)+drawDetstvaBerezLink(d,cell)+drawPolevayaEastLink(d,cell)+drawPolevayaWestLoop(d,cell)+drawPolevayaLowerWestLoop(d,cell)+drawPolevayaSouthwestLoop(d,cell)+drawVodoprovodnayaSouthBranch(d,cell)+drawVodoprovodnayaSouthwestLoop(d,cell)+drawSirenevayaNarodnayaLink(d,cell)+drawZemlyanichnayaSourceLink(d,cell)+drawZelyonayaSourceContinuation(d,cell)+drawVesenniySourceLane(d,cell)+drawIzumrudnayaSourceLane(d,cell)+drawNorthernVodoprovodnaya(d,cell)+drawGarazhnayaKamskaya(d,cell)+drawWestKamskayaContinuation(d,cell)+drawWestKamskayaCrossings(d,cell)+drawVetvistayaPublicLoop(d,cell)+drawKamskayaEasternPublicMouth(d,cell)+drawKamskayaEasternThrough(d,cell)+drawKamskayaSidewalk(d,cell)+drawKamskayaKirova(d,cell)+drawKamskayaSouthGap(d,cell));
}
