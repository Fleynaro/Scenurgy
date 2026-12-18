import {withoutKamskayaSouthDetailAxis} from "../chunks/15-21491-9900/kamskaya-south-crossings/archive-axes";
import type {GallerySpatialProvider,GallerySpatialPlan,GalleryMesh,GalleryModel} from "@scenurgy/asset-sdk";
import {drawBulkDistrictOwners,drawBulkDistrictOverview} from "../chunks/district-bulk-expansion";
import {drawDistrictExpansion,districtExpansionCellBounds} from "../chunks/district-expansion";
import {draftOwners} from "../area/draft-owners";
import {draftJobs,drawDraftJobs} from "../area/draft-jobs";
import {exteriorCoverage} from "./exterior-coverage";
import {Survey} from "../../../construction/observed-model";
import {detailedCrossingAxes,southCrossingCells,kamskayaApproachCells,southRoadsideCells,marketCrossingCell} from "../chunks/reviewed-crossing-owners";
import {reviewedRingSeam,reviewedRingSeamCell} from "../chunks/reviewed-source-seams";
import {archiveDistrict} from "../area/draw";import type {AreaTile} from "../area/types";
import {districtFramingBoard,districtFramingCamera,unionDistrictBounds} from "../area/district-frame";
import {nativeModel} from "../native-frame";
import {fixedStreetCamera} from "../camera-catalog";
import area from "../area/manifest.json";import {addressLoads} from "./owners.generated";
interface Row {id:string;box:readonly[number,number,number,number];owners?:readonly string[]}
interface Data {tiles:AreaTile[];homes:string[]}
const indexes=import.meta.glob<{default:Row[]}>("../stream-data/manifest.json");
// Import only a tiny asset URL. Fetch and parse requested payloads, not JSON modules whose objects cannot be evicted from the JS module registry.
const pieces=import.meta.glob<string>("../stream-data/cells/*.json",{query:"?url&no-inline",import:"default"});
const distant=import.meta.glob<{default:AreaTile[]}>("../stream-data/overview.json");
const getIndex=async()=>{const f=Object.values(indexes)[0];if(!f)throw Error("Game-cell manifest is not installed.");return (await f()).default;};
const archiveOnly=new Set(Object.keys(addressLoads)),none=new Set<string>(),coverage=exteriorCoverage(archiveOnly);

const southSlot="x0-z-2",northSlot="x0-z-1";



export const open:GallerySpatialProvider["open"]=async (v)=>{
 const expand=v.heightMode!=="archive",legacy=await getIndex(),legacyIds=new Set(legacy.map(r=>r.id));
 const rows=expand?[...legacy,...Object.entries(districtExpansionCellBounds).filter(([id])=>!legacyIds.has(id)).map(([id,box])=>({id,box}))]:legacy,checked=new Set<string>();const cells=rows.map(({id,box})=>{
  if(checked.has(id)||!/^x-?\d+-z-?\d+$/u.test(id)||box.length!==4||!box.every(Number.isFinite))throw Error("Invalid cell ownership");checked.add(id);
  const b=id===northSlot?unionDistrictBounds(box,[-32,-62,32,12]):id===southSlot?unionDistrictBounds(box,[-42,-178,70,-61]):box;
  const extra=expand?districtExpansionCellBounds[id]:undefined,world=extra?unionDistrictBounds(b,extra):b;
  return {id,box:[world[0],-world[3],world[2],-world[1]] as const};
 });
 const plan:GallerySpatialPlan={cells,gridMetres:96,near:66,mid:144,far:236,hysteresis:10,overviewHeight:280},support=districtFramingBoard(expand);
 const camera=fixedStreetCamera(v.view)??districtFramingCamera(v);
 return {plan,model:{...nativeModel({meshes:[support]}),facts:{"Игровые ячейки":cells.length,"Размер ячейки, м":plan.gridMetres,"Исходных чанков":area.tiles.length,
 "Зданий / групп по карте":area.tiles.reduce((n,t)=>n+t.groups,0),"Отдельные фасады (исходный набор)":coverage.reviewed,"Частично сверено (исходный набор)":coverage.partiallyReviewed,"Учтено в площади":"В пределах первого согласованного участка. Обзор — облегчённая схема; рядом с камерой настоящая сборка."},
 stage:{profile:"landscape",floor:"none",sky:"day",intensity:.95,cameraNear:(v.view==="overview"||v.view==="expandedOverview")||v.view==="frontages"?2:.55,
 atmosphere:{phase:.03,visibility:(v.view==="overview"||v.view==="expandedOverview")?13000:3200,cloudCover:(v.view==="overview"||v.view==="expandedOverview")?.28:.97},camera}}};
};
export const cell:GallerySpatialProvider["cell"]=async(v,id,lod)=>{
 const expand=v.heightMode!=="archive";
 if(id==="overview"){
  const f=Object.values(distant)[0];if(!f)throw Error("Overview not installed.");const o=(await f()).default;
  const draftsOn=v.heightMode!=="archive"&&v.archiveBuildings!=="off";
  const draftIds=draftsOn?new Set([...draftOwners.keys()].filter(id=>!archiveOnly.has(id))):none;
  // The expanded bird's-eye map preserves footprint geometry and road topology.
  // Walls remain fully generated in normal game cells (including their Far LOD).
  const plain=archiveDistrict(o,new Set([...archiveOnly,...draftIds]),false,undefined,v.archiveBuildings!=="off",false,undefined,undefined,expand);
  const draftOutline=archiveDistrict(o.map(t=>({...t,streets:[],buildings:t.buildings.filter(b=>draftIds.has(b.id))})),none,false,undefined,true,false,undefined,undefined,expand);
  const selected=o.map(t=>({...t,streets:[],buildings:t.buildings.filter(b=>archiveOnly.has(b.id))})),hi=archiveDistrict(selected,none,false,undefined,true,false,undefined,undefined,expand);
  const inks=hi.meshes.map(m=>({...m,part:"overview-reviewed/"+m.part,material:m.material+"/reviewed",color:(m.part.endsWith("/roofs")?[.54,.43,.36]:[.73,.63,.49]) as readonly[number,number,number]}));
  const draftInks=draftOutline.meshes.map(m=>({...m,part:"overview-draft/"+m.part,material:m.material+"/draft",color:(m.part.endsWith("/roofs")?[.43,.46,.47]:[.63,.65,.59]) as readonly[number,number,number]}));
  const extension=new Survey("far");if(expand){drawDistrictExpansion(extension,undefined,true,v.archiveBuildings!=="off");if(v.archiveBuildings!=="off")drawBulkDistrictOverview(extension);}
  return nativeModel({meshes:[...plain.meshes,...inks,...draftInks,...extension.model().meshes],facts:{overview:"Lightweight Far diagram; no detailed address models or real game cells loaded"}});
 }
 const extension=expand&&Object.hasOwn(districtExpansionCellBounds,id);
 const load=pieces["../stream-data/cells/"+id+".json"];if(!load){
  if(!extension)throw Error("Unknown game cell.");
    const s=new Survey(lod),nativeOwnerDraws=drawDistrictExpansion(s,id,false,v.archiveBuildings!=="off")
   +(v.archiveBuildings!=="off"?await drawBulkDistrictOwners(s,id):0);
  return nativeModel({meshes:s.model().meshes,facts:{gameCell:id,nativeOwnerDraws,draftOwnerDraws:0,lod}});
 }
 const url=await load(),response=await fetch(url,{headers:{Accept:"application/json"}});if(!response.ok)throw Error("Game cell data not available.");
 // Suppress clipped source-axis fragments also in adjacent game cells, but import the detailed feature once per owner.
 const crossings=(southCrossingCells.has(id)||kamskayaApproachCells.has(id)||southRoadsideCells.has(id))?await import("../chunks/south-pedestrian-crossings"):undefined;
 const src:Data=await response.json(), north=v.northContext==="on";
 const jobs=v.heightMode!=="archive"&&v.archiveBuildings!=="off"?draftJobs(src.tiles,draftOwners,archiveOnly):[];
 const excluded=new Set([...archiveOnly,...jobs.map(job=>job.source.id)]);
 const newCrossings=v.heightMode!=="archive"&&(id==="x2-z1"||id==="x2-z2")?await import("../chunks/northeast-kamskaya-crossings"):undefined;
 const kamaWest=v.heightMode!=="archive"&&id==="x3-z-2"?await import("../chunks/15-21491-9903/kama-west-walk-edge"):undefined;
 const eastRing=v.heightMode!=="archive"&&(id==="x4-z-4"||id==="x4-z-5")?await import("../chunks/15-21491-9903/east-ring-crossing"):undefined;
 const neEdges=v.heightMode!=="archive"&&["x2-z1","x2-z2","x3-z-1","x3-z0"].includes(id)?await import("../chunks/northeast-public-edges"):undefined;
 const eightWest=v.heightMode!=="archive"&&(id==="x0-z1"||id==="x0-z2")?await import("../chunks/15-21490-9902/north-central-draft/eight-west-crossings"):undefined;
 const krasavinsky=v.heightMode!=="archive"&&(id==="x0-z-2"||id==="x1-z-2")?await import("../chunks/15-21490-9903/drafts-south-central/streets/krasavinsky-approach"):undefined;
 const nativeCrossingAxes=newCrossings||kamaWest||eastRing||neEdges||eightWest||krasavinsky?new Set([...detailedCrossingAxes,...(newCrossings?.northeastCrossingAxisIds??[]),...(kamaWest?[kamaWest.kamaWestWalkEvidence.axis]:[]),...(eastRing?[eastRing.eastRingCrossingId]:[]),...(neEdges?.northeastUnpaintedReviewedAxes??[]),...(eightWest?.eightWestCrossingIds??[]),...(krasavinsky?[krasavinsky.krasavinskyCrossingAxis]:[])]):detailedCrossingAxes;
 const westMouth=v.heightMode!=="archive"&&id==="x2-z2"?await import("../chunks/15-21490-9902/northeast-kamskaya-west-mouth"):undefined;
 const courtSix=v.heightMode!=="archive"&&(id==="x2-z-4"||id==="x3-z-4")?await import("../chunks/15-21491-9903/sadovoe-no-six-court-walk"):undefined;
 const civic=v.heightMode!=="archive"&&["x2-z1","x2-z2","x3-z1","x3-z2"].includes(id)?await import("../chunks/15-21491-9902/kamskaya-vodoprovodnaya-civic-stairs"):undefined;
 const tiles=westMouth?westMouth.westMouthDetailTiles(src.tiles):src.tiles;
 const courtFour=v.heightMode!=="archive"&&(id==="x3-z-3"||id==="x3-z-4")?await import("../chunks/15-21491-9903/sadovoe-four-west-side"):undefined;
 const sixTiles=courtSix?courtSix.sadovoeSixCourtWalkTiles(tiles):tiles;
 const gravel=v.heightMode!=="archive"&&["x2-z-4","x3-z-3","x3-z-4"].includes(id)?await import("../chunks/15-21491-9903/sadovoe-inner-gravel-court"):undefined;
 const fourTiles=courtFour?courtFour.sadovoeFourWestSideTiles(sixTiles):sixTiles;
 const gardenOne=v.heightMode!=="archive"&&(id==="x3-z-5"||id==="x4-z-5")?await import("../chunks/15-21491-9903/sadovoe-one-north-garden"):undefined;
 const gravelTiles=gravel?gravel.sadovoeInnerGravelCourtTiles(fourTiles):fourTiles;
 const courtThree=v.heightMode!=="archive"&&id==="x4-z-5"?await import("../chunks/15-21491-9903/sadovoe-three-east-court"):undefined;
 const gardenTiles=gardenOne?gardenOne.sadovoeOneNorthGardenTiles(gravelTiles):gravelTiles;
 const courtTiles=courtThree?courtThree.sadovoeThreeEastCourtTiles(gardenTiles):gardenTiles;
 const arc=archiveDistrict(v.heightMode!=="archive"&&id==="x2-z2"?withoutKamskayaSouthDetailAxis(civic?civic.withoutVodCivicFlatFootway(courtTiles,id):courtTiles):(civic?civic.withoutVodCivicFlatFootway(courtTiles,id):courtTiles),excluded,north,undefined,v.archiveBuildings!=="off",true,nativeCrossingAxes,id===reviewedRingSeamCell?reviewedRingSeam:undefined),s=new Survey(lod),drafts=new Survey(lod);
 const expansionOwnerDraws=extension?drawDistrictExpansion(s,id,false,v.archiveBuildings!=="off")
  +(v.archiveBuildings!=="off"?await drawBulkDistrictOwners(s,id):0):0;
 await drawDraftJobs(jobs,drafts,"panorama");
 if(krasavinsky)krasavinsky.drawKrasavinskyApproach(s,src.tiles,id);
 if(v.heightMode!=="archive"&&id==="x-3-z-1"){
  const {drawWesternDivider}=await import("../chunks/15-21490-9902/northwest-western-divider");
  drawWesternDivider(s,src.tiles,id);
 }
 if(v.heightMode!=="archive"&&(id==="x1-z-4"||id==="x2-z-4")){
  const {drawSadovoeWestPublicLink}=await import("../chunks/15-21490-9903/drafts-south-central/streets/sadovoe-west-public-link");
  drawSadovoeWestPublicLink(s,src.tiles,id);
 }
 if(v.heightMode!=="archive"&&id==="x3-z2"){
  const {drawNortheastKamskayaEarthEdge}=await import("../chunks/15-21491-9902/northeast-kamskaya-earth-edge");
  drawNortheastKamskayaEarthEdge(s,id);
 }
 if(v.heightMode!=="archive"&&id==="x-1-z-4"){
  const {drawSadovoeSouthServiceLane}=await import("../chunks/15-21490-9903/streets/sadovoe-south-service-lane");
  drawSadovoeSouthServiceLane(s,src.tiles,id);
  const {drawSadovoeSouthVerge}=await import("../chunks/15-21490-9903/streets/sadovoe-south-verge");
  drawSadovoeSouthVerge(s,src.tiles,id);
 }
 if(v.heightMode!=="archive"&&(id==="x3-z-5"||id==="x4-z-5")){
  const {drawOneSouthCourt}=await import("../chunks/15-21491-9903/one-south-court-play");
  drawOneSouthCourt(s,src.tiles,id);
 }
 if(v.heightMode!=="archive"&&id==="x-1-z-1"){
  const {drawSixANorthVerge}=await import("../chunks/15-21490-9902/north-six-a-verge");
  drawSixANorthVerge(s,src.tiles,id);
 }
 if(v.heightMode!=="archive"&&["x1-z0","x1-z1","x2-z0","x2-z1"].includes(id)){
  const {drawNorthCentralHallStreet}=await import("../chunks/15-21490-9902/north-central-draft/hall-street");
  drawNorthCentralHallStreet(s,src.tiles,id);
 }
 if(westMouth)westMouth.drawNortheastKamskayaWestMouth(s,id);
 if(courtSix)courtSix.drawSadovoeSixCourtWalk(s,id);
 if(courtFour)courtFour.drawSadovoeFourWestSide(s,id);
 if(v.heightMode!=="archive"&&(id==="x2-z-5"||id==="x3-z-5")){const {drawSadovoeFivePublicApproach}=await import("../chunks/15-21491-9903/sadovoe-five-public-approach");drawSadovoeFivePublicApproach(s,id);}
 if(v.heightMode!=="archive"&&id==="x3-z-5"){const {drawSadovoeLowerPublicLane}=await import("../chunks/15-21491-9903/sadovoe-lower-public-lane");drawSadovoeLowerPublicLane(s,id);}
 if(gravel)gravel.drawSadovoeInnerGravelCourt(s,id);
 if(gardenOne)gardenOne.drawSadovoeOneNorthGarden(s,id);
 if(courtThree)courtThree.drawSadovoeThreeEastCourt(s,id);
 if(civic)civic.drawVodCivicStairs(s,id);
 if(v.heightMode!=="archive"&&["x2-z1","x2-z2","x3-z2"].includes(id)){const {drawVodStorefront}=await import("../chunks/15-21491-9902/kamskaya-vodoprovodnaya-storefront");drawVodStorefront(s,id);}
 if(eightWest)eightWest.drawEightWestCrossings(s,src.tiles,id);
 if(v.heightMode!=="archive"&&/^x(?:-1|0)-z[012]$/.test(id)){const frontage=await import("../chunks/15-21490-9902/north-central-draft/eight-west-frontage");frontage.drawEightWestFrontage(s,src.tiles,id);}
 if(newCrossings){const guidance=await import("../chunks/northeast-kamskaya-guidance");guidance.drawNortheastKamskayaGuidance(s,id);}
 if(newCrossings){newCrossings.drawNortheastRecordedCrossings(s,id);const verges=await import("../chunks/15-21491-9902/northeast-kamskaya-verges");verges.drawNortheastKamskayaVerges(s,id);}
 if(newCrossings&&id==="x2-z2"){const hump=await import("../chunks/15-21490-9902/northeast-kamskaya-hump");hump.drawNortheastKamskayaHump(s,id);}
 if(kamaWest)kamaWest.drawKamaWestWalkEdge(s,src.tiles,id);
 if(crossings)crossings.drawSouthCrossings(s,src.tiles,id);
 if(v.heightMode!=="archive"&&id==="x-2-z-2"){const p=await import("../chunks/15-21490-9903/streets/sadovoe-court");p.drawSadovoeCourt(s,src.tiles,id);const tower=await import("../chunks/15-21490-9903/streets/sadovoe-play-tower");tower.drawSadovoePlayTower(s,src.tiles,id);const drive=await import("../chunks/15-21490-9903/streets/sadovoe-residential-drive");drive.drawSadovoeResidentialDrive(s,src.tiles,id);}
 if(v.heightMode!=="archive"&&["x-1-z-3","x-1-z-4","x0-z-3","x0-z-4"].includes(id)){const p=await import("../chunks/15-21490-9903/drafts-south-central/streets/karl-marx-west-link");p.drawSouthCentralWestLink(s,id);}
 if(v.heightMode!=="archive"&&(id==="x0-z-1"||id==="x1-z-1")){const p=await import("../chunks/15-21490-9902/north-central-draft/four-court");p.drawNorthCentralFourCourt(s,src.tiles,id);}
 if(v.heightMode!=="archive"&&(id==="x-3-z-2"||id==="x-2-z-2")){const p=await import("../chunks/15-21490-9903/streets/sadovoe-residential-landscape");p.drawSadovoeResidentialLandscape(s,src.tiles,id);}
 if(v.heightMode!=="archive"&&["x3-z-4","x3-z-5","x4-z-4","x4-z-5"].includes(id)){const p=await import("../chunks/15-21491-9903/sadovoe-bank-seam");p.drawSadovoeBankSeam(s,src.tiles,id);}
 if(v.heightMode!=="archive"&&(id==="x0-z-3"||id==="x1-z-3")){const p=await import("../chunks/15-21490-9903/drafts-south-central/streets/lane2293416-verge");p.drawSouthCentralLane(s,id);}
 if(eastRing)eastRing.drawEastRingCrossingWithWestBank(s,src.tiles,id);
 if(neEdges)neEdges.drawNortheastPublicEdges(s,id);
 if(v.heightMode!=="archive"&&id==="x2-z0"){
  const {drawNortheastKamskayaSchoolFront}=await import("../chunks/15-21491-9902/northeast-kamskaya-school-front");
  drawNortheastKamskayaSchoolFront(s,id);
 }
 if(v.heightMode!=="archive"&&(id==="x2-z1"||id==="x3-z1"||id==="x3-z2")){const branch=await import("../chunks/15-21491-9902/northeast-kamskaya-branch-walk");branch.drawNortheastKamskayaBranchWalk(s,id);}
 if(v.heightMode!=="archive"&&(id==="x3-z2"||id==="x4-z2")){const {drawVodBrickBorder}=await import("../chunks/15-21491-9902/northeast-vodoprovodnaya-brick-border");drawVodBrickBorder(s,id);}
 if(neEdges&&id==="x2-z1"){const p=await import("../chunks/15-21491-9902/northeast-kamskaya-frontage");p.drawNortheastKamskayaFrontage(s,id);}
 if(v.heightMode!=="archive"&&id==="x-3-z-2"){const p=await import("../chunks/15-21490-9903/streets/sadovoe-west");p.drawSadovoeWestApproach(s,src.tiles,id);const connector=await import("../chunks/15-21490-9903/streets/sadovoe-connector");connector.drawSadovoeConnector(s,src.tiles,id);}
 if(v.heightMode!=="archive"&&(id==="x0-z0"||id==="x0-z1")){const p=await import("../chunks/15-21490-9902/north-central-draft/eight-a-street");p.drawNorthCentralEightAStreet(s,src.tiles,id);}
 if(v.heightMode!=="archive"&&id==="x0-z-2"){const m=await import("../chunks/15-21490-9903/drafts-south-central/streets/public-memorial");m.drawSouthCentralMemorial(s,id);}
 if(v.heightMode!=="archive"&&(id==="x2-z-4"||id==="x2-z-3")){const p=await import("../chunks/15-21490-9903/number-eight-public-verge");p.drawEightLanePlants(s,src.tiles,id);}
 if(v.heightMode!=="archive"&&id==="x-2-z-2"){const p=await import("../chunks/15-21490-9903/streets/sadovoe-east-parking");p.drawSadovoeEastParking(s,src.tiles,id);}
 // Source geometry remains in the archive layer; each observed addition owns just one physical cell.
 if(id==="x-3-z1"){const roadside=await import("../chunks/15-21490-9902/northwest-public-roadside");roadside.drawNorthwestPairedSign(s,id);}
 if(v.heightMode!=="archive"&&(id==="x-3-z0"||id==="x-3-z1")){const p=await import("../chunks/15-21490-9902/northwest-checker-approach");p.drawNorthwestCheckerApproach(s,id);}
 if(v.heightMode!=="archive"&&["x-3-z0","x-3-z1","x-2-z0","x-2-z1"].includes(id)){const p=await import("../chunks/15-21490-9902/northwest-checker-verges");p.drawNorthwestCheckerVerges(s,id);}
 if(v.heightMode!=="archive"&&["x-3-z0","x-3-z1","x-2-z1"].includes(id)){const p=await import("../chunks/15-21490-9902/sadovoye-sport-west-link");p.drawSadovoyeSportWestLink(s,id);}
 if(v.heightMode!=="archive"&&id==="x-2-z-3"){const bend=await import("../chunks/15-21490-9903/streets/sadovoe-south-bend");bend.drawSadovoeSouthBend(s,src.tiles,id);}
 if(v.heightMode!=="archive"&&["x-2-z-3","x-2-z-4"].includes(id)){const p=await import("../chunks/15-21490-9903/streets/sadovoe-south-footway-join");p.drawSadovoeSouthFootwayJoin(s,id);}
 if(v.heightMode!=="archive"&&["x0-z-3","x1-z-3"].includes(id)){const p=await import("../chunks/15-21490-9903/streets/sadovoe-small-play-court");p.drawSadovoeSmallPlayCourt(s,id);}
 if(expand&&id==="x3-z-4"){const p=await import("../chunks/15-21491-9903/sadovoe-four-eastern-play-court");p.drawSadovoeFourEasternPlayCourt(s,id);}
 if(v.heightMode!=="archive"&&["x1-z-4","x2-z-4"].includes(id)){const p=await import("../chunks/15-21490-9903/streets/sadovoe-eight-public-entry");p.drawSadovoeEightPublicEntry(s,id);}
 if(v.heightMode!=="archive"&&["x0-z-4","x1-z-4"].includes(id)){const p=await import("../chunks/15-21490-9903/streets/sadovoe-south-fence-walk");p.drawSadovoeSouthFenceWalk(s,id);}
 if(id==="x-2-z-3"||id==="x-3-z-3"){const area=await import("../chunks/15-21490-9903/streets/sadovoe-frontage");area.drawSadovoeFrontage(s,src.tiles,id);}
 if(id==="x4-z-5"||id==="x3-z-4"){const gardens=await import("../chunks/15-21491-9903/southeast-approach-planting");gardens.drawSoutheastGreenEdges(s,src.tiles,id);}
 if(id==="x0-z-3"||id==="x0-z-4"){const court=await import("../chunks/15-21490-9903/drafts-south-central/streets/public-playground");court.drawSouthCentralCourt(s,id);}
 if(id==="x0-z-4"){const extra=await import("../chunks/15-21490-9903/drafts-south-central/streets/sadovyy-mouth");extra.drawSouthCentralStreets(s);}
 if(id==="x1-z2"||id==="x2-z2"){const street=await import("../chunks/15-21490-9902/north-central-draft/public-street");street.drawNorthCentralPublicStreet(s,src.tiles,id);}
 if(id==="x2-z2"){const signs=await import("../chunks/15-21491-9902/northeast-tower-street");signs.drawNortheastTowerTrafficPost(s,id);}
 if(id===marketCrossingCell){const {drawPublicMarketCrossing}=await import("../chunks/15-21491-9903/public-market-signal");drawPublicMarketCrossing(s,src.tiles,id);}
 if(id==="x4-z-3"){
  const [{drawSadovoeBusStop},{drawMarketForecourt},{drawMarketPavedMouth}]=await Promise.all([
   import("../chunks/15-21491-9903/sadovoe-bus-stop"),import("../chunks/15-21491-9903/market-forecourt"),import("../chunks/15-21491-9903/market-forecourt-seam"),
  ]);
  drawSadovoeBusStop(s,src.tiles,id);drawMarketForecourt(s,src.tiles,id);drawMarketPavedMouth(s,src.tiles,id);
 }
 if(id==="x3-z-3"){const {drawBrickSideParking}=await import("../chunks/15-21491-9903/brick-side-parking");drawBrickSideParking(s,src.tiles,id);}
 const mode=v.heightMode==="archive"?"archive":"panorama",owners=src.homes.filter(g=>addressLoads[g]);
 const builders=await Promise.all(owners.map(g=>addressLoads[g]!()));for(const draw of builders)draw(s,mode);
 const detail:GalleryMesh[]=[];
 if(v.heightMode!=="archive"&&id==="x-2-z-1"){const apron=await import("../chunks/15-21490-9903/streets/northwest-east-apron");detail.push(...apron.buildNorthwestEastApron(lod,id).meshes);}
 if(v.heightMode!=="archive"&&id==="x-3-z-1"){const drive=await import("../chunks/15-21490-9903/streets/northwest-mixed-drive");detail.push(...drive.buildNorthwestMixedDrive(lod,id).meshes);}
 if(v.heightMode!=="archive"&&(id==="x-1-z-1"||id==="x-2-z-1")){const yards=await import("../chunks/15-21490-9902/northwest-playgrounds");detail.push(...yards.buildNorthwestYardPlay(lod,id).meshes);}
 if(v.heightMode!=="archive"&&id==="x-2-z1"){const sports=await import("../chunks/15-21490-9902/northwest-sportgrounds");detail.push(...sports.buildNorthwestSportgrounds(lod,id).meshes);}
 if(id==="x3-z-2"){const {drawKamaVergeSpan}=await import("../chunks/15-21491-9903/kama-verge-utility-span");drawKamaVergeSpan(s,src.tiles,id);}
 if(id==="x3-z-2"){const {drawKamaPlanting}=await import("../chunks/15-21491-9903/kama-public-planting");drawKamaPlanting(s,src.tiles);const {drawKamaIsland}=await import("../chunks/15-21491-9903/market-green-island");drawKamaIsland(s,src.tiles,id);const {drawMarketCanopy}=await import("../chunks/15-21491-9903/market-canopy");drawMarketCanopy(s,src.tiles,id);}
 if(id==="x0-z0"){const {drawEightVerge}=await import("../chunks/15-21490-9902/number-eight-verge");drawEightVerge(s,src.tiles,id);}
 if(id===northSlot||id==="x1-z-1"){
  const {drawFourNorthWalk}=await import("../chunks/15-21490-9902/residential-four-north/draw");drawFourNorthWalk(s,src.tiles,id);
 }
 if(id===southSlot){
  const [{survey},{buildSurfaces},{drawFixtures}]=await Promise.all([import("../chunks/15-21490-9903/streets/survey"),import("../street-surface"),import("../chunks/15-21490-9903/street-furniture")]);
  detail.push(...buildSurfaces(survey,undefined,lod).meshes);drawFixtures(s);
 }
 if(v.view==="parking"||v.view==="marketForecourtDebug"){const {parkingPoseGuides}=await import("../parking-guides");detail.push(...parkingPoseGuides(id));}
 if(id==="x-1-z-1"){const {ownedNorthernApron}=await import("../chunks/15-21490-9902/public-parking-apron");const apron=ownedNorthernApron();if(apron)detail.push(apron);}
 if(id===northSlot){const {ownedNorthernStreet}=await import("../chunks/15-21490-9902/reviewed-corridor");detail.push(...ownedNorthernStreet(lod).meshes);
  if(north){const {originalContext}=await import("../reference/north-context");detail.push(...originalContext(lod,false,false).meshes);}}
 return nativeModel({meshes:[...arc.meshes,...s.model().meshes,...drafts.model().meshes,...detail],facts:{gameCell:id,nativeOwnerDraws:owners.length+expansionOwnerDraws,draftOwnerDraws:jobs.length,draftSchematicOwners:jobs.filter(job=>job.owner.base).length,lod}});
};
