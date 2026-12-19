import {standing} from "./standing";
import {
  canonicalAssetRecipe, hashAssetRecipe, linkAssetProvider, sealAssetRecipe, validatePreparedAsset,
  type BuildRequest, type BuiltAsset, type PreparedAsset, type Provider,
  type ProviderControl, type ProviderInput, type ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault, type PackPin } from "@scenurgy/contracts";
import { construction, motion, speciesStock } from "@scenurgy/characters-deprecated-pack/kit";
import {
  parameters, resolveSpecies, defaults, operation, outputType, speciesOperation, speciesOutput, type Human,
} from "./parameters";
import { araDraft } from "./surface";

/** Both operations admit the complete mix, so their budgets are the
 * existing humanoid budgets (including tail, digits and head growths). */
const standard = [
  { maxTriangles: 50000, maxBytes: 8*1024*1024, deviation: 0 },
  { maxTriangles: 24000, maxBytes: 4*1024*1024, deviation: 0.055 },
  { maxTriangles: 10500, maxBytes: 2*1024*1024, deviation: 0.12 },
] as const;
const extended = [
  { maxTriangles: 80000, maxBytes: 10*1024*1024, deviation: 0 },
  { maxTriangles: 40000, maxBytes: 5*1024*1024, deviation: 0.08 },
  { maxTriangles: 18000, maxBytes: 3*1024*1024, deviation: 0.17 },
] as const;
export interface HumanRecipe extends PreparedAsset {
  readonly parameters: Human;
}
export type SpeciesRecipe = HumanRecipe;

/** @param record - SDK-validated recipe envelope.
 * @param mixed - Verify operation and output together; selectors are not interchangeable. */
function decode(record:PreparedAsset,mixed:boolean): HumanRecipe {
  if (record.provider !== (mixed ? speciesOperation : operation) || record.outputType !== (mixed ? speciesOutput : outputType) ||
      record.recipeVersion!==2 || !("parameters" in record) || typeof record.parameters!=="object" ||
      !record.parameters || Object.keys(record.parameters).length!==Object.keys(defaults).length)
    throw new ContractFault("InvalidAsset","/characters/recipe","Incomplete Ara recipe");
  return {...record, parameters:parameters(record.parameters)};
}
export const decodeHuman=(r:PreparedAsset)=>decode(r,false);
export const decodeSpecies=(r:PreparedAsset)=>decode(r,true);

/** @param raw - All editor controls, before inheritance, in source-independent units.
 * Preparation and restoration share this exact path. The render callbacks
 * remain lazy until a single admitted distance level has been selected. */
function assemble(raw: Human, mixed: boolean) {
  const limits=mixed ? extended : standard;
  const p=resolveSpecies(raw);
  const d=araDraft(p);
  const base=construction(d,p,speciesStock);
  const h=p.height;
  const inventory={
    ...base, bounds:{min:[-0.46*h,0,-0.56*h] as const,max:[0.46*h,1.2*h,0.24*h] as const},
    lods:base.lods.map(l=>({...l,...limits[l.level]})),
  };
  return { d, p, inventory };
}

/** One native implementation for humans and hybrids; no Ara renderer or
 * foreign animation tracks. Never open a historical pin via this class. */
export class HumanBuilder implements Provider<Human,HumanRecipe,BuiltAsset>{
  constructor(private readonly packageDigest:string,private readonly mixed=false){}
  async prepare(input:ProviderInput<Human>,control:ProviderControl):Promise<ProviderResult<HumanRecipe>>{
    control.signal.throwIfAborted();
    const output = this.mixed ? speciesOutput : outputType;
    if(input.outputType!==undefined&&input.outputType!==output)return {kind:"Unknown",reason:"Unsupported"};
    const {budget}=input;
    const limits=this.mixed ? extended : standard;
    if(budget.work<3||budget.bytes<limits[2].maxBytes||budget.triangles<limits[2].maxTriangles)
      return {kind:"Unknown",reason:"BudgetExceeded"};
    const raw=parameters(input.params);
    const value=await sealAssetRecipe({
      provider:this.mixed?speciesOperation:operation, outputType:output,
      recipeVersion:2, packageDigest:this.packageDigest, catalog:input.catalog,
      dependencyFingerprint:input.dependencyFingerprint,parameters:raw,construction:assemble(raw,this.mixed).inventory,
    });
    control.signal.throwIfAborted();
    return {kind:"Witness", value};
  }

  async build(request:BuildRequest<HumanRecipe>,control:ProviderControl):Promise<ProviderResult<BuiltAsset>>{
    control.signal.throwIfAborted();
    const {budget,level}=request;
    const limits=this.mixed ? extended : standard;
    if(level!==0&&level!==1&&level!==2)return {kind:"Unknown",reason:"Unsupported"};
    if(budget.work<4||budget.bytes<limits[level].maxBytes||budget.triangles<limits[level].maxTriangles)
      return {kind:"Unknown",reason:"BudgetExceeded"};
    const {digest,...record}=decode(validatePreparedAsset(request.prepared),this.mixed);
    const {d,p,inventory}=assemble(record.parameters,this.mixed);
    if(record.packageDigest!==this.packageDigest||await hashAssetRecipe(record)!==digest||
      canonicalAssetRecipe(record.construction)!==canonicalAssetRecipe(inventory))
      throw new ContractFault("InvalidAsset","/characters/recipe","Invalid or changed Ara registration");
    const geometry=d.render(level,control.signal);
    const rig=standing(p,motion(p,d.joints));
    control.signal.throwIfAborted();
    return {kind:"Witness",value:{schemaVersion:1,recipe:digest,level,geometry,rig}};
  }
}
export class SpeciesBuilder extends HumanBuilder{
  constructor(digest:string){super(digest,true);}
}
export const linkHuman = (pin:PackPin)=>linkAssetProvider({
  pin,id:operation,params:parameters,prepared:decodeHuman,create:()=>new HumanBuilder(pin.digest),
});
export const linkSpecies = (pin:PackPin)=>linkAssetProvider({
  pin,id:speciesOperation,params:parameters,prepared:decodeSpecies,create:()=>new SpeciesBuilder(pin.digest),
});
