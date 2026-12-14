import {
  canonicalAssetRecipe,
  checkedGalleryValues,
  hashAssetRecipe,
  linkAssetProvider,
  sealAssetRecipe,
  validatePreparedAsset,
  type AssetConstruction,
  type GalleryModel,
  type BuiltAsset,
  type GalleryBuilder,
  type GalleryField,
  type GalleryValues,
  type PreparedAsset,
  type Provider,
  type ProviderControl,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault, type PackPin, type SymbolDefinition } from "@scenurgy/contracts";
import { key, namespace, palette, type Schema, type Assignment } from "./controls";
import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import { Survey } from "./survey";

/** This synchronous projection runs inside the consuming host's bounded job. */
const inert = new AbortController();

/** Constraints attach to actual dimensions. Human labels, not style flags,
 * are intentionally kept out of the analytical recipe. */
interface Specification<S extends Schema> {
  /** Two columns of measured near-detail captures in preset order. */ readonly sheet: string;
  /** Unique public key. */ readonly id: string;
  /** Card title. */ readonly name: string;
  /** Short editor section. */ readonly category: string;
  /** Scope and characteristic controls. */ readonly description: string;
  /** Nominal support demand in kg. */ readonly kg: number;
  /** Complete controls, excluding caller-selected LOD. */ readonly schema: S;
  /** Named, sparse overlays to show in the editor. */ readonly presets: readonly (readonly [
    string,
    string,
    Partial<Assignment<S>>,
  ])[];
  /** @param work - Ephemeral assembly. @param p - Fully checked values. */
  readonly draw: (work: Survey, p: Assignment<S>) => void;
  /** @param p - Admitted settings. @param stock - Same-job measured assembly.
   * @param level - Actual representation. No signed stock or Site grant changes. */
  readonly preview?: (
    p: Assignment<S>,
    stock: AssetConstruction,
    level: number,
  ) => Pick<GalleryModel, "stage" | "lightControls"> & {
    readonly joints?: readonly GalleryJoint[];
  };
}
type Recipe = PreparedAsset & { readonly settings: GalleryValues };
/** @param c - Operation lease. @param phase - Fixed diagnostic key. @param run -
 * Worker body. @returns Original result; telemetry must not change the outcome. */
async function span<T>(c: ProviderControl, phase: string, run: () => Promise<ProviderResult<T>>) {
  let record,
    status: "error" | "ok" = "error",
    reason = "invalid";
  try {
    record = c.observe?.(namespace + "." + phase);
  } catch {
    /* Diagnostics can be absent. */
  }
  try {
    c.signal.throwIfAborted();
    const result = await run();
    c.signal.throwIfAborted();
    status = "ok";
    reason = result.kind === "Unknown" ? result.reason : result.kind;
    return result;
  } finally {
    try {
      record?.finish(c.signal.aborted ? "cancelled" : status, reason);
    } catch {
      /* Non-authoritative. */
    }
  }
}
/** @param spec - Concrete family schema and stateless drawing method.
 * @returns One versioned SDK operation and a card using that same operation. */
export function fixture<S extends Schema>(spec: Specification<S>) {
  const { id, name, category, description, schema } = spec;
  const kind = key("kind." + id),
    operation = key("make." + id);
  const fields = Object.entries(schema).map(([k, v]) => v.field(k)),
    defaults = Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, v.initial]));
  // Accept sparse assignments only on first entry, not on replay. Hidden,
  // unknown and out-of-step values are checked even for optional features.
  const parse = (raw: unknown, sparse = false): Assignment<S> => {
    if (
      !raw ||
      typeof raw !== "object" ||
      Array.isArray(raw) ||
      Object.keys(raw).some((k) => !Object.hasOwn(schema, k))
    )
      throw new ContractFault("InvalidAsset", "/transit/params", "Unknown fixture parameters");
    return checkedGalleryValues(
      { fields },
      sparse ? { ...defaults, ...raw } : raw,
    ) as Assignment<S>;
  };
  const survey = (p: GalleryValues) => {
    const checked = parse(p),
      work = new Survey(Number(checked.heading), Number(checked.transmission ?? 0));
    spec.draw(work, checked);
    return work;
  };
  const link = (pin: PackPin) =>
    linkAssetProvider({
      pin,
      id: operation,
      params: (raw) => parse(raw, true),
      prepared(raw): Recipe {
        const v = validatePreparedAsset(raw);
        if (
          v.provider !== operation ||
          v.outputType !== kind ||
          v.recipeVersion !== 1 ||
          v.packageDigest !== pin.digest ||
          !("settings" in v)
        )
          throw new ContractFault("InvalidAsset", "/transit/recipe", "Wrong fixture or version");
        return { ...v, settings: parse(v.settings) };
      },
      create(): Provider<GalleryValues, Recipe, BuiltAsset> {
        return {
          prepare(input, c) {
            return span<Recipe>(c, "prepare", async () => {
              if (input.outputType !== undefined && input.outputType !== kind)
                return { kind: "Unknown", reason: "Unsupported" };
              if (input.budget.work < 1 || input.budget.bytes < 1024)
                return { kind: "Unknown", reason: "BudgetExceeded" };
              const settings = input.params,
                construction = survey(settings).describe(id, spec.kg);
              const value = await sealAssetRecipe({
                provider: operation,
                outputType: kind,
                recipeVersion: 1,
                packageDigest: pin.digest,
                settings,
                construction,
                catalog: input.catalog,
                dependencyFingerprint: input.dependencyFingerprint,
              });
              if (new TextEncoder().encode(canonicalAssetRecipe(value)).length > input.budget.bytes)
                return { kind: "Unknown", reason: "BudgetExceeded" };
              return { kind: "Witness", value };
            });
          },
          build({ prepared, level, budget }, c) {
            return span<BuiltAsset>(c, "build", async () => {
              if (level !== 0 && level !== 1 && level !== 2)
                return { kind: "Unknown", reason: "Unsupported" };
              const { digest, ...data } = prepared,
                work = survey(data.settings),
                actual = work.describe(id, spec.kg);
              // Check authentic replay *and* the regenerated physical evidence;
              // a caller can otherwise reseal a recipe with invented port data.
              if (
                (await hashAssetRecipe(data)) !== digest ||
                canonicalAssetRecipe(actual) !== canonicalAssetRecipe(data.construction)
              )
                throw new ContractFault(
                  "InvalidAsset",
                  "/transit/recipe",
                  "Inconsistent construction",
                );
              const cost = actual.lods[level];
              if (
                !cost ||
                budget.work < 2 ||
                budget.triangles < cost.maxTriangles ||
                budget.bytes < cost.maxBytes
              )
                return { kind: "Unknown", reason: "BudgetExceeded" };
              return {
                kind: "Witness",
                value: {
                  schemaVersion: 1,
                  level,
                  recipe: digest,
                  geometry: work.meshes(level, c.signal),
                },
              };
            });
          },
        };
      },
    });
  const symbols: SymbolDefinition[] = [
    { id: kind, kind: "type", label: name },
    { id: operation, kind: "provider", label: "Build " + name, outputs: [kind] },
  ];
  const lod: GalleryField = {
    key: "lod",
    kind: "select",
    label: "Geometry detail",
    group: "Representation",
    options: ["near", "mid", "far"].map((value) => ({ label: value, value })),
  };
  function card(manifest: { namespace: string; version: string }): GalleryBuilder {
    return {
      id,
      name,
      category,
      description,
      tags: ["transit", category.toLowerCase(), ...id.split("-")],
      fields: [lod, ...fields],
      presetSheet: { url: spec.sheet, columns: 2, aspect: 460 / 360 },
      presets: spec.presets.map(([name, description, p]) => ({
        name,
        description,
        values: { ...parse(p, true), lod: "near" },
      })),
      async build({ lod, ...params }) {
        if (lod !== "near" && lod !== "mid" && lod !== "far")
          throw RangeError("Unsupported transit detail");
        const p = parse(params),
          level = lod === "near" ? 0 : lod === "mid" ? 1 : 2;
        const { buildGalleryProvider, galleryArticulation } = await import(
          "@scenurgy/asset-sdk/gallery-provider"
        );
        let stock: AssetConstruction | undefined;
        const model = await buildGalleryProvider(
          manifest,
          link,
          p,
          level,
          0,
          palette(p),
          undefined,
          undefined,
          spec.preview
            ? (verified) => {
                stock = verified;
              }
            : undefined,
        );
        if (!spec.preview || !stock) return model;
        // Keep motion roots worker-local. Only real owners at this LOD leave the worker.
        const { joints, ...lighting } = spec.preview(p, stock, level);
        const projected = { ...model, ...lighting };
        if (!joints) return projected;
        const motion = galleryArticulation(joints);
        motion.capture(stock);
        return motion.publish(projected);
      },
    };
  }
  /** Build a requested native survey for a trusted static host using the same
   * analytical plan, checked controls and material slots as the pinned SDK operation.
   * No gallery, WebGL object or second procedural algorithm participates. */
  const native = {
    namespace,
    supportContract: key("port.bearing"),
    buildNative(edits: GalleryValues, level: 1 | 2, signal?: AbortSignal) {
      const settings = parse(edits, true),
        work = survey(settings);
      return {
        construction: work.describe(id, spec.kg),
        geometry: work.meshes(level, signal ?? inert.signal),
        palette: palette(settings),
      };
    },
  } as const;
  return { id, native, symbols, link, card };
}
