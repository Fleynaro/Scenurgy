import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import {
  checkedGalleryValues,
  galleryEmitterBanks,
  hashAssetRecipe,
  linkAssetProvider,
  sealAssetRecipe,
  validatePreparedAsset,
  canonicalAssetRecipe,
  type AssetConstruction,
  type BuildRequest,
  type BuiltAsset,
  type GalleryBuilder,
  type GalleryField,
  type GalleryGeometryQuality as Tier,
  type GalleryModel,
  type GalleryValues,
  type PreparedAsset,
  type Provider,
  type ProviderControl,
  type ProviderInput,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault, type PackPin, type SymbolDefinition } from "@scenurgy/contracts";
import { Assembly } from "./assembly";
import { key } from "./frame";
import { type Dials, type Values } from "./inputs";
import { palette } from "./surface";

/** This synchronous projection runs inside the consuming host's bounded job. */
const inert = new AbortController();

/** An installed class owns only its decisions about parts, never mutable job state. */
interface Design<D extends Dials> {
  /** Editor specification. */ readonly controls: D;
  /** @param work - This job's analytic model. @param p - Admitted assignments.
   * Only materialization can turn these records into transferable buffers. */
  compose(work: Assembly, p: Values<D>): void;
  /** Optional interactive projection of existing checked construction. */
  joints?(p: Values<D>, stock: AssetConstruction): readonly GalleryJoint[];
  practicals?(
    p: Values<D>,
    stock: AssetConstruction,
    level: number,
  ): Pick<GalleryModel, "stage" | "lightControls" | "emissionControls">;
}
/** @param p - Installed strip pigment and initial brightness.
 * @param stock - Sealed construction, with each strip attached to its own assembly.
 * @param level - Requested draw, not the maximum analytical inventory.
 * @param label - Actual function of the lit feature.
 * @returns One continuous circuit per physical support. Both faces of a sign
 * and both cuffs on a stand travel together; mounts never become emitters.
 * Builders opt in explicitly. Decorative light-painted parts elsewhere do not. */
export function markingCircuits(
  p: { readonly light: number; readonly emission: number },
  stock: AssetConstruction,
  level: number,
  label: string,
): Pick<GalleryModel, "emissionControls"> {
  if (!p.light) return {};
  const visible = new Set(stock.lods[level]?.exactParts);
  const material = key("finish.light");
  const lit = new Set(stock.slots.filter((s) => s.appearance === material).map((s) => s.part));
  const groups = new Map<string, string[]>();
  for (const { id, parent } of stock.parts) {
    if (!parent || !lit.has(id) || !visible.has(id)) continue;
    const group = groups.get(parent) ?? [];
    group.push(id);
    groups.set(parent, group);
  }
  const emissionControls = [...groups].flatMap(([owner, parts]) =>
    galleryEmitterBanks({
      path: [owner],
      label,
      material,
      parts,
      emission: p.emission,
      standbyEmission: 0.8,
    }),
  );
  return emissionControls.length ? { emissionControls } : {};
}

interface Entry {
  /** Semantic capability and its sole installed output. */ readonly operation: ReturnType<
    typeof key
  >;
  readonly kind: ReturnType<typeof key>;
  /** Public card key. */ readonly id: string;
  /** Design weight used for required support estimates, not certification. */ readonly kg: number;
  /** @param p - Checked input. @returns Requested geometry plan. */ plan(
    p: GalleryValues,
  ): Assembly;
  /** @param raw - Untrusted assignment. @param exact - Never fill missing settings on restore. */ parse(
    raw: unknown,
    exact: boolean,
  ): GalleryValues;
}
/** Full saved values are independent of the currently selected render level. */
type RecordV1 = PreparedAsset & { readonly settings: GalleryValues };
/** @param item - Immutable operation. @param raw - Durable record. Validate
 * every saved control, even those hidden behind an optional component. */
function unpack(item: Entry, raw: PreparedAsset): RecordV1 {
  const r = validatePreparedAsset(raw);
  if (
    r.provider !== item.operation ||
    r.outputType !== item.kind ||
    r.recipeVersion !== 1 ||
    !("settings" in r)
  )
    throw new ContractFault("InvalidAsset", "/streetscape", "Unexpected street recipe");
  return { ...r, settings: item.parse(r.settings, true) };
}
/** @param control - Optional host telemetry. @param phase - Stable span key.
 * @param task - Bounded worker operation. Observe aggregate outcomes only;
 * a broken diagnostic adapter must not prevent the asset from being built. */
async function observe<T>(
  control: ProviderControl,
  phase: string,
  task: () => Promise<ProviderResult<T>>,
) {
  let span;
  try {
    span = control.observe?.(phase);
  } catch {
    /* Optional adapter. */
  }
  let status: "ok" | "cancelled" | "error" = "error",
    reason = "Invalid";
  try {
    control.signal.throwIfAborted();
    const result = await task();
    control.signal.throwIfAborted();
    status = "ok";
    reason = result.kind === "Unknown" ? result.reason : result.kind;
    return result;
  } finally {
    try {
      span?.finish(control.signal.aborted ? "cancelled" : status, reason);
    } catch {
      /* Telemetry is non-authoritative. */
    }
  }
}
/** Versioned SDK adapter shared by the trusted gallery and pack installation. */
class StreetOperation implements Provider<GalleryValues, RecordV1, BuiltAsset> {
  /** @param e - Typed operation descriptor. @param pin - Host's installed artifact. */
  constructor(
    private readonly e: Entry,
    private readonly pin: PackPin,
    private readonly onTier?: (tier: Tier) => void,
  ) {}
  /** @param input - Validated sparse request. @param control - Current worker.
   * @returns Sealed analytical construction. No LOD mesh is prepared speculatively. */
  prepare(input: ProviderInput<GalleryValues>, control: ProviderControl) {
    return observe<RecordV1>(control, "streetscape.prepare", async () => {
      if (input.outputType !== undefined && input.outputType !== this.e.kind)
        return { kind: "Unknown", reason: "Unsupported" };
      if (input.budget.work < 1 || input.budget.bytes < 1024)
        return { kind: "Unknown", reason: "BudgetExceeded" };
      const settings = input.params,
        construction = this.e.plan(settings).describe(this.e.id, this.e.kg, false, !!this.onTier);
      const value = await sealAssetRecipe({
        provider: this.e.operation,
        outputType: this.e.kind,
        settings,
        construction,
        recipeVersion: 1,
        packageDigest: this.pin.digest,
        dependencyFingerprint: input.dependencyFingerprint,
        catalog: input.catalog,
      });
      if (new TextEncoder().encode(canonicalAssetRecipe(value)).length > input.budget.bytes)
        return { kind: "Unknown", reason: "BudgetExceeded" };
      return { kind: "Witness", value };
    });
  }
  /** @param request - Pinned recipe and requested resident representation.
   * @param control - Cancellation/diagnostics. @returns Owned mesh buffers
   * only if replayed construction actually matches the authenticated input. */
  build(request: BuildRequest<RecordV1>, control: ProviderControl) {
    return observe<BuiltAsset>(control, "streetscape.build", async () => {
      const { budget, level } = request;
      if (level !== 0 && level !== 1 && level !== 2)
        return { kind: "Unknown", reason: "Unsupported" };
      const { digest, ...record } = request.prepared;
      const allowance = record.construction.lods[level];
      if (
        !allowance ||
        budget.work < 2 ||
        budget.triangles < allowance.maxTriangles ||
        budget.bytes < allowance.maxBytes
      )
        return { kind: "Unknown", reason: "BudgetExceeded" };
      const work = this.e.plan(record.settings);
      // Hash the replayed plan rather than trusting a recomputed digest attached
      // to an inconsistent but structurally valid saved list of visible members.
      if (
        record.packageDigest !== this.pin.digest ||
        (await hashAssetRecipe(record)) !== digest ||
        canonicalAssetRecipe(record.construction) !==
          canonicalAssetRecipe(work.describe(this.e.id, this.e.kg, false, !!this.onTier))
      )
        throw new ContractFault("InvalidAsset", "/streetscape", "Street recipe changed");
      const tier =
        this.onTier && level === 0 ? work.admit(request.geometryQuality ?? "standard") : "standard";
      this.onTier?.(tier);
      return {
        kind: "Witness",
        value: {
          schemaVersion: 1,
          recipe: digest,
          level,
          geometry: work.emit(level, control.signal, tier),
        },
      };
    });
  }
}

/** @param design - One domain's geometric algorithm. @param d - Editor
 * descriptions, mass estimate, and sparse examples. @returns Pack registration
 * plus a gallery card that calls the exact same provider and validation code. */
export function register<D extends Dials>(
  design: Design<D>,
  d: {
    id: string;
    name: string;
    category: string;
    description: string;
    kg: number;
    contact?: GalleryBuilder["contact"];
    sheet?: string | undefined;
    presets: readonly (readonly [string, string, Partial<Values<D>>])[];
  },
) {
  const { id, name, description, category, kg, presets } = d;
  const operation = key("make." + id),
    kind = key("kind." + id);
  const entries = Object.entries(design.controls);
  const fields = entries.map(([k, v]) => v.field(k));
  const defaults = Object.fromEntries(entries.map(([k, v]) => [k, v.initial]));
  function parse(raw: unknown, exact = false) {
    if (
      !raw ||
      typeof raw !== "object" ||
      Array.isArray(raw) ||
      Object.keys(raw).some((k) => !Object.hasOwn(defaults, k))
    )
      throw new ContractFault("InvalidAsset", "/streetscape/" + id, "Unknown street control");
    // Domain inference comes from the same immutable schema passed to the
    // SDK checker; no unchecked values are accepted by the geometry class.
    return checkedGalleryValues({ fields }, exact ? raw : { ...defaults, ...raw }) as Values<D>;
  }
  const entry: Entry = {
    operation,
    kind,
    id,
    kg,
    parse,
    plan(p) {
      const work = new Assembly();
      design.compose(work, parse(p, true));
      return work;
    },
  };
  const connect = (pin: PackPin, onTier?: (tier: Tier) => void) =>
    linkAssetProvider({
      pin,
      id: operation,
      params: (raw) => parse(raw),
      prepared: (r) => unpack(entry, r),
      create: () => new StreetOperation(entry, pin, onTier),
    });
  const link = (pin: PackPin) => connect(pin);
  const symbols: SymbolDefinition[] = [
    { id: kind, kind: "type", label: name },
    { id: operation, kind: "provider", label: "Build " + name, outputs: [kind] },
  ];
  const lod: GalleryField = {
    key: "lod",
    kind: "select",
    label: "Geometry detail",
    group: "Representation",
    options: ["near", "mid", "far"].map((value) => ({ value, label: value })),
  };
  function card(manifest: { namespace: string; version: string }): GalleryBuilder {
    return {
      id,
      name,
      category,
      description,
      ...(d.contact ? { contact: d.contact } : {}),
      tags: ["street", "outdoor", category.toLowerCase(), ...id.split("-")],
      fields: [lod, ...fields],
      ...(d.sheet && { presetSheet: { url: d.sheet, columns: 4, aspect: 44 / 39 } }),
      presets: presets.map(([name, description, p]) => ({
        name,
        description,
        values: { ...parse(p), lod: "near" },
      })),
      geometryQuality: true,
      build: (values) => inspect(values),
      buildGeometry: (values, context) => inspect(values, context.geometryQuality),
    };
    async function inspect({ lod, ...input }: GalleryValues, requested: Tier = "standard") {
      if (lod !== "near" && lod !== "mid" && lod !== "far")
        throw RangeError("Unsupported street detail");
      const level = lod === "near" ? 0 : lod === "mid" ? 1 : 2;
      const p = parse(input, true);
      const { buildGalleryProvider, galleryArticulation } = await import(
        "@scenurgy/asset-sdk/gallery-provider"
      );
      let stock: AssetConstruction | undefined;
      let effective = requested;
      const built = await buildGalleryProvider(
        manifest,
        level === 0
          ? (pin) =>
              connect(pin, (tier) => {
                effective = tier;
              })
          : link,
        p,
        level,
        0,
        palette(p),
        { min: [-48, -48, -48], max: [48, 48, 48] },
        "standard",
        design.joints || design.practicals
          ? (construction) => {
              stock = construction;
            }
          : undefined,
        level === 0 ? requested : undefined,
      );
      const model =
        effective === requested
          ? built
          : { ...built, facts: { ...built.facts, "Geometry (budget limit)": effective } };
      if (!stock) return model;
      const projected = design.practicals
        ? { ...model, ...design.practicals(p, stock, level) }
        : model;
      if (!design.joints) return projected;
      const motion = galleryArticulation(design.joints(p, stock));
      motion.capture(stock);
      return motion.publish(projected);
    }
  }
  /** Build a requested native survey for a trusted static host using the same
   * analytical plan, checked controls and material slots as the pinned SDK operation.
   * No gallery, WebGL object or second procedural algorithm participates. */
  const native = {
    namespace: "streetscape",
    buildNative(edits: GalleryValues, level: 1 | 2, signal?: AbortSignal) {
      const settings = parse(edits),
        work = entry.plan(settings);
      return {
        construction: work.describe(id, d.kg),
        geometry: work.emit(level, signal ?? inert.signal),
        palette: palette(settings),
      };
    },
  } as const;
  // Explicit access to the surveyed native members for an installed host.
  // This returns no preview meshes. A cold profile check needs only the
  // construction and the authored joints; tessellation is requested later.
  const mechanical = {
    operation,
    kind,
    parse,
    survey(parameters: GalleryValues) {
      const settings = parse(parameters, true);
      const work = entry.plan(settings);
      const construction = work.describe(id, kg, true);
      return {
        construction,
        joints: design.joints?.(settings, construction) ?? [],
        materialize: (signal: AbortSignal) => ({
          geometry: work.emit(0, signal),
          palette: palette(settings),
        }),
      };
    },
  };
  return { id, native, link, card, symbols, mechanical };
}
