import { defineWearable, wearableColor, type GalleryField, type GalleryMesh,
  type WearableBuilder, type WearableFitContext } from "@scenurgy/asset-sdk";
import { fit, proxy } from "../fit";
import bibStock from "./generated/work-bib";
import insertStock from "./generated/work-insert";

const bib=proxy(bibStock),panel=proxy(insertStock);

/** @param section - Human-readable editable material channel.
 * @returns A numeric sRGB field; no foreign material or texture is loaded. */
function tint(key:string,section:string):GalleryField{
  return {kind:"range",key,label:section,group:"Material",display:"color",
    min:0,max:0xffffff,step:1};
}

/** @param ctx - One current morphed wearer and the active workwear controls.
 * @returns Both original CC0 islands, never a bare bib or a fake extra tee.
 * The partial upper has a bib-shaped opening along 88 free edges, so it is
 * not independently wearable. Split its finish instead, preserving the cut.
 */
function build(ctx:WearableFitContext){
  const {values}=ctx;
  const inside=fit({...panel,occlusion:bib.occlusion},
    {...ctx,values:{...values,dye:values.sleeveDye??0xd7e4eb}},"shirt")[0];
  if(!inside)throw Error("Missing original work insert");
  const cloth=fit(bib,ctx,"suiting",[inside])[0];
  if(!cloth||cloth.indices.length!==2445*6||inside.indices.length!==1048*6)
    throw Error("Incomplete Ara workwear mesh");
  // All following ranges are authenticated source face IDs, never height
  // cutoffs or an approximate cylinder. The two shoulder strap UV islands
  // occupy [1049,1169); the tiny tag precedes them. Side hardware comprises
  // three independent 44-quad source components. Share all vertex streams.
  function range(lo:number,hi:number){
    if(!cloth||bib.sourceFaces[lo-1048]!==lo||bib.sourceFaces[hi-1049]!==hi-1)
      throw Error("Unexpected workwear source range");
    return cloth.indices.subarray((lo-1048)*6,(hi-1048)*6);
  }
  const {surfaceMap:_,...detail}=cloth;
  const badges:GalleryMesh[] = values.patch ?
    [{...detail,part:"patch.surface",indices:range(1048,1049),material:"ara.work.patch",
      color:wearableColor(Number(values.patchDye)),roughness:.91}]:[];
  return [
    {...cloth,part:"bib.surface",indices:range(1169,3361)},
    {...cloth,part:"straps.surface",indices:range(1049,1169)},
    {...inside,part:"insert.surface"},
    {...detail,part:"hardware.surface",indices:range(3361,3493),material:"ara.work.hardware",
      color:wearableColor(Number(values.hardware)),metallic:.66,roughness:.44},
    ...badges,
  ];
}

/** @returns A single equipment entry. The integrated legs occupy the
 * trouser channel below boots; the authored shirt panel needs no second
 * torso layer. Removing it restores all original, unedited skin. */
export function workwear(fields:readonly GalleryField[]){
  const defaults={dye:0x37577a,sleeveDye:0xe9dcc8,roughness:81,wear:21,texture:"512",
    hardware:0x766d5c,patch:true,patchDye:0xd7ac58};
  const builder:WearableBuilder={
    id:"wardrobe.ara-work-bib",name:"Ara · Work overalls",
    description:"Original bib overalls and matching short-sleeve insert. Replaces separate tops and trousers; footwear remains independent.",
    strategy:"skinned",category:"clothing",layer:"mid",
    slots:["body:torso","body:arms","body:waist","body:legs"],
    exclusiveSlots:["body:torso","body:waist","body:legs"],
    coverage:["chest","abdomen","leftUpperArm","rightUpperArm","pelvis","leftThigh","rightThigh","leftShin","rightShin"],
    hiddenRegions:[],anchors:[],clearance:.004,thickness:.004,
    tags:["ara-original","ara-native","workwear","overalls",bib.source],
    fields:[...fields,tint("sleeveDye","Shirt insert"),tint("hardware","Side fasteners"),
      {key:"patch",label:"Original blank tag",group:"Construction",kind:"toggle"},
      {...tint("patchDye","Tag colour"),visibleWhen:[{patch:[true]}]}],
    defaults,presets:[
      {name:"Workshop blue",description:"Blue bib and cream insert.",values:defaults},
      {name:"Field canvas",description:"Green-grey overalls and rust-coloured sleeves.",values:{
        ...defaults,dye:0x59614d,sleeveDye:0xae5634,hardware:0x574635,patch:false,wear:41}},
      {name:"Harbour",description:"Graphite twill and a bright ochre insert.",values:{
        ...defaults,dye:0x2e3840,sleeveDye:0xe5ad45,hardware:0xb5ada0,patchDye:0x7797b4}},
    ],
    occlusion:()=>bib.occlusion,build,
  };
  const provider=defineWearable(builder,["humanoid"]);
  return {...provider,fit:{...provider.fit,supportedSpecies:["ara-native"]}};
}
