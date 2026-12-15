import {
  checkedGalleryValues,
  linkAssetProvider,
  type BuildRequest,
  type BuiltAsset,
  type GalleryTextureQuality,
  type InstalledProvider,
  type PreparedAsset,
  type Provider,
  type ProviderControl,
  type ProviderInput,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import type { Level } from "@scenurgy/asset-sdk/skinned-mesh";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import {
  prepareExterior,
  decodeExterior,
  type ExteriorRecipe,
} from "../../../spacecraft/shared/exterior";
import { construction, key, limits } from "./construction";
import { fields, type Controls } from "./parameters";
import { createDraft } from "./rig";
import { fabricate, decorate } from "./geometry";
import { swatch, type Paint } from "./paint";
const design = key("design"),
  provider = key("builder");
type Parameters = Controls & { readonly design: typeof design };
type Recipe = ExteriorRecipe<Parameters>;
const manifest = { namespace: "star-wars", version: "1.0.0-atat.1" };

/** @param value - Exact v1 replay data, not a sparse edit.
 * @returns Validated physical, coating, section and gait assignments. */
function decode(value: unknown): Parameters {
  if (!value || typeof value !== "object" || !("design" in value))
    throw Error("Unknown walker design");
  const { design: id, ...rest } = value;
  if (id !== design) throw Error("Unknown walker design");
  const params = checkedGalleryValues({ fields }, rest) as Controls;
  return { ...params, design };
}
const edition = {
  provider,
  design,
  path: "/at-at",
  assemblyCount: 1,
  decode,
  limits,
  construction: (p: Controls) => construction(p, createDraft(p).joints),
};
const prepared = (record: PreparedAsset) => decodeExterior<Parameters>(edition, record);

class Walker implements Provider<Parameters, Recipe, BuiltAsset> {
  constructor(private readonly digest: string) {}
  prepare(input: ProviderInput<Parameters>, control: ProviderControl) {
    return prepareExterior<Parameters>(edition, this.digest, input, control);
  }
  async build(
    { prepared, level, budget }: BuildRequest<Recipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const limit = limits[level];
    if (!Number.isInteger(level) || !limit) return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 2 || budget.triangles < limit.maxTriangles || budget.bytes < limit.maxBytes)
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const { rig, geometry } = await fabricate(prepared.parameters, level as Level, control.signal);
    return {
      kind: "Witness",
      value: { schemaVersion: 1, recipe: prepared.digest, level, rig, geometry },
    };
  }
}
const link = (pin: PackPin): InstalledProvider =>
  linkAssetProvider({
    pin,
    id: provider,
    params: decode,
    prepared,
    create: () => new Walker(pin.digest),
  });
const paints: Paint[] = [
  "enamel",
  "trim",
  "steel",
  "recess",
  "lens",
  "lining",
  "console",
  "display",
  "strip",
  "cushion",
];
/** @param p - Controls. @param level - One of three geometric demands.
 * @param quality - Procedural colour detail. @returns A provider-backed
 * skinned assembly, with semantic picking ranges even on shared materials. */
export async function build(p: Controls, level: number, quality: GalleryTextureQuality) {
  const finishes = Object.fromEntries(paints.map((paint) => [key(paint), swatch(p, paint)]));
  const model = await buildGalleryProvider(
    manifest,
    link,
    { ...p, design },
    level,
    p.seed,
    finishes,
    { min: [-60, -60, -60], max: [60, 60, 60] },
    "assembly",
  );
  return decorate(model, p, quality);
}
