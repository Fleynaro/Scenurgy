import type { GalleryFixture } from "@scenurgy/asset-sdk/gallery-provider";
import {
  canonicalAssetRecipe,
  checkedGalleryValues,
  hashAssetRecipe,
  linkAssetProvider,
  sealAssetRecipe,
  validatePreparedAsset,
  type BuiltAsset,
  type GalleryBuilder,
  type GalleryField,
  type GalleryGeometryQuality as Tier,
  type GalleryValues,
  type PreparedAsset,
  type Provider,
  type ProviderControl,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault, type PackPin, type SymbolDefinition } from "@scenurgy/contracts";
import { palette, symbol, type Fields, type Inputs } from "./controls";
import { Fixture } from "./fixture";

/** This synchronous projection runs inside the consuming host's bounded job. */
const inert = new AbortController();

/** Pure construction policy. Instances retain neither buffers nor SDK input. */
interface Builder<F extends Fields> extends GalleryFixture<Inputs<F>> {
  /** Editable primitive descriptors. */ readonly fields: F;
  /** @param fixture - Empty analytic workspace. @param p - Checked settings. */
  compose(fixture: Fixture, p: Inputs<F>): void;
}
/** Display metadata; never passed to an individual shape algorithm. */
interface Card<F extends Fields> {
  /** Stable local capability. */ readonly id: string;
  /** Human title. */ readonly name: string;
  /** Browser section. */ readonly category: string;
  /** Construction summary. */ readonly description: string;
  /** Nominal gameplay mass. */ readonly kg: number;
  /** Sparse named edits, first is the unmodified default. */ readonly examples: readonly (readonly [
    string,
    string,
    Partial<Inputs<F>>,
  ])[];
  /** Four-column local image. */ readonly sheet: string;
}
/** @param operation - Stable operation. @param control - Worker-local hooks.
 * @param task - Bounded phase. @returns Result after cancellation fences.
 * Broken telemetry must neither cause failure nor hide a failed recipe. */
async function run<T>(
  operation: string,
  control: ProviderControl,
  task: () => Promise<ProviderResult<T>>,
) {
  let observation;
  try {
    observation = control.observe?.(operation);
  } catch {
    /* The observer is advisory. */
  }
  let result: ProviderResult<T> | undefined;
  try {
    control.signal.throwIfAborted();
    result = await task();
    control.signal.throwIfAborted();
    return result;
  } finally {
    try {
      observation?.finish(
        control.signal.aborted ? "cancelled" : result ? "ok" : "error",
        result?.kind === "Unknown" ? result.reason : result?.kind,
      );
    } catch {
      /* Keep the original outcome. */
    }
  }
}
const exhausted = { kind: "Unknown", reason: "BudgetExceeded" } as const;
const unsupported = { kind: "Unknown", reason: "Unsupported" } as const;
/** @param model - One physical policy. @param info - Presentation and support
 * data. @returns SDK registration and Models projection sharing codecs,
 * preparation and build. A saved recipe requires every field; only a fresh
 * SDK assignment may inherit defaults. */
export function register<F extends Fields>(model: Builder<F>, info: Card<F>) {
  const { id, name, category, description } = info;
  const provider = symbol("make." + id),
    outputType = symbol("kind." + id);
  const entries = Object.entries(model.fields);
  // Keep each Models section contiguous even when an author declares a
  // fitting beside the dimension that constrains it. Stable sorting leaves
  // the provider's order intact within each section.
  const sections = ["Dimensions", "Profile", "Fittings", "Finish"];
  const fields = entries
    .map(([k, f]) => f.render(k))
    .sort((a, b) => sections.indexOf(a.group ?? "") - sections.indexOf(b.group ?? ""));
  const defaults = Object.fromEntries(entries.map(([k, f]) => [k, f.value]));
  /** @param value - Untrusted settings. @param sparse - Fresh assignment only. */
  function decode(value: unknown, sparse = false) {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      Object.keys(value).some((k) => !Object.hasOwn(defaults, k))
    )
      throw new ContractFault("InvalidAsset", "/utilities/" + id, "Unknown utility parameter");
    // The same indexed schema narrows each member at runtime, including
    // discrete choices, off-grid counts and non-finite dimensions.
    return checkedGalleryValues(
      { fields },
      sparse ? { ...defaults, ...value } : value,
    ) as Inputs<F>;
  }
  /** @param settings - Complete descriptor, including hidden optional settings. */
  function plan(settings: Inputs<F>) {
    const f = new Fixture();
    model.compose(f, settings);
    return f;
  }
  type Sealed = PreparedAsset & { readonly settings: Inputs<F> };
  /** @param pin - Host-verified artifact, not supplied by an editor assignment. */
  function constructLink(pin: PackPin, inspection?: { requested: Tier; effective: Tier }) {
    const create = (): Provider<Inputs<F>, Sealed, BuiltAsset> => ({
      prepare: (input, control) =>
        run<Sealed>("utilities.prepare", control, async () => {
          if (input.outputType !== undefined && input.outputType !== outputType) return unsupported;
          if (input.budget.work < 1 || input.budget.bytes < 1024) return exhausted;
          const settings = input.params,
            construction = plan(settings).describe(id, info.kg, !!inspection);
          const value = await sealAssetRecipe({
            provider,
            outputType,
            recipeVersion: 1,
            settings,
            construction,
            packageDigest: pin.digest,
            catalog: input.catalog,
            dependencyFingerprint: input.dependencyFingerprint,
          });
          if (new TextEncoder().encode(canonicalAssetRecipe(value)).length > input.budget.bytes)
            return exhausted;
          return { kind: "Witness", value };
        }),
      build: ({ level, prepared, budget }, control) =>
        run<BuiltAsset>("utilities.build", control, async () => {
          if (level !== 0 && level !== 1 && level !== 2) return unsupported;
          const { digest, ...raw } = prepared,
            cap = raw.construction.lods[level];
          if (
            !cap ||
            budget.work < 1 ||
            budget.triangles < cap.maxTriangles ||
            budget.bytes < cap.maxBytes
          )
            return exhausted;
          const f = plan(raw.settings);
          // Hash alone cannot detect a self-consistently rehashed invented port.
          // Re-derive every serialized contract from the authenticated parameters.
          if (
            (await hashAssetRecipe(raw)) !== digest ||
            canonicalAssetRecipe(raw.construction) !==
              canonicalAssetRecipe(f.describe(id, info.kg, !!inspection))
          )
            throw new ContractFault("InvalidAsset", "/utilities/recipe", "Construction mismatch");
          const tier =
            inspection && level === 0 ? f.inspectionTier(inspection.requested) : "standard";
          if (inspection) inspection.effective = tier;
          const geometry = f.materialize(level, control.signal, tier);
          return { kind: "Witness", value: { schemaVersion: 1, recipe: digest, level, geometry } };
        }),
    });
    return linkAssetProvider({
      id: provider,
      pin,
      params: (raw) => decode(raw, true),
      prepared: (raw): Sealed => {
        const r = validatePreparedAsset(raw);
        if (
          r.packageDigest !== pin.digest ||
          r.provider !== provider ||
          r.outputType !== outputType ||
          r.recipeVersion !== 1 ||
          !("settings" in r)
        )
          throw new ContractFault(
            "InvalidAsset",
            "/utilities/recipe",
            "Unexpected utility operation or edition",
          );
        return { ...r, settings: decode(r.settings) };
      },
      create,
    });
  }
  const link = (pin: PackPin) => constructLink(pin);
  const symbols: SymbolDefinition[] = [
    { kind: "type", id: outputType, label: name },
    { kind: "provider", id: provider, label: "Build " + name, outputs: [outputType] },
  ];
  /** @param manifest - Exact metadata shared by installed and inspector paths. */
  function card(manifest: { namespace: string; version: string }): GalleryBuilder {
    const modes = ["near", "mid", "far"];
    const lod: GalleryField = {
      key: "lod",
      label: "Geometry detail",
      kind: "select",
      group: "Representation",
      options: modes.map((value) => ({ value, label: value })),
    };
    return {
      id,
      name,
      category,
      description,
      tags: ["outdoor", "utilities", ...id.split("-")],
      fields: [lod, ...fields],
      presetSheet: { url: info.sheet, columns: 4, aspect: 1 },
      presets: info.examples.map(([name, description, edits]) => ({
        name,
        description,
        values: { ...decode(edits, true), lod: "near" },
      })),
      geometryQuality: true,
      build: (values) => inspect(values),
      buildGeometry: (values, context) => inspect(values, context.geometryQuality),
    };
    async function inspect({ lod, ...raw }: GalleryValues, requested: Tier = "standard") {
      const level = typeof lod === "string" ? modes.indexOf(lod) : -1;
      if (level < 0) throw RangeError("Unknown utility detail");
      const settings = decode(raw);
      const { buildGalleryFixture } = await import("@scenurgy/asset-sdk/gallery-provider");
      // One request-scoped link: do not change the public SDK or teach the
      // portal about individual fixture roles. Mid/Far stay authoritative.
      const inspection = { requested, effective: requested };
      const built = await buildGalleryFixture(
        manifest,
        level === 0 ? (pin) => constructLink(pin, inspection) : link,
        settings,
        level,
        0,
        palette(settings),
        model,
      );
      return inspection.effective === requested
        ? built
        : { ...built, facts: { ...built.facts, "Geometry (budget limit)": inspection.effective } };
    }
  }
  /** Build a requested native survey for a trusted static host using the same
   * analytical plan, checked controls and material slots as the pinned SDK operation.
   * No gallery, WebGL object or second procedural algorithm participates. */
  const native = {
    namespace: "utilities",
    buildNative(edits: GalleryValues, level: 1 | 2, signal?: AbortSignal) {
      const settings = decode(edits, true),
        work = plan(settings);
      return {
        construction: work.describe(id, info.kg),
        geometry: work.materialize(level, signal ?? inert.signal),
        palette: palette(settings),
      };
    },
  } as const;
  return { id, native, link, card, symbols };
}
