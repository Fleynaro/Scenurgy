import { paveFrontage, verifyFrontage, type SiteFrontage } from "./frontage";
import type { GeometryBatch, OpticalSurface, SurfaceSlot } from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import type { SiteHorizontalDatum, SiteStockRecipe } from "./stock";
import type { SiteProviderPack } from "../../specialists/site/installation";
import type { SiteItem, SiteStyle } from "../../site/model";
import type { SiteParcel } from "../../site/parcel";
import { sitePalette } from "./palette";
import { enrolledGroundSurvey } from "./native-ground";
import { emitWalkApproach, type DryLandingProfile } from "./dry-landing";
import type { SiteGeometry, SiteMaterial, SitePoint, Stock } from "./stream";

/** Only existing non-emissive surface families are opt-in projections.
 * Water and light have renderer-wide behavior and need their own adapters. */
type NativeDrawFamily = Exclude<SiteMaterial, "water" | "light">;
const nativeDrawFamilies = new Set<SiteMaterial>([
  "earth",
  "stone",
  "wood",
  "roof",
  "leaf",
  "cloth",
  "metal",
  "glass",
]);

/** One independent native survey. No asset is scaled to fill a painted region.
 * Batches use SDK winding, X/Y-up/Z metres and the common site-facing +Z. */
export interface SiteFabrication {
  /** Native batches at exactly one resident LOD. */
  readonly geometry: readonly GeometryBatch[];
  /** Exact native slot declarations for a participating offer. Never serialized. */
  readonly slots?: () => Iterable<SurfaceSlot>;
  /** Physical finish by local batch ID. Optical glass must stay distinct from solids. */
  readonly substances: Readonly<Record<string, string>>;
  /** Exact ordered swatches from the supplying package, keyed by its appearance IDs. */
  readonly palette: Readonly<Record<string, { readonly rgb: number }>>;
  /** Namespace and separator preceding a batch ID in that palette. */
  readonly finishPrefix: string;
  /** Optional explicit appearance per batch; native draw IDs are not material IDs. */
  readonly appearances?: Readonly<Record<string, string>>;
  /** Native substrate namespace when the SDK uses qualified substance.* symbols. */
  readonly substancePrefix?: string;
  /** Provider-owned Site rendering for complete, qualified SDK substrates.
   * When supplied, every emitted slot must have an entry. Appearance, opacity
   * and contact still come from the exact native inventory, never this map. */
  readonly substrateFamilies?: Readonly<Record<string, NativeDrawFamily>>;
  /** Parts whose native construction independently assigns a rigid collider. */
  readonly solidParts?: ReadonlySet<string>;
  /** Registration of the native datum relative to the level parcel centre. */
  readonly offset?: SitePoint;
}

/** Each independent supplier owns the geometry, its applicability and its probes.
 * The joint solver, not the supplier, chooses the role and its placement. */
export interface SiteAssetOffer {
  /** Pack-local stable concrete type suffix. */
  readonly name: string;
  /** Opt into independent terminal slot measurement, with a pinned substrate vocabulary. */
  readonly slotNamespace?: string;
  /** Public short form for editor, inspector and Director discovery. */
  readonly label: string;
  /** Fully qualified capabilities that may also be requested as unary uses. */
  readonly services: readonly string[];
  /** Technical capability required in the verified placement region. */
  readonly requiresTechnology?: string;
  readonly horizontalDatum?: SiteHorizontalDatum;
  /** Existing concrete supertypes that this more specific family implements. */
  readonly parents?: readonly string[];
  /** Clear, graded area. Never inferred from a gallery camera or bounding sphere. */
  readonly parcel: SiteParcel;
  /** Default and maximum independent floor controls. Single-deck stock omits them. */
  readonly floors?: number;
  readonly maxFloors?: number;
  /** Explicit local threshold or landing measured independently at both distances. */
  readonly frontage?: SiteFrontage | undefined;
  /** Ground-bound stock can reserve a clear approach without claiming a doorway. */
  readonly useApproach?: boolean;
  /** Explicit physical dry entry, reserved inside this offer's verified parcel.
   * Cannot be combined with another geometry protocol for the same threshold. */
  readonly walkApproach?: DryLandingProfile;
  /** A load-bearing interface such as a rail bed or parking apron, charged
   * to the same owner and verified with the same independently measured mesh. */
  readonly support?: (frame: Stock) => void;
  /** Build a single tier using the pack's own numerical algorithms.
   * The final values are the allotted pad in metres, not scale
   * factors. A builder may size an unspecified subassembly to fit. */
  readonly survey: (
    style: SiteStyle,
    floors: number,
    seed: number,
    level: 1 | 2,
    widthMetres: number,
    depthMetres: number,
  ) => SiteFabrication;
  /** Independent indexed readback of required ground contacts and feature names. */
  readonly inspect: (item: SiteItem, geometry: SiteGeometry) => boolean;
}

/** @param name - Supplied physical substrate, not a guessed appearance from RGB.
 * @returns The site renderer's bounded PBR family. Building and transport providers
 * keep unique surface-slot IDs despite coalescing compatible materials in a draw. */
function finish(name: string): SiteMaterial {
  switch (name.toLowerCase()) {
    case "glass":
    case "glazing":
      return "glass";
    case "brass":
    case "steel":
    case "alloy":
    case "aluminium":
    case "iron":
    case "copper":
    case "metal":
      return "metal";
    case "timber":
    case "wood":
    case "weatheredstock":
      return "wood";
    case "vinyl":
    case "paper":
    case "fabric":
    case "textile":
    case "straw":
    case "cotton":
    case "hemp":
    case "fibre":
    case "cord":
    case "leather":
      return "cloth";
    case "diffuser":
    case "lens":
      return "light";
    case "ceramic":
    case "porcelain":
      return "roof";
    case "water":
      return "water";
    case "foliage":
    case "petal":
    case "pollen":
      return "leaf";
    case "soil":
    case "loam":
    case "elastomer":
    case "carbon":
    case "sealant":
    case "oxide":
    case "rubber":
    case "polymer":
    case "composite":
      return "earth";
    case "brick":
    case "mortar":
    case "coating":
    case "enamel":
    case "plaster":
    case "concrete":
    case "stone":
    case "mineral":
      return "stone";
    default:
      throw Error("Unsupported site substrate: " + name);
  }
}

/** @param stream - Packed XYZ triples. @param index - Global vertex, not scalar offset.
 * @returns A checked triple, before the site's rotation and translation. */
function point(stream: Float32Array, index: number): SitePoint {
  const x = stream[3 * index],
    y = stream[3 * index + 1],
    z = stream[3 * index + 2];
  if (x === undefined || y === undefined || z === undefined || !Number.isFinite(x + y + z))
    throw RangeError("Unmeasured site asset vertex");
  return [x, y, z];
}

/** @param kind - The last admissible tag, checked at runtime too. The SDK's
 * static union does not validate a JavaScript supplier's returned value. */
function requireOpaque(kind: unknown) {
  if (kind !== "opaque") throw Error("Unknown native optical policy");
}

/** @param result - Native inventory from the exact assembly, not from the worker.
 * @param namespace - This offer's declared substrate vocabulary.
 * @returns A transient lookup for one survey; no LOD or buffer escapes it. */
function nativeSlots(result: SiteFabrication, namespace: string) {
  if (!result.slots) throw Error("Missing native slot inventory");
  const prefix = result.substancePrefix ?? namespace + ":";
  if (!prefix.startsWith(namespace + ":")) throw Error("Wrong native substrate vocabulary");
  const table = new Map<string, SurfaceSlot>();
  for (const surface of result.slots()) {
    // Same upper bound as a complete SDK construction, even if a broken
    // provider streams unused slots forever.
    if (table.size >= 8192 || table.has(surface.id)) throw Error("Invalid native slot inventory");
    parseLocalId(surface.id, "/site/slot");
    parseLocalId(surface.part, "/site/part");
    parseSymbol(surface.appearance, "/site/appearance");
    parseSymbol(surface.substance, "/site/substance");
    const policy = surface.optical;
    if (policy.kind === "transmissive") {
      const t = policy.transmittance;
      if (!Number.isFinite(t) || t < 0 || t > 1) throw Error("Invalid optical transmission");
    } else if (policy.kind === "ignored") parseSymbol(policy.reason, "/site/reason");
    else requireOpaque(policy.kind);
    table.set(surface.id, surface);
  }
  return (slot: string, id: string, substance: string): SurfaceSlot => {
    const surface = table.get(slot);
    if (
      !surface ||
      surface.appearance !== (result.appearances?.[id] ?? result.finishPrefix + id) ||
      surface.substance !== prefix + substance
    )
      throw Error("Unverified native slot");
    return surface;
  };
}

/** @param result - A trusted enrolled realization, never Director data.
 * @param namespace - Its exact native inventory namespace.
 * @returns Bounded pack declarations keyed by full SDK substance, not batch or paint.
 * Existing suppliers opt in by versioning their recipe; no old mapping changes. */
function nativeFamilies(result: SiteFabrication, namespace: string | undefined) {
  const rows = result.substrateFamilies;
  if (!rows) return;
  if (!namespace || !result.slots || !result.solidParts)
    throw Error("Native Site finish projection requires explicit slots and contact");
  const prefix = result.substancePrefix ?? namespace + ":";
  const table = new Map<string, NativeDrawFamily>();
  for (const [substance, family] of Object.entries(rows)) {
    if (table.size >= 64 || !substance.startsWith(prefix) || !nativeDrawFamilies.has(family))
      throw Error("Invalid native Site finish projection");
    parseSymbol(substance, "/site/projectedSubstance");
    table.set(substance, family);
  }
  return table;
}

/** @param frame - Orientation, owner, measured envelope and bounded mesh stream.
 * @param slotNamespace - Independently enrolled slot provider, if any.
 * @param result - Native SDK batches, already in metres at their physical datum.
 * Each triangle is charged to the existing site budget, including when paginating.
 * No vertex or feature can silently migrate to another owner, slot or material. */
export function projectSiteAsset(
  frame: Stock,
  result: SiteFabrication,
  slotNamespace?: string,
): void {
  if (!!slotNamespace !== !!result.slots) throw Error("Incomplete native slot enrollment");
  const families = nativeFamilies(result, slotNamespace);
  const resolve =
    (frame.mesh.observeSlots || result.substancePrefix || families) && slotNamespace
      ? nativeSlots(result, slotNamespace)
      : undefined;
  const origin = result.offset ? frame.child(result.offset) : frame;
  for (const batch of result.geometry) {
    const { id, positions, normals, indices, surfaces } = batch;
    const swatch = result.palette[result.appearances?.[id] ?? result.finishPrefix + id],
      substance = result.substances[id];
    if (
      !swatch ||
      !substance ||
      !Number.isInteger(swatch.rgb) ||
      swatch.rgb < 0 ||
      swatch.rgb > 0xffffff ||
      batch.skin ||
      batch.colors ||
      !indices.length ||
      positions.length !== normals.length ||
      positions.length % 3
    )
      throw Error("Unsupported native surface binding");
    // Preserve the historical one-family-per-batch path without resolving
    // extra slots when there is no new pack-declared projection.
    const historical = families ? undefined : finish(substance);
    let cursor = 0;
    const vertex = (i: number) => {
      const index = indices[i];
      if (index === undefined) throw RangeError("Missing native triangle");
      return index;
    };
    const normal = (index: number): SitePoint => {
      // Directions do not receive the World translation. The site frame is a
      // rotation only, so no inverse scale or renormalization is required.
      const [x, y, z] = point(normals, index);
      return [x * frame.cos + z * frame.sin, y, -x * frame.sin + z * frame.cos];
    };
    for (const { firstIndex, indexCount, slot } of surfaces) {
      const end = firstIndex + indexCount;
      if (
        !slot ||
        firstIndex !== cursor ||
        !Number.isSafeInteger(indexCount) ||
        indexCount <= 0 ||
        indexCount % 3 ||
        end > indices.length
      )
        throw Error("Broken native slot partition");
      const surface = resolve?.(slot, id, substance),
        optical: OpticalSurface | undefined = surface?.optical,
        solid = surface && result.solidParts?.has(surface.part),
        family = surface && families?.get(surface.substance);
      if (families && (!family || (family === "glass") !== (optical?.kind === "transmissive")))
        throw Error("Missing or incompatible native Site finish");
      const material = family ?? historical;
      if (!material) throw Error("Unbound native Site finish");
      while (cursor < end) {
        const a = vertex(cursor),
          b = vertex(cursor + 1),
          c = vertex(cursor + 2);
        frame.mesh.face(
          frame.owner,
          slot,
          material,
          swatch.rgb,
          [
            origin.point(point(positions, a)),
            origin.point(point(positions, b)),
            origin.point(point(positions, c)),
          ],
          [normal(a), normal(b), normal(c)],
          undefined,
          undefined,
          optical,
          solid,
        );
        cursor += 3;
      }
    }
    if (cursor !== indices.length) throw Error("Unattributed native triangles");
  }
}

// A received descriptor, copied version or independently supplied constructor
// cannot silently opt out of per-owner fabrication. The exact registered
// build and readback pair must survive linking in this JavaScript realm.
const rigid = new WeakMap<SiteStockRecipe["build"], SiteStockRecipe["verify"]>();

const openings = new WeakMap<SiteStockRecipe["build"], SiteFrontage>();

/** @param recipe - Exact already linked pure exterior.
 * @returns The same feature selector used to pave and validate the native mouth.
 * An installer label or complete copied list of slot names is not a doorway. */
export function rigidOpening(recipe: SiteStockRecipe | undefined) {
  return recipe && rigidExterior(recipe) ? openings.get(recipe.build) : undefined;
}

const fixture = new WeakMap<
  SiteStockRecipe["build"],
  {
    readonly inspect: SiteStockRecipe["verify"];
    readonly native: NonNullable<ReturnType<typeof enrolledGroundSurvey>>;
  }
>();

/** @param recipe - Locally linked stock, looked up by the current trusted host.
 * @returns The native ground probe only for the unchanged enrolled constructor pair.
 * This is read-only and adds no terrain-placement or provider grants. */
export function nativeGroundFixture(recipe: SiteStockRecipe) {
  const reader = fixture.get(recipe.build);
  return reader && reader.inspect === recipe.verify ? reader.native : undefined;
}

/** @param recipe - Locally linked implementation, never wire metadata.
 * @returns True for a native exterior built purely in local space from its
 * style, floor count, physical dimensions and variant seed. */
export function rigidExterior(recipe: SiteStockRecipe): boolean {
  return !!recipe.verify && rigid.get(recipe.build) === recipe.verify;
}

/** @param namespace - Separate site symbols, not the gallery's historical catalog.
 * @param version - Immutable physical implementation and vocabulary edition.
 * @param capabilities - Pack-local abstract roles and possible uses.
 * @param offers - Independent concrete suppliers. New families need registration
 * here, never new branches in the semantic coordinator, player, or worker.
 * @param instances - Provider promises its inspection depends only on
 * the measured local mesh, style, floors, dimensions and owner consistency,
 * never on the spelling of an address or its World pose. An arbitrary support
 * callback sees the frame and therefore cannot receive this authorization.
 * @returns A site package with lookup metadata and local executable bindings. */
export function siteAssetPack(
  namespace: string,
  version: string,
  capabilities: Readonly<Record<string, string>>,
  offers: readonly SiteAssetOffer[],
  instances?: "rigid-exterior/v1",
): SiteProviderPack {
  const prefix = namespace + ":";
  const symbols: SymbolDefinition[] = [];
  const uses = Object.entries(capabilities).map(([name, label]) => {
    const type = prefix + name,
      operation = prefix + "use." + name;
    symbols.push(
      { id: type, label, kind: "type" },
      {
        id: operation,
        kind: "operation",
        label: "Require " + label,
        signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
      },
    );
    return { type, operation };
  });
  const recipes: SiteProviderPack["recipes"] = offers.map((offer) => {
    const { name, label, services, parcel, inspect, survey } = offer;
    if (offer.walkApproach && (!offer.slotNamespace || offer.frontage || offer.support))
      throw Error("Walk approach cannot replace a different frontage");
    const type = prefix + name,
      provider = prefix + "build." + name;
    symbols.push(
      { id: type, label, kind: "type", parents: [...services, ...(offer.parents ?? [])] },
      { id: provider, label: "Build " + label, kind: "provider", outputs: [type] },
    );
    return {
      form: type,
      type,
      provider,
      version,
      services,
      parcel,
      width: 1,
      depth: 1,
      floors: offer.floors ?? 1,
      maxFloors: offer.maxFloors ?? 1,
      water: false,
      entrance: !!(offer.frontage || offer.walkApproach),
      useApproach: offer.useApproach ?? false,
      ...(offer.requiresTechnology !== undefined && {
        requiresTechnology: offer.requiresTechnology,
      }),
      ...(offer.horizontalDatum && { horizontalDatum: offer.horizontalDatum }),
      ...(offer.walkApproach && {
        walkApproach: offer.walkApproach,
        verifySlots: "native/v1" as const,
      }),
      build(frame, item, width, depth, seed, access) {
        // The whole-site tiers use the native middle and distant meshes. LOD0
        // with fine interiors remains independently resident in the native pack.
        const native = survey(item.style, item.floors, seed, frame.fine ? 1 : 2, width, depth);
        if (access && offer.frontage)
          paveFrontage(frame, native, offer.frontage, depth / item.depth, depth, offer.support);
        else offer.support?.(frame);
        if (access && offer.walkApproach) emitWalkApproach(frame, depth, offer.walkApproach);
        projectSiteAsset(frame, native, offer.slotNamespace);
      },
      verify(item, mesh) {
        const { min, max } = mesh.bounds;
        const halfWidth = (item.width * mesh.coverage.cellSize) / 2;
        const halfDepth = (item.depth * mesh.coverage.cellSize) / 2;
        // The entire built projection must stand on the graded pad. Do not
        // let an ungraded spill cell become an implicit structural support.
        return (
          mesh.owners.length === 1 &&
          mesh.owners[0]?.id === item.id &&
          -min[0] <= halfWidth &&
          max[0] <= halfWidth &&
          -min[2] <= halfDepth &&
          max[2] <= halfDepth &&
          max[1] > 0 &&
          max[1] <= 256 &&
          (!offer.frontage || verifyFrontage(mesh, offer.frontage, 2 * halfDepth)) &&
          inspect(item, mesh)
        );
      },
    };
  });
  if (instances)
    for (const [i, recipe] of recipes.entries()) {
      const offer = offers[i];
      if (offer && !offer.support && !offer.slotNamespace) {
        rigid.set(recipe.build, recipe.verify);
        if (offer.frontage) openings.set(recipe.build, offer.frontage);
      }
    }
  for (const [i, recipe] of recipes.entries()) {
    const offer = offers[i];
    const native =
      offer &&
      !offer.frontage &&
      !offer.support &&
      !offer.walkApproach &&
      enrolledGroundSurvey(offer.survey);
    if (recipe.horizontalDatum && !native)
      throw Error("Horizontal Site datum needs its exact native survey");
    if (native) fixture.set(recipe.build, { inspect: recipe.verify, native });
  }
  return { namespace, version, symbols, uses, recipes };
}

export { sitePalette };
