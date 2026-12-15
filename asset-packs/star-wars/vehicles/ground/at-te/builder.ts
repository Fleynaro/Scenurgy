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
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import {
  prepareExterior,
  decodeExterior,
  type ExteriorRecipe,
} from "../../../spacecraft/shared/exterior";
import { fields, type Controls } from "./parameters";
import { construction, key, limits } from "./construction";
import { geometry } from "./geometry";
import { rig } from "./rig";
import { paints, swatch, decorate } from "./paint";

const design = key("design"),
  provider = key("builder");
type Parameters = Controls & { readonly design: typeof design };
type Recipe = ExteriorRecipe<Parameters>;
const manifest = { namespace: "star-wars", version: "1.0.0-atte.1" };

/** @param value - Full replay data, not a sparse slider edit.
 * @returns Closed schema for a single pinned optical assembly. */
function decode(value: unknown): Parameters {
  if (!value || typeof value !== "object" || !("design" in value))
    throw Error("Unknown AT-TE design");
  const { design: id, ...patch } = value;
  if (id !== design) throw Error("Unknown AT-TE design");
  return { ...(checkedGalleryValues({ fields }, patch) as Controls), design };
}
const edition = {
  provider,
  design,
  path: "/at-te",
  assemblyCount: 1,
  decode,
  construction,
  limits,
};

/** Stateless; worker calls own all buffers for one requested tier. */
class AtTeWalker implements Provider<Parameters, Recipe, BuiltAsset> {
  /** @param digest - Signed installation's pack digest. */
  constructor(
    private readonly digest: string,
    private readonly charts: Map<Float32Array, Float32Array>,
  ) {}
  /** @param input - Validated edition inputs. @param control - Cancellation.
   * @returns The same physical parts and supports at every distance. */
  prepare(input: ProviderInput<Parameters>, control: ProviderControl) {
    return prepareExterior<Parameters>(edition, this.digest, input, control);
  }
  /** @param request - Pinned recipe, requested representation and resource lease.
   * @param control - No partial witness may escape on cancellation.
   * @returns Native skinned draws and a shared motion palette. */
  async build(
    { prepared, level, budget }: BuildRequest<Recipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const cap = limits[level];
    if (!cap || (level !== 0 && level !== 1 && level !== 2))
      return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 2 || budget.triangles < cap.maxTriangles || budget.bytes < cap.maxBytes)
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const [draws, skeleton] = await Promise.all([
      geometry(prepared.parameters, level, control.signal),
      rig(prepared.parameters.scale),
    ]);
    control.signal.throwIfAborted();
    // Gallery projection preserves position buffer identity but drops UV0
    // without a growth channel. Keep only these same-build charts in scope.
    for (const draw of draws)
      if (draw.mapping.kind === "uv0") this.charts.set(draw.positions, draw.mapping.uv);
    return {
      kind: "Witness",
      value: { schemaVersion: 1, recipe: prepared.digest, level, rig: skeleton, geometry: draws },
    };
  }
}
/** @param p - Decoded user controls. @param level - Selected shell tier.
 * @param quality - Surface sample budget independent of geometry.
 * @returns A validated asset with procedurally charted, posed surfaces. */
export async function build(p: Controls, level: number, quality: GalleryTextureQuality) {
  const charts = new Map<Float32Array, Float32Array>();
  const link = (pin: PackPin): InstalledProvider =>
    linkAssetProvider({
      pin,
      id: provider,
      params: decode,
      prepared: (record: PreparedAsset) => decodeExterior<Parameters>(edition, record),
      create: () => new AtTeWalker(pin.digest, charts),
    });

  const finishes = Object.fromEntries(paints.map((paint) => [key(paint), swatch(p, paint)]));
  const model = await buildGalleryProvider(
    manifest,
    link,
    { ...p, design },
    level,
    p.seed,
    finishes,
    { min: [-25, -25, -25], max: [25, 25, 25] },
    "assembly",
  );
  return decorate(model, p, quality, charts);
}
