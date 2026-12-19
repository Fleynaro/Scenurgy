import {
  defineWearable,
  type GalleryField, type GalleryMesh, type WearableBuilder, type WearableFitContext,
} from "@scenurgy/asset-sdk";
import { fit, proxy, rigidProxy, type Proxy } from "../fit";

type MeshSource = Parameters<typeof proxy>[0];
type LowerKind = "shorts" | "skirt" | "boots";

const fields: readonly GalleryField[] = [
  { key:"dye", label:"Material dye", group:"Material", kind:"range", min:0, max:0xffffff, step:1, display:"color" },
  { key:"roughness", label:"Roughness", group:"Material", kind:"range", min:35, max:100, step:1, unit:"%" },
  { key:"wear", label:"Dye wash", group:"Material", kind:"range", min:0, max:100, step:1, unit:"%" },
  { key:"texture", label:"Procedural texture size", group:"Material", kind:"select", options:[
    {value:"256",label:"Eco"}, {value:"512",label:"Standard"}, {value:"1024",label:"HD"},
  ] },
];

/** @param stock - One verified mesh with stable original UVs and skin reference IDs.
 * @param kind - Clothing/coverage contract, not a sex or size restriction.
 * @param name - Independently pickable title. @param dye - Default procedural dye.
 * @param organize - Optional presentation/layer rule for disjoint original sub-mesh roles.
 */
export function provider(
  stock: MeshSource, kind: LowerKind, name: string, dye: number,
  organize?: (mesh:GalleryMesh, source:Proxy, context:WearableFitContext)=>readonly GalleryMesh[],
  hardFace?:(sourceQuad:number)=>boolean,
){
  const source=proxy(stock), foot=kind==="boots";
  const id="wardrobe.ara-"+stock.id;
  const defaults={dye,roughness:foot?64:86,wear:foot?14:22,texture:"512"};
  const description="Original Ara / MakeHuman CC0 "+kind+" from "+stock.source+"; one mesh across all body sliders.";
  const builder:WearableBuilder={
    id,name,description,strategy:"skinned",category:"clothing",layer:foot?"outer":"base",
    slots:foot?["body:feet"]:["body:waist","body:legs"],
    coverage:foot?["leftFoot","rightFoot"]:["pelvis","leftThigh","rightThigh"],
    tags:["ara-original","ara-native",kind,stock.source],anchors:[],clearance:.003,thickness:.004,
    defaults,fields,
    presets:[
      {name:"Original cut", description, values:defaults},
      {name:"Slate",description:"Same original cut and geometry with a cooler procedural finish.",
       values:{...defaults,dye:0x41454f,roughness:foot?59:91,wear:foot?8:16}},
      {name:"Olive",description:"The same source cloth or leather. No duplicate geometry.",
       values:{...defaults,dye:0x555641,roughness:foot?70:94,wear:foot?22:35}},
    ],
    ...(hardFace?{rigidSupport:(body:WearableFitContext["body"])=>rigidProxy(source,body,hardFace)}:{}),
    occlusion:()=>source.occlusion,
    ...(kind==="shorts"?{occlusionJoin:{
      anchor:"hips",neighborSlot:"body:torso",regions:["abdomen","pelvis","leftThigh","rightThigh"],
      verticalBand:[-.075,.145] as const,
    }}:{}),
    build(ctx){
      const draw=fit(source,ctx,foot?"leather":kind==="skirt"?"wool":"twill");
      if(!organize)return draw;
      const mesh=draw[0];
      if(draw.length!==1||!mesh)throw Error("Expected exact unsplit source shoes03");
      return organize(mesh,source,ctx);
    },
  };
  const result=defineWearable(builder,["humanoid"]);
  return {...result,fit:{...result.fit,supportedSpecies:["ara-native"]}};
}
