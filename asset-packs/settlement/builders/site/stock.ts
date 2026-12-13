import { parseLocalId, parseSymbol, type BoundedGraph, type Catalog } from "@scenurgy/contracts";
import type { OpticalSurface } from "@scenurgy/asset-sdk";
import { raisedAssessment, type RaisedSocket } from "../../site/raised-socket";
import type { SiteFloorSocket } from "../../site/socket";
import type { SiteGroundProvider } from "../../site/relief";
import type { RoadSectionProfile } from "../../site/road-profile";
import type { SiteParcel } from "../../site/parcel";
import { standardServices, type ServicePolicy } from "../../semantics/services";
import { AssessmentGap, type SiteSurveySpecialist } from "../../site/assessment";
import { acceptsGraph, topologySize, validGraphLimits } from "../../site/topology";
import type { SiteForm, SiteItem } from "../../site/model";
import { siteBuilder, siteStock, siteType } from "../../semantics/site-stock";
import { siteOptics } from "./optics";
import type { DryLandingProfile } from "./dry-landing";
import { localFlight } from "./flight";
import { sitePalette, type Palette } from "./palette";
import { buildShell, pavedSill } from "./shell";
import { furniture, lamp } from "./joinery";
import { boat, pad, shelter, well } from "./outdoor";
import { cave, rock, tree } from "./vegetation";
import {
  Extent,
  SiteMesh,
  Stock,
  stockSeed,
  noise,
  type SiteBounds,
  type SiteMaterial,
  type SitePoint,
  type SiteGeometry,
} from "./stream";

export type StockObservation = ((
  part: string,
  points: readonly SitePoint[],
  detail: "near" | "far",
  material: SiteMaterial,
  approachOnly?: true,
  optical?: OpticalSurface,
  solid?: boolean,
  flightRole?: string,
) => void) & { readonly slotDetail?: "near" | "far" | "both" };

/** An independent physical observation of a posed owner's actual room
 * geometry without a pavement connection. The unplaced stock envelope
 * and its separately verified door apron are never authored by this read. */
export type SupportDelivery = "without-frontage";

/** @param optics - Local optical receipt or an observation-only pass.
 * @param owner - Authorized identity. @param material - Material batch.
 * @param part - Source surface. @param faces - Fan triangle count.
 * @param optical - Native ray policy. @param solid - Mechanical membership.
 * @returns True only with both supplied. In particular, a stone colour
 * cannot fill in a missing contact declaration on a structural surface. */
export function observedSlot(
  optics: ReturnType<typeof siteOptics> | undefined,
  owner: string,
  material: SiteMaterial,
  part: string,
  faces: number,
  optical?: OpticalSurface,
  solid?: boolean,
) {
  if (
    typeof solid !== "boolean" ||
    !optical ||
    (optical.kind !== "opaque" &&
      optical.kind !== "ignored" &&
      !(
        Object.is(optical.kind, "transmissive") &&
        Number.isFinite(optical.transmittance) &&
        optical.transmittance >= 0 &&
        optical.transmittance <= 1
      ))
  )
    return false;
  optics?.observe(owner, material, part, faces, optical, solid);
  return true;
}

type Shape = (
  s: Stock,
  item: SiteItem,
  width: number,
  depth: number,
  p: Palette,
  seed: number,
  sill?: ReturnType<typeof pavedSill>,
) => void;
/** The catalog owns role selection. Dispatch here only invokes the already selected physical technique. */
const stock: Readonly<Record<SiteForm, Shape>> = {
  house: buildShell,
  hall: buildShell,
  tower: buildShell,
  room: buildShell,
  table: furniture,
  seat: furniture,
  bench: furniture,
  shelf: furniture,
  bed: furniture,
  tent: shelter,
  stall: shelter,
  lamp: (s, item, w, d, p) => {
    lamp(s, p, Math.min(1, Math.min(w, d) * 0.82), item.style.period);
  },
  well: (s, item, w, d, p) => {
    well(s, Math.min(1.48, Math.min(w, d) * 0.4), p, item.style.richness);
  },
  tree: (s, _item, w, d, _p, seed) => {
    tree(
      s,
      Math.min(11, Math.min(w, d) * 2.13),
      Math.min(w, d) * 0.455,
      seed,
      noise(seed, 5, 1) < 0.51,
    );
  },
  rock: (s, _item, w, d, p, seed) => {
    rock(s, w * 0.88, Math.min(w, d) * (0.39 + 0.22 * noise(seed, 13, 3)), d * 0.85, seed, p.stone);
  },
  cave: (s, _item, w, d, _p, seed) => {
    cave(s, w, d, seed);
  },
  pad: (s, _item, w, d, p) => {
    pad(s, w, d, p);
  },
  boat: (s, item, w, d, p) => {
    boat(s, w, d, p, item.style.period);
  },
};
/** Exact native attachment and its rigid bearing part. This does not
 * change horizontal parcel planning or grant a receiver permission. */
export interface SiteHorizontalDatum {
  readonly datum: string;
  readonly contract: string;
  readonly version: 1;
  readonly surface: string;
}

/** Pack-owned implementation of one concrete output. Distinct providers may realize the same type.
 * Frames are in metres with Y up and local +Z facing the approach. */
export interface SiteStockRecipe {
  /** Unique construction key carried in the worker request and retained survey. */
  readonly form: string;
  /** Qualified catalog symbols for eligibility, grant and recipe pinning. */
  readonly provider: string;
  readonly type: string;
  /** Optional explicit authored design pin for this resolver. */
  readonly design?: string;
  /** Exact pack capability that must be available in every occupied cell.
   * Independent of finish, wealth, build performance or a consumer's name. */
  readonly requiresTechnology?: string;
  readonly horizontalDatum?: SiteHorizontalDatum;
  /** Optional, catalog-pinned signature (entity,graph) -> boolean. When
   * present the recipe requires that exact input, and is never an implicit
   * fallback for ordinary clients requesting only its output capability. */
  readonly graphOperation?: string;
  /** Hard (owner, node, profile, width, depth) -> Boolean predicate.
   * No node is independently addressable as a World item. An opted-in
   * native reader must measure the dimensions in both delivered tiers. */
  readonly graphFootprint?: string;
  /** Optional hard (entity, graph) predicate. Its graph must be a strict
   * projection of named edges in this recipe's main graph, never an overlay
   * that silently changes endpoints or authorizes additional geometry. */
  readonly graphSelection?: { readonly operation: string; readonly maxEdges: number };
  /** Local mouth, in metres. Each opted-in native verifier receives this
   * immutable copy; pairing is mandatory even without a semantic measured goal. */
  readonly raisedSocket?: RaisedSocket;
  /** Host-owned (host, dependent, address) -> Boolean hard predicate.
   * The operation, constructor and contact policy all enter the catalog
   * digest; the implementation remains local to the trusted supplier. */
  readonly socketOperation?: string;
  /** Request one exact reserve in the same frame/seed as the body.
   * A surface grant without actual native support must still fail. */
  readonly locateSocket?: (
    item: SiteItem,
    depth: number,
    seed: number,
    address: string,
  ) => SiteFloorSocket | undefined;
  /** Optional pair of operation-local limits. Both are part of the immutable
   * descriptor and catalog hash; omitted means the original eight of each.
   * Neither overrides the common per-owner or per-request byte allowance. */
  readonly graphNodeLimit?: number;
  readonly graphEdgeLimit?: number;
  /** Optional local editing diagnostic for direct graph operands. Neither a
   * grant nor an alternative to the authoritative build and physical proof. */
  readonly graphIssue?: (graph: BoundedGraph) => string | undefined;
  /** Nominal foundation spans, odd cell counts. Physical overhangs are measured separately. */
  readonly width: number;
  readonly depth: number;
  /** A signed provider may own all ground quads strictly inside a complete graded
   * foundation. The exact replacement boundary is the outer row of cell centres. */
  readonly groundJoint?: "replace-graded-pad/v1";
  /** Optional second, independently usable exterior landing opposite the
   * front. The stock verifier must measure a route to both outer rims. */
  readonly approaches?: "opposed/v1";
  /** An opt-in contact vocabulary for measured straight vertical links.
   * The host must prove one such flight per inter-storey aperture. */
  readonly stepsPerStorey?: number;
  /** Optional native room fans: mechanical roles accompany the exact
   * semantic part labels instead of replacing them with stride addresses. */
  readonly stepSlots?: "named-fans/v1";
  /** Plate-backed edition: rectangular SDK floor slots for both ends.
   * A missing value retains the original four-triangle room fans. */
  readonly stepPanelInsetM?: number;
  /** Internal construction capability of the installed stock shell, not a foreign offer flag. */
  readonly pavedSill?: true;
  /** Optional metre-based minimum and selection context, sealed into the installation. */
  readonly parcel?: SiteParcel;
  /** Default and maximum usable storeys. */
  readonly floors: number;
  readonly maxFloors: number;
  /** Wet foundation, mandatory entrance and an approach required only for an active use. */
  readonly water: boolean;
  readonly entrance: boolean;
  readonly useApproach: boolean;
  /** Opt-in owned dry entry at the existing survey's front rim. An actual
   * independent near/far/native receiver must check it before the first write. */
  readonly walkApproach?: DryLandingProfile;
  /** Functional interfaces supplied under this exact catalog. */
  readonly services: readonly string[];
  /** Maximum simultaneous distinct consumers of this owner. Absence adds no numeric bound
   * beyond the independent port, reach, exclusion and support checks. */
  readonly serviceCapacity?: number;
  /** Build the selected representation only, using the stable instance subseed. */
  readonly build: (
    frame: Stock,
    item: SiteItem,
    width: number,
    depth: number,
    seed: number,
    /** Only the bounded planning probe and a connected dry frontage enable this. */
    access?: boolean,
    /** Graph search can debit speculative decisions even before a single
     * surface is emitted. Local exhaustion is not an unsupported asset. */
    probe?: (phase: "trial" | "exhausted") => void,
  ) => void;
  /** The local verifier requires explicit optical and mechanical membership
   * on every emitted face, joined before it sees the indexed draw. Omission
   * preserves legacy readers whose local checks use material defaults. */
  readonly verifySlots?: "native/v1";
  /** Independently inspect actual local triangles and attributed part ranges at this detail. */
  readonly verify?: (
    item: SiteItem,
    geometry: SiteGeometry,
    raisedSocket?: RaisedSocket,
  ) => boolean;
}

/** Realm-local trusted recipe index. Serialized commands and recovered Worlds carry only keys.
 * @param recipes - Ordered physical offers; earlier equal-cost offers are preferred.
 * @param assessments - Whole-survey physical proof algorithms under the same installation lock.
 * @param policy - Pinned use, mating and constructive declarations shared by planning and readback.
 * @param landscape - Optional single installed replacement for the connected site field.
 * @param roadProfile - Installed running-surface contract for this exact stock revision.
 * @param catalog - Authenticated subtype index required by opt-in measured predicate links.
 * @param reportFittedGaps - Linker's exact fitted source edition; never from a request.
 * @returns Read-only lookup by wire key and exact catalog offer. */
export function siteStockRegistry(
  recipes: readonly SiteStockRecipe[],
  assessments: readonly SiteSurveySpecialist[] = [],
  policy: ServicePolicy = standardServices,
  landscape?: SiteGroundProvider,
  roadProfile?: RoadSectionProfile,
  catalog?: Catalog,
  external: readonly {
    readonly provider: string;
    readonly output: string;
    readonly requiresTechnology?: string;
  }[] = [],
  reportFittedGaps = false,
) {
  const technologies = new Set<string>();
  const externalUses = new Map<string, string>();
  for (const { provider, output, requiresTechnology } of external) {
    if (requiresTechnology === undefined) continue;
    technologies.add(requiresTechnology);
    externalUses.set(provider + "/" + output, requiresTechnology);
  }
  const forms = new Map<string, SiteStockRecipe>();
  let hasWalkApproach = false;
  const offers = new Map<string, SiteStockRecipe>();
  const measurements = new Map<
    string,
    {
      readonly specialist: string;
      readonly accepts: (type: string) => boolean;
      readonly acceptsPeer?: (type: string) => boolean;
    }
  >();
  for (const assessor of assessments)
    for (const declaration of assessor.measures ?? []) {
      if (!catalog || measurements.has(declaration.operation))
        throw RangeError("Unbound measured predicate");
      const peer = declaration.peerType;
      measurements.set(
        declaration.operation,
        Object.freeze({
          specialist: assessor.id,
          accepts: (type: string) => catalog.isSubtype(type, declaration.ownerType),
          ...(peer !== undefined && {
            acceptsPeer: (type: string) => catalog.isSubtype(type, peer),
          }),
        }),
      );
    }
  const fullGraphs = new Set(recipes.map((r) => r.graphOperation));
  for (const recipe of recipes) {
    const key = recipe.provider + "/" + recipe.type;
    if (
      recipe.graphOperation !== undefined &&
      (!recipe.verify ||
        !parseSymbol(recipe.graphOperation, "").startsWith(
          parseSymbol(recipe.provider, "").slice(0, recipe.provider.indexOf(":") + 1),
        ))
    )
      throw RangeError("Unowned graph operation");
    const footprint = recipe.graphFootprint;
    if (
      footprint !== undefined &&
      (!recipe.graphOperation ||
        recipe.verifySlots !== "native/v1" ||
        !parseSymbol(footprint, "").startsWith(
          recipe.provider.slice(0, recipe.provider.indexOf(":") + 1),
        ) ||
        fullGraphs.has(footprint) ||
        footprint === recipe.graphSelection?.operation)
    )
      throw RangeError("Unbound graph footprint");
    const selection = recipe.graphSelection;
    if (
      selection !== undefined &&
      (!recipe.graphOperation ||
        Object.keys(selection).length !== 2 ||
        !parseSymbol(selection.operation, "").startsWith(
          recipe.provider.slice(0, recipe.provider.indexOf(":") + 1),
        ) ||
        fullGraphs.has(selection.operation) ||
        !Number.isSafeInteger(selection.maxEdges) ||
        selection.maxEdges < 1 ||
        selection.maxEdges > (recipe.graphEdgeLimit ?? 8))
    )
      throw RangeError("Unbound graph selector");
    if (
      (recipe.socketOperation === undefined) !== (recipe.locateSocket === undefined) ||
      (recipe.socketOperation !== undefined &&
        (!recipe.verify ||
          typeof recipe.locateSocket !== "function" ||
          !parseSymbol(recipe.socketOperation, "").startsWith(
            recipe.provider.slice(0, recipe.provider.indexOf(":") + 1),
          )))
    )
      throw RangeError("Unbound host socket");
    if (
      recipe.verifySlots !== undefined &&
      (!Object.is(recipe.verifySlots, "native/v1") || typeof recipe.verify !== "function")
    )
      throw RangeError("Unbound stock slot reader");
    const steps = recipe.stepsPerStorey;
    if (
      steps !== undefined &&
      (!recipe.verify || !Number.isSafeInteger(steps) || steps < 2 || steps > 32)
    )
      throw RangeError("Unbound stock flight");
    const margin = recipe.stepPanelInsetM;
    if (
      recipe.stepSlots !== undefined &&
      (!Object.is(recipe.stepSlots, "named-fans/v1") ||
        !steps ||
        margin !== undefined ||
        recipe.verifySlots !== "native/v1")
    )
      throw RangeError("Unbound step slots");
    if (margin !== undefined && (!steps || !Number.isFinite(margin) || margin <= 0 || margin >= 1))
      throw RangeError("Unbound stair panel");
    const datum = recipe.horizontalDatum;
    if (datum !== undefined) {
      if (!recipe.verify || !Object.is(datum.version, 1) || Object.keys(datum).length !== 4)
        throw RangeError("Invalid horizontal Site datum");
      parseLocalId(datum.datum, "/site/datum");
      parseLocalId(datum.surface, "/site/part");
      parseSymbol(datum.contract, "/site/datum/contract");
    }
    if (!validGraphLimits(recipe)) throw RangeError("Invalid stock graph limits");
    if (forms.has(recipe.form) || offers.has(key)) throw RangeError("Ambiguous site stock recipe");
    const row = Object.freeze({
      ...recipe,
      ...(datum && { horizontalDatum: Object.freeze({ ...datum }) }),
      ...(selection && { graphSelection: Object.freeze({ ...selection }) }),
      ...(recipe.raisedSocket !== undefined && {
        raisedSocket: Object.freeze({ ...recipe.raisedSocket }),
      }),
      ...(recipe.walkApproach && { walkApproach: Object.freeze({ ...recipe.walkApproach }) }),
      services: Object.freeze([...recipe.services]),
    });
    hasWalkApproach ||= row.walkApproach !== undefined;
    if (row.requiresTechnology) technologies.add(row.requiresTechnology);
    forms.set(row.form, row);
    offers.set(key, row);
  }
  const raised = raisedAssessment(forms);
  return Object.freeze({
    policy,
    landscape: landscape && Object.freeze({ ...landscape }),
    ...(roadProfile !== undefined && { roadProfile }),
    ports: Object.freeze(
      policy.contacts.flatMap(({ parent, dependency, port }) =>
        port ? [Object.freeze({ ...port, source: parent, target: dependency })] : [],
      ),
    ),
    assessments: Object.freeze(
      (raised ? [...assessments, raised] : assessments).map((s) => Object.freeze({ ...s })),
    ),
    rows: Object.freeze([...forms.values()]),
    hasWalkApproach,
    ...(reportFittedGaps && { reportFittedGaps: true as const }),
    technologies: Object.freeze([...technologies].sort()),
    externalTechnology: (provider: string, output: string) =>
      externalUses.get(provider + "/" + output),
    hasMeasurements: measurements.size !== 0,
    hasMeasuredRules:
      measurements.size > 0 &&
      policy.rules.some((rule) => rule.derive?.some((effect) => measurements.has(effect.op))),
    hasMeasuredPairRules:
      measurements.size > 0 &&
      policy.rules.some((rule) =>
        rule.derive?.some((effect) => measurements.get(effect.op)?.acceptsPeer !== undefined),
      ),
    measurement: (operation: string) => measurements.get(operation),
    form: (key: string) => forms.get(key),
    offer: (provider: string, outputType: string) => offers.get(provider + "/" + outputType),
  });
}
export type SiteStockRegistry = ReturnType<typeof siteStockRegistry>;
/** @param paved - Use a jointly graded last arm and shell when a dry path is present.
 * @returns Built-in offers for the host-selected edition. No provider or role names
 * determine access: only the constructor with a measured sill can own this joint. */
export function stockRecipes(paved: boolean): SiteStockRecipe[] {
  return siteStock.map((row): SiteStockRecipe => {
    const shape = stock[row.form],
      joined = paved && shape === buildShell;
    return {
      ...row,
      provider: siteBuilder(row.form),
      type: siteType(row.form),
      services: row.services.map(siteType),
      ...(joined && { pavedSill: true }),
      build(frame, item, width, depth, seed, access) {
        const sill =
          joined && item.pavedEntry && access ? pavedSill(item, depth / item.depth) : undefined;
        shape(frame, item, width, depth, sitePalette(item.style, seed), seed, sill);
      },
    };
  });
}
/** Default geometry and physical contracts. This binding also reproduces legacy survey keys. */
export const defaultSiteStock = siteStockRegistry(stockRecipes(false));

/** Emit the already selected, trusted recipe in the same frame used for envelope measurement.
 * @param frame - Oriented construction frame in metres. @param item - Resolved stock inputs.
 * @param width - Foundation width in metres. @param depth - Foundation depth in metres.
 * @param seed - Instance-specific construction seed. @param registry - Host-installed code.
 * @param access - A verified dry road terminates on this front rim. */
export function buildSiteStock(
  frame: Stock,
  item: SiteItem,
  width: number,
  depth: number,
  seed: number,
  registry: SiteStockRegistry = defaultSiteStock,
  access = false,
): void {
  const recipe = registry.form(item.form);
  if (
    !recipe ||
    !acceptsGraph(recipe, item.topology) ||
    (item.topology && !topologySize(item.topology))
  )
    throw RangeError("Missing site stock geometry");
  recipe.build(frame, item, width, depth, seed, access);
}
/** @param item - Selected physical recipe and resolved floor count and finish.
 * @param step - Survey pitch in metres. @param seed - Survey seed.
 * @param spend - Charge for each emitted face and optional component search trial. @param registry - Exact trusted installation.
 * @param inspect - Optional local surface probe shared with support verification.
 * @param compactOnly - An explicitly linked exterior schedule only issues
 * the provider's final LOD. The provider verifier still consumes every face.
 * @param variant - Optional rigid template seed from the local urban issuer;
 * absence keeps the historic owner-specific draw.
 * @param delivery - Measure the exact non-frontage supporting geometry. For
 * this physical read only, the connected stock and doorway envelope are still
 * checked separately by the normal Site stock verifier.
 * @returns Union of actual local bounds across construction LODs. A provider with a readback
 * receives the attributed local triangle streams. No claimed envelope can bypass measurement. */
export function stockExtents(
  item: SiteItem,
  step: number,
  seed: number,
  spend?: () => void,
  registry: SiteStockRegistry = defaultSiteStock,
  inspect?: StockObservation,
  compactOnly = false,
  variant?: number,
  delivery?: SupportDelivery,
): SiteBounds | undefined {
  const recipe = registry.form(item.form);
  if (
    !recipe ||
    (delivery !== undefined && !inspect) ||
    !acceptsGraph(recipe, item.topology) ||
    (item.topology && !topologySize(item.topology)) ||
    (item.pavedEntry && (!recipe.pavedSill || !item.entrance || !pavedSill(item, step)))
  )
    return;
  const extent = new Extent();
  for (const detail of ["near", "far"] as const) {
    if (compactOnly && detail === "near") continue;
    // Keep the historical stock path allocation-free. An external verifier may need the
    // actual openings, semantic labels and surface normals, which an AABB cannot prove.
    const mesh = delivery === undefined && recipe.verify ? new SiteMesh(detail) : undefined;
    const measured = { valid: true, faces: 0 };
    const flight =
      recipe.stepSlots && recipe.stepsPerStorey && item.floors > 1
        ? localFlight(item.id, recipe.stepsPerStorey, item.floors)
        : undefined;
    if (recipe.stepSlots && item.floors !== 1 && !flight) return;
    // Distinguish a broken external implementation from a caller-owned abort.
    // Neither the verifier nor the provider can reset the delivery's work limit.
    const interrupted: { cause?: unknown } = {};
    // A caller-owned abort or allowance must escape the ordinary fallback
    // path even when an installed implementation catches its own failure.
    function debit(phase: "trial" | "exhausted") {
      if ("cause" in interrupted) throw interrupted.cause;
      try {
        if (phase === "exhausted") throw new AssessmentGap("BudgetExceeded");
        spend?.();
      } catch (error) {
        interrupted.cause = error;
        throw error;
      }
    }
    // The existing 65,536-face ceiling remains in force. For opted-in
    // verifiers also cap transient slot receipts to 64 bytes per allowed
    // face on average. Bill one operation for every receipt allocation,
    // not just successful rooms; a caller abort cannot become a retry.
    let slotBytes = 65536 * 64 - (flight?.bytes ?? 0);
    const slots =
      mesh && recipe.verifySlots
        ? siteOptics(slotBytes, (bytes) => {
            slotBytes -= bytes;
            debit(slotBytes < 0 ? "exhausted" : "trial");
          })
        : undefined;
    const frame = new Stock(
      {
        detail,
        // Native landing panels must attest their actual SDK collision
        // and optical policy even on a placement without furniture.
        observeSlots:
          recipe.verifySlots !== undefined ||
          recipe.stepPanelInsetM !== undefined ||
          inspect?.slotDetail === "both" ||
          inspect?.slotDetail === detail,
        face(
          owner,
          part,
          material,
          tint,
          points,
          normals,
          colors,
          approachOnly,
          optical,
          solid,
          flightRole,
        ) {
          try {
            spend?.();
          } catch (error) {
            interrupted.cause = error;
            throw error;
          }
          if (++measured.faces > 65536 || points.length > 64)
            throw RangeError("Site recipe exceeds the surface budget");
          if (owner !== item.id || !part || !points.every((p) => p.every(Number.isFinite))) {
            measured.valid = false;
            return;
          }
          if (
            (flightRole !== undefined ||
              (recipe.stepsPerStorey !== undefined && part.startsWith("stride."))) &&
            (points.length !== 3 || approachOnly || optical?.kind !== "opaque" || solid !== true)
          ) {
            measured.valid = false;
            return;
          }
          if (flightRole !== undefined) {
            if (!flight) {
              measured.valid = false;
              return;
            }
            try {
              flight.record(part, flightRole, points);
            } catch (error) {
              measured.valid = false;
              throw error;
            }
          }
          if (recipe.verifySlots) {
            try {
              if (!observedSlot(slots, owner, material, part, points.length - 2, optical, solid)) {
                measured.valid = false;
                return;
              }
            } catch (error) {
              measured.valid = false;
              throw error;
            }
          }
          try {
            inspect?.(part, points, detail, material, approachOnly, optical, solid, flightRole);
          } catch (error) {
            interrupted.cause = error;
            throw error;
          }
          for (const point of points) extent.add(point);
          mesh?.face(owner, part, material, tint, points, normals, colors);
        },
      },
      item.id,
      [0, 0, 0],
    );
    try {
      // Planning reserves and verifies the maximum connected envelope.
      // An opted-in support reader instead sees the same constructor branch
      // as the final renderer when no pavement-bearing terminal exists.
      recipe.build(
        frame,
        item,
        item.width * step,
        item.depth * step,
        variant ?? stockSeed(item.id, seed),
        delivery === undefined,
        // Descriptors without graph limits predate speculative charges.
        // Replaying them must not consume a different placement allowance.
        spend && recipe.graphNodeLimit !== undefined ? debit : undefined,
      );
      if ("cause" in interrupted) throw interrupted.cause;
      if (!measured.valid || !measured.faces) return;
      flight?.verify();
      if (mesh) {
        const geometry = mesh.finish({ size: 1, cellSize: step, firstRow: 0, endRow: 1 });
        if (slots) {
          const receipt = slots.seal(0);
          receipt.accept(geometry);
          receipt.finish(geometry);
        }
        if (
          !(recipe.raisedSocket
            ? recipe.verify?.(item, geometry, recipe.raisedSocket)
            : recipe.verify?.(item, geometry))
        )
          return;
      }
    } catch (error) {
      if ("cause" in interrupted) throw interrupted.cause;
      // Refuse this offer. An unrelated installed constructor can still
      // satisfy the same request under its own proof and publication pin.
      if (!recipe.verify) throw error;
      return;
    }
  }
  return extent;
}
