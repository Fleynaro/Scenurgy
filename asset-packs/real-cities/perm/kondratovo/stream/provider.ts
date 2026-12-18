import type {GallerySpatialProvider,GallerySpatialPlan,GalleryMesh,GalleryModel} from "@scenurgy/asset-sdk";
import {Survey} from "../../../construction/observed-model";
import {archiveDistrict} from "../area/draw";import type {AreaTile} from "../area/types";
import {neutralPreviewGround} from "../preview-ground";import {nativeModel,cameraFromSurvey} from "../native-frame";
import {districtOverview} from "../area/overview";import {originalCamera} from "../reference/original-camera";
import area from "../area/manifest.json";import receipt from "../stream-data/receipt.json";import {addressLoads} from "./owners.generated";
interface Row {id:string;box:readonly[number,number,number,number];owners?:readonly string[]}
interface Data {tiles:AreaTile[];homes:string[]}
const indexes=import.meta.glob<{default:Row[]}>("../stream-data/manifest.json");
// Import only a tiny asset URL. Fetch and parse requested payloads, not JSON modules whose objects cannot be evicted from the JS module registry.
const pieces=import.meta.glob<string>("../stream-data/cells/*.json",{query:"?url&no-inline",import:"default"});
const distant=import.meta.glob<{default:AreaTile[]}>("../stream-data/overview.json");
const getIndex=async()=>{const f=Object.values(indexes)[0];if(!f)throw Error("Game-cell manifest is not installed.");return (await f()).default;};
const archiveOnly=new Set(Object.keys(addressLoads)),none=new Set<string>();
const board=()=>{const [e0,n0,e1,n1]=receipt.sceneBox;const ref={positions:new Float32Array([e0!,0,n0!,e1!,0,n1!])} as GalleryMesh;return neutralPreviewGround([ref]);};
const southSlot="x0-z-2",northSlot="x0-z-1";
const sourceArea:(b:Row["box"],ref:Row["box"])=>Row["box"]=(b,r)=>[Math.min(b[0],r[0]),Math.min(b[1],r[1]),Math.max(b[2],r[2]),Math.max(b[3],r[3])];
export const open:GallerySpatialProvider["open"]=async (v)=>{
 const rows=await getIndex(),checked=new Set<string>();const cells=rows.map(({id,box})=>{
  if(checked.has(id)||!/^x-?\d+-z-?\d+$/u.test(id)||box.length!==4||!box.every(Number.isFinite))throw Error("Invalid cell ownership");checked.add(id);
  const b=id===northSlot?sourceArea(box,[-32,-62,32,12]):id===southSlot?sourceArea(box,[-42,-178,70,-61]):box;
  return {id,box:[b[0],-b[3],b[2],-b[1]] as const};
 });
 const plan:GallerySpatialPlan={cells,gridMetres:96,near:66,mid:144,far:236,hysteresis:10,overviewHeight:280},support=board();
 const camera=v.view==="original"?originalCamera:v.view==="street"?cameraFromSurvey(-6.745377,2.2,-119.394621,0,0,90,480/306)
 :v.view==="kiosk"?cameraFromSurvey(-.8875559,2.2,-28.2898213,207.8546386,0,68,540/340)
 :v.view==="school"?cameraFromSurvey(17.59,2.2,-129.089,267,6,77,480/306)
 :v.view==="frontages"?cameraFromSurvey(-165,145,-225,42,-37,75,1.55):districtOverview(support);
 return {plan,model:{...nativeModel({meshes:[support]}),facts:{"Игровые ячейки":cells.length,"Размер ячейки, м":plan.gridMetres,"Исходных чанков":area.tiles.length,
 "Зданий / групп по карте":area.tiles.reduce((n,t)=>n+t.groups,0),"Групп с отдельными фасадами":archiveOnly.size-1,"Учтено в площади":"В пределах первого согласованного участка. Обзор — облегчённая схема; рядом с камерой настоящая сборка."},
 stage:{profile:"landscape",floor:"none",sky:"day",intensity:.95,cameraNear:v.view==="overview"||v.view==="frontages"?2:.55,
 atmosphere:{phase:.03,visibility:v.view==="overview"?13000:3200,cloudCover:v.view==="overview"?.28:.97},camera}}};
};
export const cell:GallerySpatialProvider["cell"]=async(v,id,lod)=>{
 if(id==="overview"){
  const f=Object.values(distant)[0];if(!f)throw Error("Overview not installed.");const o=(await f()).default;
  const plain=archiveDistrict(o,archiveOnly,false,undefined,v.archiveBuildings!=="off");
  const selected=o.map(t=>({...t,streets:[],buildings:t.buildings.filter(b=>archiveOnly.has(b.id))})),hi=archiveDistrict(selected,none,false);
  const inks=hi.meshes.map(m=>({...m,part:"overview-reviewed/"+m.part,material:m.material+"/reviewed",color:(m.part.endsWith("/roofs")?[.54,.43,.36]:[.73,.63,.49]) as readonly[number,number,number]}));
  return nativeModel({meshes:[...plain.meshes,...inks],facts:{overview:"Lightweight Far diagram; no detailed address models or real game cells loaded"}});
 }
 const load=pieces["../stream-data/cells/"+id+".json"];if(!load)throw Error("Unknown game cell.");
 const url=await load(),response=await fetch(url,{headers:{Accept:"application/json"}});if(!response.ok)throw Error("Game cell data not available.");
 const src:Data=await response.json(), north=v.northContext==="on",arc=archiveDistrict(src.tiles,archiveOnly,north,undefined,v.archiveBuildings!=="off"),s=new Survey(lod);
 const mode=v.heightMode==="archive"?"archive":"panorama",owners=src.homes.filter(g=>addressLoads[g]);
 const builders=await Promise.all(owners.map(g=>addressLoads[g]!()));for(const draw of builders)draw(s,mode);
 const detail:GalleryMesh[]=[];
 if(id===southSlot){
  const [{survey},{buildSurfaces},{drawFixtures}]=await Promise.all([import("../chunks/15-21490-9903/streets/survey"),import("../street-surface"),import("../chunks/15-21490-9903/street-furniture")]);
  detail.push(...buildSurfaces(survey,undefined,lod).meshes);drawFixtures(s);
 }
 if(north&&id===northSlot){const {originalContext}=await import("../reference/north-context");detail.push(...originalContext(lod).meshes);}
 return nativeModel({meshes:[...arc.meshes,...s.model().meshes,...detail],facts:{gameCell:id,nativeOwnerDraws:owners.length,lod}});
};
