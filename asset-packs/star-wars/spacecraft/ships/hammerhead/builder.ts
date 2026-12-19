import { linkAssetProvider, type BuildRequest, type BuiltAsset, type InstalledProvider, type PreparedAsset, type Provider, type ProviderControl, type ProviderInput, type ProviderResult } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { decodeExterior, prepareExterior, type ExteriorRecipe } from "../../shared/exterior";
import { Metal } from "../../shared/sheet-metal";
import { hammerConstruction, limits } from "./construction";
import { hammerDesign, hammerProvider, type Finish } from "./identity";
import { drawing } from "./model";
import { decodeHammerParameters, type HammerParameters } from "./parameters";

const edition={provider:hammerProvider,design:hammerDesign,path:"/hammer",assemblyCount:1,decode:decodeHammerParameters,construction:hammerConstruction,limits};
export type HammerRecipe=ExteriorRecipe<HammerParameters>;

/** @param prepared - Signed exterior recipe. @returns Exact Hammerhead provider input. */
export const decodeHammerRecipe = (prepared:PreparedAsset)=>decodeExterior(edition,prepared);

/** The builder owns one short-lived two-pass indexed construction, never the UI. */
export class HammerBuilder implements Provider<HammerParameters,HammerRecipe,BuiltAsset>{
  /** @param digest - Admitted manifest digest. */
  constructor(private readonly digest:string){}
  /** @param input - Host request. @param control - Cancellation fence. @returns No geometry allocations. */
  prepare(input:ProviderInput<HammerParameters>,control:ProviderControl) {
    return prepareExterior(edition,this.digest,input,control);
  }
  /** @param request - Bounded representation job. @param control - Worker fence. @returns Indexed slots grouped by finish. */
  build({prepared,level,budget,geometryQuality}:BuildRequest<HammerRecipe>,control:ProviderControl):ProviderResult<BuiltAsset>{
    control.signal.throwIfAborted();
    const limit=limits[level];
    if(!limit || !Number.isInteger(level))return {kind:"Unknown",reason:"Unsupported"};
    if(budget.work<2 || budget.triangles<limit.maxTriangles || budget.bytes<limit.maxBytes)return {kind:"Unknown",reason:"BudgetExceeded"};
    const p=prepared.parameters, list=drawing(p,level===0?geometryQuality:undefined);
    const geometry=new Metal<HammerParameters,Finish>("spar",p,level,p.length/116).build((writer)=>{
      for (const part of list){control.signal.throwIfAborted();writer.emit(part);}
    });
    return {kind:"Witness",value:{schemaVersion:1,recipe:prepared.digest,level,geometry}};
  }
}

/** @param pin - Installation identity. @returns A typed runtime binder. */
export function linkHammer(pin:PackPin):InstalledProvider {
  return linkAssetProvider({pin,id:hammerProvider,params:decodeHammerParameters,prepared:decodeHammerRecipe,create:()=>new HammerBuilder(pin.digest)});
}

