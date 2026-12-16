import type { GalleryBuilder, GalleryValues, GalleryBuildContext, GalleryTextureQuality } from "@scenurgy/asset-sdk";
import { buildGalleryProvider, type GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { hammerSymbols, paint, type Finish } from "./identity";
import {applyPanelWear} from "./panel-finishes";
import { linkHammer } from "./builder";
import { hammerDefaults, hammerFields, decodeHammerParameters, type HammerControls } from "./parameters";

/** @param p - Independent surface inputs. @returns PBR stock, no image samplers or baked lights. */
function finishes(p:HammerControls){
  const main={rgb:p.main,stock:"enamel" as const,roughness:0.63,metallic:0.27,weathering:p.wear/100,weatheringScale:9};
  const stock:Record<Finish,GalleryFinish>={enamel:main,structure:{...main,stock:"metal",rgb:0x626566,metallic:0.65},stripe:{...main,rgb:p.stripe},conduit:{...main,rgb:0x4f4340,metallic:0.55},dark:{...main,rgb:0x26292c},glow:{rgb:p.power>0?0x7ecaff:0x181a1d,roughness:0.45,emission:p.power*0.021}};
  return Object.fromEntries(Object.entries(stock).map(([name,value])=>[paint(name as Finish),value]));
}
/** @param values - Gallery controls. @param context - Independent geometry quality. @returns A configured ship exterior. */
async function buildArt(values:GalleryValues,quality:GalleryTextureQuality,context?:GalleryBuildContext){
  const {lod="near",...raw}=values,p=decodeHammerParameters(raw);
  const {starWarsManifest}=await import("../../../worker-assets");
  const manifest={...starWarsManifest,version:"1.18.0-hammer.2",symbols:[...starWarsManifest.symbols,...hammerSymbols]};
  const ship=await buildGalleryProvider(manifest,linkHammer,p,levels.findIndex(x=>x.value===lod),176,finishes(p),undefined,"standard",undefined,context?.geometryQuality);
  const meshes=applyPanelWear(ship.meshes,p,paint("stripe"),paint("enamel"),quality,lod==="near");
  return {...ship,meshes,stage:{profile:"orbit" as const},presentation:"space" as const};
}
const build=(values:GalleryValues,context?:GalleryBuildContext)=>buildArt(values,"standard",context);

export const hammerGallery={
  id:"hammerhead-corvette",name:"Hammerhead Corvette",category:"Vehicles",
  description:"A split hammer-shaped prow, recessed bridge, axial cargo collars and three engine pylons.",
  tags:["Star Wars","Hammerhead","Sphyrna","Rebel Alliance","Hammer"],
  fields:[...hammerFields,{key:"lod",kind:"select",label:"Geometry detail",group:"Representation",options:levels}],
  presets:[
    {name:"Alliance · Escort",description:"Weathered ivory and amber panels on the tall split prow.",values:{...hammerDefaults,lod:"near"}},
    {name:"Convoy · Refit",description:"Wide cargo collar refit with larger drive bells and contrast markings.",values:{...hammerDefaults,bodyBeam:9.1,radius:5.3,jaw:0.92,power:44,stripe:0x814656,lod:"near"}},
  ],
  build,buildGeometry:build,geometryQuality:true,
  inspectionMapsLod:"near",buildInspection:buildArt,
} satisfies GalleryBuilder;
