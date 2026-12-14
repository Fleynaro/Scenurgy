import type { GalleryFixture } from "@scenurgy/asset-sdk/gallery-provider";
import {
  checkedGalleryValues,
  canonicalAssetRecipe,
  sealAssetRecipe,
  linkAssetProvider,
  validatePreparedAsset,
  type AssetProviderEdition,
  type GalleryBuilder,
  type GalleryField,
  type GalleryValues,
  type PreparedAsset,
  type BuiltAsset,
  type BuildRequest,
  type ProviderControl,
  type ProviderInput,
  type ProviderResult,
  type Provider,
} from "@scenurgy/asset-sdk";
import { ContractFault, type PackPin, type SymbolDefinition } from "@scenurgy/contracts";
import { Yard } from "./assembly";
import { key, palette, type Schema, type Settings } from "./settings";

/** A single builder family decides all measurements. It receives no scene
 * query, style word, catalog label or example index. */
interface Builder<D extends Schema> extends GalleryFixture<Settings<D>> {
  /** Versioned field schema. */ readonly controls: D;
  /** @param yard - Temporary member list. @param settings - Fully checked assignment.
   * @param articulated - Fit moving visual stock within its swept envelope;
   * never edit the independently sealed, immobile v1 placement. */
  compose(yard: Yard, settings: Settings<D>, articulated: boolean): void;
}
interface Presentation<D extends Schema> {
  /** Installation and bookmark key. */ id: string;
  /** Human-facing label. */ name: string;
  /** Search group. */ category: string;
  /** Scope, including non-goals. */ description: string;
  /** Approximate supported static mass in kg. */ kg: number;
  /** Reproducible Gallery contact sheet. */ sheet: string;
  /** Sparse edits; first is the default. */ examples: readonly (readonly [
    string,
    string,
    Partial<Settings<D>>,
  ])[];
}
/** The resolution of a requested LOD does not enter durable identity. */
type Saved = PreparedAsset & { readonly settings: GalleryValues };
/** @param c - Worker lease. @param phase - Bounded operation key.
 * @param f - Actual work. Shutdown and diagnostic failure must not accidentally
 * turn a cancelled worker job into a publishable witness. */
async function measured<T>(c: ProviderControl, phase: string, f: () => Promise<ProviderResult<T>>) {
  let span;
  try {
    span = c.observe?.("rural-stock." + phase);
  } catch {
    /* Optional observer. */
  }
  let reason = "Invalid",
    ok = false;
  try {
    c.signal.throwIfAborted();
    const r = await f();
    c.signal.throwIfAborted();
    ok = true;
    reason = r.kind === "Unknown" ? r.reason : r.kind;
    return r;
  } finally {
    try {
      span?.finish(c.signal.aborted ? "cancelled" : ok ? "ok" : "error", reason);
    } catch {
      /* Results are authoritative, not logs. */
    }
  }
}
/** @param builder - One stateless family. @param p - Public names, examples
 * and mass approximation. @returns Typed operation plus matching Gallery card. */
export function register<D extends Schema>(builder: Builder<D>, p: Presentation<D>) {
  const { id, name, category, description, kg, examples } = p;
  const provider = key("make." + id),
    outputType = key("kind." + id);
  const controls = Object.entries(builder.controls),
    fields = controls.map(([k, c]) => c.field(k));
  const defaults = Object.fromEntries(controls.map(([k, c]) => [k, c.initial]));
  /** @param input - Untrusted input. @param sparse - Only new provider input
   * may omit controls. Restores and exported Gallery settings must be complete. */
  function parse(input: unknown, sparse = false) {
    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      Object.keys(input).some((k) => !Object.hasOwn(defaults, k))
    )
      throw new ContractFault("InvalidAsset", "/rural-stock/" + id, "Unknown field");
    return checkedGalleryValues(
      { fields },
      sparse ? { ...defaults, ...input } : input,
    ) as Settings<D>;
  }
  /** @param values - Checked field set. @param articulated - Live Models projection.
   * @returns Reproducible part measurements. */
  function measure(values: Settings<D>, articulated = false) {
    const y = new Yard(id);
    builder.compose(y, values, articulated);
    return y;
  }
  /** Stateless after installation. Build authenticates the original seal AND
   * all replayed dimensions, even if an altered manifest was independently rehashed. */
  class RuralProvider implements Provider<Settings<D>, Saved, BuiltAsset> {
    /** @param pin - Host-verified exact edition.
     * @param articulated - Private Models link; not part of a saved recipe. */
    constructor(
      private readonly pin: PackPin,
      private readonly articulated: boolean,
    ) {}
    /** @param i - Prepared context. @param c - Worker control. */
    prepare(i: ProviderInput<Settings<D>>, c: ProviderControl) {
      return measured<Saved>(c, "prepare", async () => {
        if (i.outputType !== undefined && i.outputType !== outputType)
          return { kind: "Unknown", reason: "Unsupported" };
        if (i.budget.work < 1 || i.budget.bytes < 1024)
          return { kind: "Unknown", reason: "BudgetExceeded" };
        const construction = measure(i.params, this.articulated).describe(kg);
        const value = await sealAssetRecipe({
          provider,
          outputType,
          recipeVersion: 1,
          packageDigest: this.pin.digest,
          catalog: i.catalog,
          dependencyFingerprint: i.dependencyFingerprint,
          settings: i.params,
          construction,
        });
        if (new TextEncoder().encode(canonicalAssetRecipe(value)).length > i.budget.bytes)
          return { kind: "Unknown", reason: "BudgetExceeded" };
        return { kind: "Witness", value };
      });
    }
    /** @param request - One recipe and target LOD. @param c - Worker control. */
    build(request: BuildRequest<Saved>, c: ProviderControl) {
      return measured<BuiltAsset>(c, "build", async () => {
        const { level, budget, prepared: r } = request;
        if (level !== 0 && level !== 1 && level !== 2)
          return { kind: "Unknown", reason: "Unsupported" };
        const y = measure(parse(r.settings), this.articulated);
        const restored = await sealAssetRecipe({
          provider,
          outputType,
          recipeVersion: 1,
          packageDigest: this.pin.digest,
          catalog: r.catalog,
          dependencyFingerprint: r.dependencyFingerprint,
          settings: r.settings,
          construction: y.describe(kg),
        });
        if (
          restored.digest !== r.digest ||
          canonicalAssetRecipe(restored) !== canonicalAssetRecipe(r)
        )
          throw new ContractFault(
            "InvalidAsset",
            "/rural-stock",
            "Inconsistent pinned construction",
          );
        const allowance = restored.construction.lods[level];
        if (
          !allowance ||
          budget.work < 2 ||
          budget.triangles < allowance.maxTriangles ||
          budget.bytes < allowance.maxBytes
        )
          return { kind: "Unknown", reason: "BudgetExceeded" };
        return {
          kind: "Witness",
          value: { schemaVersion: 1, recipe: r.digest, level, geometry: y.emit(level, c.signal) },
        };
      });
    }
  }
  const bind = (pin: PackPin, articulated: boolean) =>
    linkAssetProvider({
      id: provider,
      pin,
      params: (raw) => parse(raw, true),
      prepared: (raw) => {
        const r = validatePreparedAsset(raw);
        if (!("settings" in r))
          throw new ContractFault("InvalidAsset", "/rural-stock", "Missing settings");
        return { ...r, settings: parse(r.settings) };
      },
      create: () => new RuralProvider(pin, articulated),
    });
  // Only the Models adapter can request an articulated fit. Keep the public
  // v1 operation and the native placement path on their original survey.
  const link = (pin: PackPin) => bind(pin, false);
  const symbols: SymbolDefinition[] = [
    { id: outputType, kind: "type", label: name },
    { id: provider, kind: "provider", outputs: [outputType], label: "Make " + name },
  ];
  const lod: GalleryField = {
    key: "lod",
    kind: "select",
    group: "Representation",
    label: "Geometry detail",
    options: ["near", "mid", "far"].map((value) => ({ value, label: value })),
  };
  /** @param manifest - Edition loaded by discovery. No world state is touched. */
  function card(manifest: AssetProviderEdition["manifest"]): GalleryBuilder {
    return {
      id,
      name,
      category,
      description,
      fields: [lod, ...fields],
      tags: ["rural", "outdoor", category.toLowerCase(), ...id.split("-")],
      presetSheet: { url: p.sheet, columns: 2, aspect: 4 / 3 },
      presets: examples.map(([name, description, v]) => ({
        name,
        description,
        values: { ...parse(v, true), lod: "near" },
      })),
      async build({ lod, ...raw }) {
        if (lod !== "near" && lod !== "mid" && lod !== "far")
          throw RangeError("Unknown rural detail");
        const level = lod === "near" ? 0 : lod === "mid" ? 1 : 2;
        const settings = parse(raw),
          { buildGalleryFixture } = await import("@scenurgy/asset-sdk/gallery-provider");
        return buildGalleryFixture(
          manifest,
          (pin) => bind(pin, true),
          settings,
          level,
          Number(settings.seed ?? 0),
          palette(settings, level),
          builder,
        );
      },
    };
  }
  /** @param edits - Trusted placement defaults on the builder's own control axes.
   * @param level - Requested middle or far World representation.
   * @returns Real indexed geometry and its unaltered SDK evidence. The Site adapter
   * still verifies bearings, bounds and per-part attribution before publication. */
  function buildNative(edits: GalleryValues, level: 1 | 2) {
    const settings = parse(edits, true);
    const yard = measure(settings);
    return {
      construction: yard.describe(kg),
      geometry: yard.emit(level, new AbortController().signal),
      palette: palette(settings, level),
    };
  }
  return { id, symbols, link, card, buildNative };
}
