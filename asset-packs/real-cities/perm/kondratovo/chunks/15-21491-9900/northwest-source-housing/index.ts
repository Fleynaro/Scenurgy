import {raduzhnayaJunctionEvidence} from "../west-kamskaya-continuation/raduzhnaya-junction";
import {drawVerifiedGarageWall,drawVerifiedGarageCap} from "../west-kamskaya-observed-frontages/verified-drive-garage-1580119664";
import {drawKamskayaBlueTimber,kamskayaBlueTimberEvidence} from "../kamskaya-blue-timber";
import {drawKamskayaHouse23,kamskayaHouse23Evidence} from "../kamskaya-house-23";
import {drawKamskayaWestRow,kamskayaWestRowEvidence} from "../kamskaya-west-row";
import {drawKamskayaNorthPair,kamskayaNorthPairEvidence} from "../kamskaya-north-pair";
import {kamskayaWestCourtEvidence} from "../kamskaya-2292009-west-approach";
import {drawKamskayaBrickWalkUp} from "../kamskaya-2292009-west-approach/housing-105866823";
import {drawKamskayaSouthFrontage} from "../kamskaya-south-frontages/index";
import {kamskayaSouthGapEvidence} from "../kamskaya-south-gap/index";
import {drawKirovaGrayCorner} from "../kirova-gray-corner";
import {drawKirovaOrangeCorner} from "../kirova-orange-corner/index";
import {kamskayaKirovaEvidence} from "../kamskaya-kirova-mouth/index";
import {drawSouthKamskayaMarket} from "../south-kamskaya-market/index";
import {kamskayaEasternPublicMouthEvidence,kamskayaEasternThroughEvidence} from "../west-kamskaya-eastern-public-mouth/index";
import {vetvistayaPublicLoopEvidence} from "../west-kamskaya-vetvistaya-loop/index";
import {drawWestKamskayaObservedFrontage} from "../west-kamskaya-observed-frontages/index";
import {westKamskayaContinuationEvidence} from "../west-kamskaya-continuation/index";
import {garazhnayaKamskayaEvidence} from "../garazhnaya-kamskaya-link/index";
import {drawWestDetstvaTimberFront} from "../detstva-west-timber-front/index";
import {izumrudnayaSourceLaneEvidence} from "../izumrudnaya-source-lane/index";
import {vesenniySourceLaneEvidence} from "../vesenniy-source-lane/index";
import {zelyonayaSourceContinuationEvidence} from "../zelyonaya-source-continuation/index";
import {zemlyanichnayaSourceLinkEvidence} from "../zemlyanichnaya-source-link/index";
import {sirenevayaNarodnayaLinkEvidence} from "../sirenevaya-narodnaya-link/index";
import {vodoprovodnayaSouthwestLoopEvidence} from "../vodoprovodnaya-southwest-loop/index";
import {vodoprovodnayaSouthBranchEvidence} from "../vodoprovodnaya-south-branch/index";
import {polevayaSouthwestLoopEvidence} from "../polevaya-southwest-loop/index";
import {polevayaLowerWestLoopEvidence} from "../polevaya-lower-west-loop/index";
import {polevayaWestLoopEvidence} from "../polevaya-west-survey-loop/index";
import {polevayaEastLinkEvidence} from "../polevaya-detstva-vodoprovodnaya/index";
import {detstvaBerezLinkEvidence} from "../detstva-berezovaya-link/index";
import {westDetstvaLoopEvidence} from "../west-detstva-loop/index";
import {drawWestShosseynayaTwoRoofPlans} from "../shosseynaya-roof-pair/index";
import {paintOuterStroiteleyMosaic} from "../stroiteley-outer-frontage/index";
import {paintUpperStroiteleyFrontage} from "../stroiteley-upper-frontages/index";
import {paintStroiteleyBranchFace} from "../stroiteley-branch-facades/index";
import {drawUpperVodoprovodnayaCottage} from "../vodoprovodnaya-upper-cottages/index";
import {drawBlueShosseynayaPlan,drawTealShosseynayaMainRoof,paintTealObservedMainWall} from "../shosseynaya-blue-and-teal/index";
import {drawWestTimberRoofs,drawWestTimberPlanOwners,paintWestTimberMeasured} from "../shosseynaya-west-timber-lane/index";
import {drawEastStoreWall} from "../stroiteley-observed-storefronts/east-1662998421";
import {drawWestStoreRoof,drawWestStoreWall} from "../stroiteley-observed-storefronts/west-3908399380";
import {drawShosseynayaSpruce,drawShosseynayaGambrel,paintShosseynayaCreamGable,paintShosseynayaFoldedFace} from "../shosseynaya-folded-roofs/index";
import {drawShosseynayaObservedGable,paintShosseynayaCladHip,paintShosseynayaCottageFace} from "../shosseynaya-cottage-frontages/index";
import {paintNorthStroiteleyFace} from "../../15-21492-9900/north-stroiteley-streetfront/facades";
import {baseFacadeStyle,paintBaseFacade} from "../../../construction/base-facade";
import {Survey,observedCard,type XZ} from "../../../../../construction/observed-model";
import {krasavinskayaNorthParcelGroups} from "../../15-21492-9900/observed-krasavinskaya-north-parcels";
import generated from "./housing.generated.json";
import {paintShkolnayaCorner} from "./shkolnaya-corner-frontages";
import {paintKrasavinskayaCourtFace} from "./krasavinskaya-court-facades";
import {paintKrasavinskayaMintFront} from "./krasavinskaya-mint-front";
import {drawKrasavinskayaTurquoiseRoof,paintKrasavinskayaTurquoiseWall} from "../../15-21492-9900/observed-krasavinskaya-turquoise-houses/index";
import {paintKrasavinskayaCourtReturn} from "../../15-21492-9900/observed-krasavinskaya-court-returns/index";
import {drawKrasavinskayaWhitePavilion,paintKrasavinskayaWestPavilionFace} from "../../15-21492-9900/observed-krasavinskaya-west-pavilion-front/index";
import {paintKrasavinskayaConstructionFront} from "../../15-21492-9900/observed-krasavinskaya-construction-front/facades";

type Box=readonly [number,number,number,number];
interface Envelope {
 bounds:Box;owner:string;walls:number[][];tops:number[][];plans:number[][];
 source:readonly (readonly [string,number,string,number])[];
}
/** One immutable descriptor per source building. Existing detailed buildings are excluded. */
export const northwestHousing=({...kamskayaEasternThroughEvidence.groups,...raduzhnayaJunctionEvidence.groups,...generated.groups,...krasavinskayaNorthParcelGroups,...westDetstvaLoopEvidence.groups,...detstvaBerezLinkEvidence.groups,...polevayaEastLinkEvidence.groups,...polevayaWestLoopEvidence.groups,...polevayaLowerWestLoopEvidence.groups,...polevayaSouthwestLoopEvidence.groups,...vodoprovodnayaSouthBranchEvidence.groups,...vodoprovodnayaSouthwestLoopEvidence.groups,...sirenevayaNarodnayaLinkEvidence.groups,...zemlyanichnayaSourceLinkEvidence.groups,...zelyonayaSourceContinuationEvidence.groups,...vesenniySourceLaneEvidence.groups,...izumrudnayaSourceLaneEvidence.groups,...garazhnayaKamskayaEvidence.groups,...westKamskayaContinuationEvidence.groups,...vetvistayaPublicLoopEvidence.groups,...kamskayaEasternPublicMouthEvidence.groups,...kamskayaKirovaEvidence.groups,...kamskayaSouthGapEvidence.groups,...kamskayaWestCourtEvidence.groups,...kamskayaNorthPairEvidence.groups,...kamskayaWestRowEvidence.groups,...kamskayaHouse23Evidence.groups,...kamskayaBlueTimberEvidence.groups}) as unknown as Readonly<Record<string,Envelope>>;
export const northwestHousingStitches=generated.stitchM2;
const houses=Object.entries(northwestHousing);
const archiveOnlyExpansion=new Set([...Object.keys(kamskayaEasternThroughEvidence.groups),...Object.keys(raduzhnayaJunctionEvidence.groups),...Object.keys(krasavinskayaNorthParcelGroups),...Object.keys(westDetstvaLoopEvidence.groups),...Object.keys(detstvaBerezLinkEvidence.groups),...Object.keys(polevayaEastLinkEvidence.groups),...Object.keys(polevayaWestLoopEvidence.groups),...Object.keys(polevayaLowerWestLoopEvidence.groups),...Object.keys(polevayaSouthwestLoopEvidence.groups),...Object.keys(vodoprovodnayaSouthBranchEvidence.groups),...Object.keys(vodoprovodnayaSouthwestLoopEvidence.groups),...Object.keys(sirenevayaNarodnayaLinkEvidence.groups),...Object.keys(zemlyanichnayaSourceLinkEvidence.groups),...Object.keys(zelyonayaSourceContinuationEvidence.groups),...Object.keys(vesenniySourceLaneEvidence.groups),...Object.keys(izumrudnayaSourceLaneEvidence.groups),...Object.keys(garazhnayaKamskayaEvidence.groups),...Object.keys(westKamskayaContinuationEvidence.groups),...Object.keys(vetvistayaPublicLoopEvidence.groups),...Object.keys(kamskayaEasternPublicMouthEvidence.groups),...Object.keys(kamskayaKirovaEvidence.groups),...Object.keys(kamskayaSouthGapEvidence.groups),...Object.keys(kamskayaWestCourtEvidence.groups),...Object.keys(kamskayaNorthPairEvidence.groups),...Object.keys(kamskayaWestRowEvidence.groups),...Object.keys(kamskayaHouse23Evidence.groups),...Object.keys(kamskayaBlueTimberEvidence.groups)]);
const byCell=new Map<string,(typeof houses)[number][]>();
const boxes:Record<string,Box>={};
for(const entry of houses){
 const owner=entry[1].owner,[x,z,X,Z]=entry[1].bounds,b=boxes[owner];
 boxes[owner]=b?[Math.min(b[0],x),Math.min(b[1],z),Math.max(b[2],X),Math.max(b[3],Z)]:[x,z,X,Z];
 const batch=byCell.get(owner);if(batch)batch.push(entry);else byCell.set(owner,[entry]);
}
/** Game-cell index holds complete united shell bounds for culling, even when crossing a grid edge. */
export const northwestHousingBounds:Readonly<Record<string,Box>>=Object.freeze(boxes);
/** Draw one immutable original owner. Unknown height is a ground-plan marker without vertical faces.
 * @param d destination Survey. @param id stable source group. @param envelope signed shell.
 * @param origin optional local origin for a standalone catalog builder.
 * @param planOnly show top projection on the overview plane rather than full extents. */
function draw(d:Survey,id:string,envelope:Envelope,origin:XZ,planOnly:boolean){
 const [ox,oz]=origin,k="kondratovo.archive.northwest.b"+id;
 if(!planOnly&&drawKrasavinskayaWhitePavilion(d,id,envelope.walls as [number,number,number,number,number,number][],origin))return;
 if(!planOnly&&drawKamskayaBlueTimber(d,id,envelope,origin))return;
 if(!planOnly&&drawKamskayaHouse23(d,id,envelope,origin))return;
 if(!planOnly&&drawKamskayaWestRow(d,id,envelope,origin))return;
 if(!planOnly&&drawKamskayaNorthPair(d,id,envelope,origin))return;
 if(!planOnly&&drawKamskayaBrickWalkUp(d,id,envelope,origin))return;
 if(!planOnly&&drawKamskayaSouthFrontage(d,id,envelope,origin))return;
 if(!planOnly&&drawKirovaGrayCorner(d,id,envelope,origin))return;
 if(!planOnly&&drawKirovaOrangeCorner(d,id,envelope,origin))return;
 if(!planOnly&&drawSouthKamskayaMarket(d,id,envelope,origin))return;
 if(!planOnly&&drawWestKamskayaObservedFrontage(d,id,envelope,origin))return;
 if(!planOnly&&drawWestDetstvaTimberFront(d,id,envelope,origin))return;
 if(!planOnly&&drawUpperVodoprovodnayaCottage(d,id,envelope,origin))return;
 if(!planOnly&&drawShosseynayaObservedGable(d,id,origin))return;
 if(!planOnly&&drawShosseynayaGambrel(d,id,origin))return;
 const style=baseFacadeStyle(id,Math.max(3,...envelope.tops.map(t=>t[0]!)),Math.max(envelope.bounds[2]-envelope.bounds[0],envelope.bounds[3]-envelope.bounds[1]));
 if(!planOnly)for(const [i,[lo,hi,x,z,X,Z]] of (envelope.walls as [number,number,number,number,number,number][]).entries()){
  if(drawVerifiedGarageWall(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintTealObservedMainWall(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintWestTimberMeasured(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(drawWestStoreWall(d,id,i,[lo,hi,x,z,X,Z],origin)||drawEastStoreWall(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintShosseynayaFoldedFace(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintShosseynayaCottageFace(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintOuterStroiteleyMosaic(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintUpperStroiteleyFrontage(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintStroiteleyBranchFace(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintNorthStroiteleyFace(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintKrasavinskayaTurquoiseWall(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintKrasavinskayaCourtReturn(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintKrasavinskayaWestPavilionFace(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintKrasavinskayaConstructionFront(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintKrasavinskayaMintFront(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintKrasavinskayaCourtFace(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  if(paintShkolnayaCorner(d,id,i,[lo,hi,x,z,X,Z],origin))continue;
  paintBaseFacade(d,{id:k+".wall."+i,a:[x-ox,z-oz],b:[X-ox,Z-oz],outward:[Z-z,x-X],bottom:lo,top:hi,blank:hi-lo<3||archiveOnlyExpansion.has(id)},style);
 }
 const observedTurquoise=!planOnly&&drawKrasavinskayaTurquoiseRoof(d,id,envelope.walls as [number,number,number,number,number,number][],origin);
 const observedCream=!planOnly&&paintShosseynayaCreamGable(d,id,origin);
 const observedWestStore=!planOnly&&drawWestStoreRoof(d,id,origin);
 const observedTeal=!planOnly&&drawTealShosseynayaMainRoof(d,id,origin);
 const observedWestTimber=!planOnly&&drawWestTimberRoofs(d,id,envelope.tops,origin);
 const observedHip=!planOnly&&paintShosseynayaCladHip(d,id,origin);
 for(const [i,[h,x,z,X,Z,u,v]] of (envelope.tops as [number,number,number,number,number,number,number][]).entries()){
  if(!planOnly&&drawVerifiedGarageCap(d,id,i,[h,x,z,X,Z,u,v],origin))continue;
  if((observedTurquoise&&h===3)||(observedHip&&h===6)||(observedCream&&h===3)||(observedWestStore&&h===5)||(observedWestTimber&&h===6)||(observedTeal&&h===3))continue;
  const y=planOnly?.034:h;
  d.tri(k+".roof","archivedBuildingCap",planOnly?"roof":style.roof,[x-ox,y,z-oz],[X-ox,y,Z-oz],[u-ox,y,v-oz],[0,1,0]);
 }
 if(!planOnly&&drawWestShosseynayaTwoRoofPlans(d,id,envelope.plans,origin))return;
 if(!planOnly&&drawBlueShosseynayaPlan(d,id,envelope.plans,origin))return;
 if(!planOnly&&drawWestTimberPlanOwners(d,id,envelope.plans,origin))return;
 for(const [x,z,X,Z,u,v] of envelope.plans as [number,number,number,number,number,number][]){
  d.tri(k+".plan","archivedUnknownHeightFootprint","seamConcrete",[x-ox,.017,z-oz],[X-ox,.017,Z-oz],[u-ox,.017,v-oz],[0,1,0]);
 }
}
/** Factory is fixed to each archive ID's data; it is not a selectable shape preset. */
export const northwestHousingCards=houses.map(([id,g])=>{
 const [x,z,X,Z]=g.bounds;
 const known=({...kamskayaNorthPairEvidence.groups,...kamskayaWestRowEvidence.groups,...kamskayaHouse23Evidence.groups} as Readonly<Partial<Record<string,{address:string}>>>)[id];
 return observedCard("perm-kondratovo-archive-"+id,known?"Камская, "+known.address:"���������� � "+id,"����� / ���������� / �������� ���������","��������� �������� ��������� ��� ��������� ������",lod=>{
  const d=new Survey(lod);draw(d,id,g,[(x+X)/2,(z+Z)/2],false);return d.model();
 });
});
/** Draw the complete shell inventory or an individual streamed owner. All LODs preserve exact volumes.
 * @param d destination Survey. @param cell omitted for all owners. @returns Number of groups drawn. */
export function drawNorthwestHousing(d:Survey,cell?:string):number{
 const entries=cell===undefined?houses:byCell.get(cell)??[];
 for(const [id,g] of entries)draw(d,id,g,[0,0],false);
 drawShosseynayaSpruce(d,cell);
 return entries.length;
}
/** Draw only surfaces already present in the archive, projected onto one overview plane.
 * No walls or 3D details are uploaded.
 * @param d destination Survey. @returns Number of plan-only groups. */
export function drawNorthwestHousingOverview(d:Survey,includeStreamedAdditions=true):number{
 for(const [id,g] of houses)if(includeStreamedAdditions||!archiveOnlyExpansion.has(id))draw(d,id,g,[0,0],true);
 return houses.length-(includeStreamedAdditions?0:archiveOnlyExpansion.size);
}
