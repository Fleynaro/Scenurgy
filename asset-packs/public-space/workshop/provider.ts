import type { GalleryFinish, GalleryFixture } from "@scenurgy/asset-sdk/gallery-provider";
import {
  canonicalAssetRecipe,
  checkedGalleryValues,
  hashAssetRecipe,
  linkAssetProvider,
  sealAssetRecipe,
  validatePreparedAsset,
  type BuildRequest,
  type BuiltAsset,
  type GalleryBuilder,
  type GalleryField,
  type GalleryGeometryQuality as Tier,
  type GalleryValues,
  type PreparedAsset,
  type Provider,
  type ProviderControl,
  type ProviderInput,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault, type PackPin, type SymbolDefinition } from "@scenurgy/contracts";
import { finishes, symbol, type Schema, type Spec } from "./controls";
import { Fixture } from "./fixture";
/** This synchronous projection runs inside the consuming host's bounded job. */
const inert = new AbortController();

/** One stateless geometry algorithm. Editor examples never enter the call. */
interface Builder<D extends Schema> extends GalleryFixture<Spec<D>> {
  /** Complete element schema. */ readonly controls: D;
  /** @param fixture - Local assembly. @param spec - Checked controls. */
  compose(fixture: Fixture, spec: Spec<D>): void;
  /** Optional analytical curved stock carried by the same pinned provider. */
  createFixture?(spec: Spec<D>): Fixture;
  /** Optional extended native public-space swatches. */
  palette?(spec: Spec<D>): Readonly<Record<string, GalleryFinish>>;
}
type Saved = PreparedAsset & { settings: GalleryValues };
/** @param control - Host job. @param phase - SDK phase. @param run - Observed job.
 * Diagnostics are optional and may neither alter the output nor swallow cancellation. */
async function checked<T>(
  control: ProviderControl,
  phase: string,
  run: () => Promise<ProviderResult<T>>,
) {
  let span;
  try {
    span = control.observe?.("public-space." + phase);
  } catch {
    /* No observer. */
  }
  let status: "ok" | "error" = "error";
  try {
    control.signal.throwIfAborted();
    const result = await run();
    control.signal.throwIfAborted();
    status = "ok";
    return result;
  } finally {
    try {
      span?.finish(control.signal.aborted ? "cancelled" : status, phase);
    } catch {
      /* Non-authoritative. */
    }
  }
}
/** @param design - Named builder class. @param meta - Public identity, stock mass and editable examples.
 * @returns Typed registration and a Gallery adapter using the same provider, not a second renderer. */
export function register<D extends Schema>(
  design: Builder<D>,
  meta: {
    id: string;
    name: string;
    description: string;
    category: string;
    kg: number;
    sheet?: string;
    examples: readonly (readonly [string, string, Partial<Spec<D>>])[];
  },
) {
  const { id, name, description, category } = meta,
    kind = symbol("kind." + id),
    op = symbol("make." + id);
  const fields = Object.entries(design.controls).map(([key, control]) => control.field(key));
  const defaults = Object.fromEntries(
    Object.entries(design.controls).map(([key, control]) => [key, control.value]),
  );
  /** @param raw - Request assignment. @param sparse - Defaults only for new requests, never restores. */
  function parse(raw: unknown, sparse = false): Spec<D> {
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw Error("Expected fixture settings");
    return checkedGalleryValues({ fields }, sparse ? { ...defaults, ...raw } : raw) as Spec<D>;
  }
  /** @param settings - Fully specified controls. No LOD choice in the sealed plan. */
  function plan(settings: GalleryValues) {
    const spec = parse(settings);
    const f = design.createFixture?.(spec) ?? new Fixture();
    design.compose(f, spec);
    return f;
  }
  /** @param pin - Verified manifest identity. @param inspection - Optional Models-only geometry preference and measured result.
   * @returns One isolated provider. */
  function constructLink(pin: PackPin, inspection?: { requested: Tier; effective: Tier }) {
    class Operation implements Provider<GalleryValues, Saved, BuiltAsset> {
      /** @param job - Validated request. @param lease - Host budget and cancellation. */
      prepare(job: ProviderInput<GalleryValues>, lease: ProviderControl) {
        return checked<Saved>(lease, "prepare", async () => {
          if (job.outputType !== undefined && job.outputType !== kind)
            return { kind: "Unknown", reason: "Unsupported" };
          if (job.budget.work < 1 || job.budget.bytes < 1024)
            return { kind: "Unknown", reason: "BudgetExceeded" };
          const settings = job.params,
            construction = plan(settings).describe(id, meta.kg, !!inspection);
          const value = await sealAssetRecipe({
            provider: op,
            outputType: kind,
            packageDigest: pin.digest,
            recipeVersion: 1,
            settings,
            construction,
            catalog: job.catalog,
            dependencyFingerprint: job.dependencyFingerprint,
          });
          if (new TextEncoder().encode(canonicalAssetRecipe(value)).length > job.budget.bytes)
            return { kind: "Unknown", reason: "BudgetExceeded" };
          return { kind: "Witness", value };
        });
      }
      /** @param request - Checked envelope. @param lease - Current host.
       * Rebuild the actual plan before trusting a claimed mesh budget. A valid
       * hash over altered evidence is not proof that the evidence is correct. */
      build(request: BuildRequest<Saved>, lease: ProviderControl) {
        return checked<BuiltAsset>(lease, "build", async () => {
          const { level, budget } = request;
          if (level !== 0 && level !== 1 && level !== 2)
            return { kind: "Unknown", reason: "Unsupported" };
          const { digest, ...record } = request.prepared;
          if ((await hashAssetRecipe(record)) !== digest)
            throw new ContractFault("InvalidAsset", "/public-space", "Wrong fixture digest");
          const f = plan(record.settings),
            construction = f.describe(id, meta.kg, !!inspection);
          if (canonicalAssetRecipe(construction) !== canonicalAssetRecipe(record.construction))
            throw new ContractFault(
              "InvalidAsset",
              "/public-space",
              "Inconsistent fixture evidence",
            );
          const l = construction.lods[level];
          if (
            !l ||
            budget.work < 2 ||
            l.maxBytes > budget.bytes ||
            l.maxTriangles > budget.triangles
          )
            return { kind: "Unknown", reason: "BudgetExceeded" };
          const tier =
            inspection && level === 0
              ? f.inspectionTier(inspection.requested, l.maxTriangles)
              : "standard";
          if (inspection) inspection.effective = tier;
          return {
            kind: "Witness",
            value: {
              schemaVersion: 1,
              recipe: digest,
              level,
              geometry: f.build(level, lease.signal, tier),
            },
          };
        });
      }
    }
    return linkAssetProvider({
      pin,
      id: op,
      params: (value) => parse(value, true),
      prepared: (value) => {
        const r = validatePreparedAsset(value);
        if (
          r.provider !== op ||
          r.outputType !== kind ||
          r.packageDigest !== pin.digest ||
          r.recipeVersion !== 1 ||
          !("settings" in r)
        )
          throw new ContractFault("InvalidAsset", "/public-space", "Wrong fixture recipe");
        return { ...r, settings: parse(r.settings) };
      },
      create: () => new Operation(),
    });
  }
  // Only an explicit Models request may bind an inspection lease. The
  // production link and native Site path retain their original ceilings.
  const link = (pin: PackPin) => constructLink(pin);
  const symbols: SymbolDefinition[] = [
    { id: kind, kind: "type", label: name },
    { id: op, kind: "provider", outputs: [kind], label: "Build " + name },
  ];
  const detail: GalleryField = {
    key: "lod",
    kind: "select",
    label: "Geometry detail",
    group: "Representation",
    options: ["near", "mid", "far"].map((value) => ({ value, label: value })),
  };
  /** @param manifest - Installed package. All cards use the SDK's validated preview lease. */
  function card(manifest: { namespace: string; version: string }): GalleryBuilder {
    return {
      id,
      name,
      description,
      category,
      fields: [detail, ...fields],
      tags: ["public", "outdoor", category.toLowerCase(), ...id.split("-")],
      ...(meta.sheet && { presetSheet: { url: meta.sheet, columns: 2, aspect: 1 } }),
      presets: meta.examples.map(([name, description, changes]) => ({
        name,
        description,
        values: { ...parse(changes, true), lod: "near" },
      })),
      geometryQuality: true,
      build: (values) => inspect(values),
      buildGeometry: (values, context) => inspect(values, context.geometryQuality),
    };
    async function inspect({ lod, ...settings }: GalleryValues, requested: Tier = "standard") {
      if (lod !== "near" && lod !== "mid" && lod !== "far") throw Error("Invalid fixture detail");
      const p = parse(settings),
        level = lod === "near" ? 0 : lod === "mid" ? 1 : 2;
      const { buildGalleryFixture } = await import("@scenurgy/asset-sdk/gallery-provider");
      const inspection = { requested, effective: requested };
      const model = await buildGalleryFixture(
        manifest,
        level === 0 && requested !== "standard" ? (pin) => constructLink(pin, inspection) : link,
        p,
        level,
        0,
        design.palette?.(p) ?? finishes(p),
        design,
      );
      const effective = level === 0 ? inspection.effective : "standard";
      return effective === requested
        ? model
        : {
            ...model,
            facts: {
              ...model.facts,
              [level === 0 ? "Geometry (budget limit)" : "Geometry (distance limit)"]: effective,
            },
          };
    }
  }
  /** Build a requested native survey for a trusted static host using the same
   * analytical plan, checked controls and material slots as the pinned SDK operation.
   * No gallery, WebGL object or second procedural algorithm participates. */
  const native = {
    namespace: "public-space",
    buildNative(edits: GalleryValues, level: 0 | 1 | 2, signal?: AbortSignal) {
      const settings = parse(edits, true),
        work = plan(settings);
      return {
        construction: work.describe(id, meta.kg),
        geometry: work.build(level, signal ?? inert.signal),
        palette: design.palette?.(settings) ?? finishes(settings),
      };
    },
  } as const;
  return { id, native, link, card, symbols };
}
