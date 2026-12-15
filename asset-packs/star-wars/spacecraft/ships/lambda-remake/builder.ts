import {
  linkAssetProvider,type BuildRequest,type BuiltAsset,type InstalledProvider,type PreparedAsset,
  type Provider,type ProviderControl,type ProviderInput,type ProviderResult,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider,galleryArticulation,type GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { PackPin, SymbolDefinition } from "@scenurgy/contracts";
import { decodeExterior,prepareExterior,type ExteriorRecipe } from "../../shared/exterior";
import { starKey } from "../cruiser/identity";
import { lambdaFinishes,lambdaInspectionManifest } from "../lambda/gallery";
import { lambdaDefaults } from "../lambda/parameters";
import { paint, type Finish } from "../lambda/identity";
import { construction, limits, bounds } from "./construction";
import { decode, design, provider, title, type Parameters } from "./contract";
import { fabricate, rig } from "./geometry";

const edition = { provider, design, path:"/lambda-remake", assemblyCount:1,
  decode,construction,limits };
type Recipe = ExteriorRecipe<Parameters>;
const prepared=(record:PreparedAsset)=>decodeExterior(edition,record);

/** Projection owns fresh arrays. The extracted reference never crosses a worker boundary. */
class Remake implements Provider<Parameters,Recipe,BuiltAsset> {
  /** @param digest - Admitted catalogue revision. */
  constructor(private readonly digest: string) {}
  /** @param input - Edition-specific controls. @param control - Cancellation token.
   * @returns A reusable, bounded preparation record. */
  prepare(input:ProviderInput<Parameters>,control:ProviderControl) {
    return prepareExterior(edition,this.digest,input,control);
  }
  /** @param request - Sealed geometry request. @param control - Worker budget fence.
   * @returns Fresh batches for one distance only. */
  build({prepared,level,budget}:BuildRequest<Recipe>,control:ProviderControl):ProviderResult<BuiltAsset>{
    control.signal.throwIfAborted();
    const limit=limits[level];
    if(!Number.isInteger(level)||!limit) return {kind:"Unknown",reason:"Unsupported"};
    if(budget.work<2||budget.triangles<limit.maxTriangles||budget.bytes<limit.maxBytes)
      return {kind:"Unknown",reason:"BudgetExceeded"};
    const geometry=fabricate(prepared.parameters,level,control.signal);
    return {kind:"Witness",value:{schemaVersion:1,recipe:prepared.digest,level,geometry}};
  }
}
/** @param pin - Verified pack. @returns Provider private to the experimental inspector. */
export function link(pin:PackPin):InstalledProvider{
  return linkAssetProvider({pin,id:provider,params:decode,prepared,create:()=>new Remake(pin.digest)});
}

/** @param p - Controls. @returns Physical-scale procedural surfaces, no authored images. */
function coatings(p:Parameters) {
  const stock: Record<string,GalleryFinish> = lambdaFinishes({...lambdaDefaults,...p});
  const apply=(finish:Finish,kind:NonNullable<GalleryFinish["stock"]>,weight:number)=>{
    const key=paint(finish), base=stock[key];
    if(!base) throw Error("Unknown shuttle finish");
    stock[key]={...base,stock:kind,stockStrength:p.panelContrast/100*weight};
  };
  apply("ivory","panel",0.9);
  apply("grey","enamel",0.84);
  apply("primer","cast",0.45);
  apply("metal","metal",0.7);
  apply("dark","metal",0.5);
  apply("seat","polymer",0.55);
  apply("sand","panel",0.74);
  apply("glass","glass",0.16);
  return stock;
}

/** @param p - Validated mesh edition. @param level - Actual representation.
 * @returns Same SDK path as sibling spacecraft, but no fallback to another silhouette. */
export async function inspect(p:Parameters,level:number){
  const base=await lambdaInspectionManifest();
  const settings=[starKey("galaxy")], type=starKey("LambdaShuttle");
  const extra:SymbolDefinition[]=[
    {id:design,kind:"design",label:title,design:{type,edition:"mesh-v1"},settings},
    {id:provider,kind:"provider",label:title,outputs:[type],settings},
  ];
  const manifest={...base,version:"1.18.0-lambda-remake.1",symbols:[...base.symbols,...extra]};
  const mechanism=galleryArticulation(rig(p).joints);
  return mechanism.publish(await buildGalleryProvider(manifest,link,p,level,31,coatings(p),bounds,
    "standard",mechanism.capture));
}
