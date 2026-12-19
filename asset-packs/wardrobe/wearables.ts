import araHeadphones from "./imported/headphones";
import { leatherGloves } from "./imported/gloves";
import { wristBangles } from "./imported/bangles";
import {
  defineWearable,
  type GalleryField,
  type OutfitPreset,
  type WearableBuilder,
} from "@scenurgy/asset-sdk";
import { formalTrousers } from "./imported/formal-bottoms";
import { workwear } from "./imported/workwear";
import { smartOuterwear } from "./imported/outer";
import { topCuts } from "./imported/tops";
import { fit, proxy, rigidProxy } from "./imported/fit";
import { bottomProviders } from "./imported/lower/bottoms";
import { newBootProvider } from "./imported/lower/boots";
import { wideSoleShoeProvider } from "./imported/lower/shoes02";
import { opticalProviders } from "./imported/eyewear-wearable";
import maleShirt from "./imported/generated/male-casual01-shirt";
import maleJeans from "./imported/generated/male-casual01-jeans";
import boot from "./imported/generated/shoes01";
import fedora from "./imported/generated/fedora01";
import dress from "./imported/generated/toigo-halter-midi";

type Record = Parameters<typeof proxy>[0];
type Kind = "shirt" | "denim" | "leather" | "felt" | "dress";

// Pair only the audited waist profile with the open-hem pass. A dye, fabric
// or slot does not prove a compatible rise. Existing shorts own their seam.
const openWaist="ara-waist-exposure-recovery";

const controls: readonly GalleryField[] = [
  { key:"dye", label:"Material dye", group:"Material", kind:"range", min:0,max:0xffffff,step:1,display:"color" },
  { key:"roughness", label:"Roughness", group:"Material", kind:"range", min:35,max:100,step:1,unit:"%" },
  { key:"wear", label:"Dye wash", group:"Material", kind:"range", min:0,max:100,step:1,unit:"%" },
  { key:"texture", label:"Procedural texture size", group:"Material", kind:"select", options:[
    {value:"256",label:"Eco"},{value:"512",label:"Standard"},{value:"1024",label:"HD"},
  ] },
];

/** One original mesh per garment or shoe pair. Compatibility follows the
 * real Ara topology/rig, not an arbitrary male/female size lock. */
function item(pack: Record, kind: Kind, name: string, dye: number, sleeve?: "short" | "long") {
  const head=kind==="felt", foot=kind==="leather", top=kind==="shirt", full=kind==="dress";
  const skin=proxy(pack);
  const id="wardrobe.ara-"+pack.id;
  const defaults={dye, roughness:foot?64:86, wear:kind==="denim"?56:9, texture:"512"};
  const source="Original Ara / MakeHuman CC0 geometry ("+pack.source+"), separately fitted to this character.";
  const builder: WearableBuilder = {
    id, name, description:source, strategy:"skinned", category:head?"accessory":"clothing",
    layer:head||foot?"outer":sleeve?"mid":"base",
    slots:head?["body:headwear"]:foot?["body:feet"]:top?["body:torso","body:arms"]:full?["body:torso","body:waist","body:legs"]:["body:waist","body:legs"],
    coverage:head?["head"]:foot?["leftFoot","rightFoot"]:top?
      ["chest","abdomen","leftUpperArm","rightUpperArm",...(sleeve!=="short"?["leftForearm","rightForearm"]:[])]:
      full?["chest","abdomen","pelvis","leftThigh","rightThigh","leftShin","rightShin"]:
      ["pelvis","leftThigh","rightThigh","leftShin","rightShin"],
    hiddenRegions:head?["hair"]:[],
    incompatibleRegions:head?["crown"]:[],
    tags:["ara-original","ara-native",kind,pack.source,...(pack===maleJeans?[openWaist]:[])],
    ...(pack.id==="sport-crop"?{occlusionJoin:{
      anchor:"hips",neighborSlot:"body:waist",neighborTag:openWaist,
      // Follow both garment edges. The crop ends at the lower ribs; a short
      // shirt/shorts band misses the back of a high athletic hem.
      regions:["abdomen","pelvis","leftThigh","rightThigh","chest"],verticalBand:[.01,.355] as const,
    }}:{}),
    anchors:[], clearance:0.003, thickness:0.004,
    defaults, fields:controls,
    presets:[
      {name:"Original cut",description:source,values:defaults},
      {name:"Graphite",description:"Same source cut and UVs, charcoal procedural finish.",
        values:{...defaults,dye:0x3c4249,wear:kind==="denim"?34:6}},
    ],
    // The two cloth sock islands begin at original quad 1408.
    ...(pack===boot?{rigidSupport:(body:Parameters<typeof rigidProxy>[1])=>
      rigidProxy(skin,body,id=>id<1408)}:{}),
    occlusion:()=>skin.occlusion,
    build(ctx){return fit(skin,ctx,kind);},
  };
  const provider=defineWearable(builder,["humanoid"]);
  return {...provider,exclusiveGroups:top||full?["ara-inner-top"]:provider.exclusiveGroups,
    fit:{...provider.fit,supportedSpecies:["ara-native"]}};
}

const topProviders = topCuts.map(({pack,name,dye,sleeve}) => item(pack,"shirt",name,dye,sleeve));

const providers = [
  ...opticalProviders,
  araHeadphones,
  ...bottomProviders,
  newBootProvider,
  wideSoleShoeProvider,
  item(maleShirt,"shirt","Ara · casual collared shirt",0x484f83),
  item(maleJeans,"denim","Ara · casual dark jeans",0x26385d),
  item(boot,"leather","Ara · lace-up ankle boots",0x956437),
  item(fedora,"felt","Ara · fedora",0x4b423f),
  item(dress,"dress","Ara · Toigo halter midi dress",0x850305),
  ...topProviders,
  smartOuterwear(controls),
  workwear(controls),
  formalTrousers(controls),
  wristBangles(controls),
  leatherGloves(controls),
] as const;

export default providers;
const source = (name: string) => "wardrobe.ara-" + name;
const casual = ["male-casual01-shirt", "male-casual01-jeans", "shoes01"].map(source);
/** Outfit shortcuts can be dismantled into each independently selected slot. */
const topOutfits = topProviders.map(p => ({name:p.name,providers:[p.id,source("male-casual01-jeans"),source("shoes01")]}));
export const outfits: readonly OutfitPreset[] = [
  {name:"Ara · Casual (reference)",providers:casual},
  {name:"Ara · Casual with fedora",providers:[...casual,source("fedora01")]},
  {name:"Ara · Toigo halter midi",providers:[source("toigo-halter-midi"),source("shoes01")]},
  ...topOutfits,
  {name:"Ara · Straight formal trousers",providers:[source("male-casual01-shirt"),source("toigo-formal-trousers"),source("shoes02")]},
  {name:"Ara · Work overalls",providers:[source("work-bib"),source("shoes03")]},
  {name:"Ara · Jacket with inset",providers:[source("smart-jacket"),source("male-casual01-jeans"),source("shoes01")]},
];
