import {
  canonicalHash,
  freezeData,
  parseDurableId,
  type DurableId,
  type PlanarBounds,
  type Vec3,
} from "@scenurgy/contracts";
import { covers } from "@scenurgy/generation/routes/coverage";
import {
  respectsPatchHeight,
  type HorizontalPatch,
  type RouteMesh,
} from "@scenurgy/generation/routes/mesh";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  fitFrontierBlocks,
  frontierSide,
  siteChartPointMm,
  type CenteredSiteClaimChart,
} from "@scenurgy/settlement-pack/frontier";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import {
  literalFaces,
  literalScale,
  literalTick,
} from "@scenurgy/settlement-pack/transport/literal-exact";
import {
  observeGroundBand,
  readEmbeddedBearingLimits,
  selectEmbeddedSection,
  verifyEmbeddedSlab,
  type EmbeddedBearingLimits,
  type ObservedGroundBand,
} from "@scenurgy/settlement-pack/transport/embedded-bearing";
import { measurePavementEnd } from "@scenurgy/settlement-pack/transport/pavement-end";
import { materializeNativeRoadStrip } from "@scenurgy/settlement-pack/transport/native-road-span";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import type { AssetBinding, WorldHistoryReader, WorldJournal } from "@scenurgy/world";
import { openFrontierReader, type SiteCompute } from "../../compute/site";
import type { PrepareRoadSeats } from "../../compute/road-seats";
import type { ReceiveVerifiedRegionalPrior } from "./regional-sequence-contract";
import { hasEmbeddedBearing, regionalEmbeddedEdition } from "./regional-grade";
import { measureRegionalThroughSeam, type RegionalRoadHalf } from "./regional-seam";
import { frontierPacketBytes } from "../../compute/site/packet";
import { fingerprint } from "../../rendering/site/display-hash";
import { readSiteSurfaces } from "../../rendering/site/physical-surfaces";
import { observeRoadObstructions } from "../../rendering/site/transport/clearance";
import {
  sheetBytes,
  sheetHashes,
  splitGroundSheet,
  type Sheet,
} from "../../rendering/site/transport/streams";
import { reopenHeldSettlement } from "../settlement-hold";
import { supportedNativeDeck } from "../transport/native-connect-geometry";

/** Building-side approaches and traffic modes use separate physical providers.
 * This exact first profile only prepares the held dry primary strip. */
const edition = "site:regional-dry-strip/v1";
const thicknessMm = 125;
const widestCheckedWidthMm = 4000;
const maxSpanMm = 64000;
/** Per signed terrain page, within the common pool's unmodified output cap. */
export const regionalBearingPageBytes = 1_500_000;
const maxSourceFaces = 8192;
const deckPatchMetres = 4;
const tiers = [0, 2] as const;
const streams = ["geometry", "collision"] as const;
type Axis = 0 | 1;
/** Original exact page reader; the regional borrower may share a signed delivery lane. */
export type RegionalTerrainReader = Awaited<ReturnType<typeof openFrontierReader>>;
type Held = Extract<Awaited<ReturnType<typeof reopenHeldSettlement>>, { kind: "Source" }>;
/** Shared signed terrain read for the physical kernel. Unlike Held this cannot
 * provide a claim grant; only the ordinary archive reader exposes one. */
export type RegionalBearingSource = Pick<
  Held,
  "scope" | "source" | "request" | "carrier" | "current" | "choice" | "terrain" | "chart"
>;
type NativeStrip = Extract<
  Awaited<ReturnType<typeof materializeNativeRoadStrip>>,
  { kind: "Built" }
>;
export type RegionalBearingServices = {
  readonly pool: SiteCompute;
  readonly telemetry: Telemetry;
  readonly trace: TraceCarrier;
  /** Optional stateless support precheck borrowed from this same pool. */
  readonly prepareThroughSeats?: PrepareRoadSeats;
};
export interface RegionalBearingRead {
  /** Keep this read's first native pair only for a complete chained archive. */
  readonly receiveVerifiedPrior?: ReceiveVerifiedRegionalPrior;
  /** Existing bound route under exact archive recovery only. */
  readonly restored?: AssetBinding;
  readonly companion?: AssetBinding;
  /** Preserve one measured original soil page for the recipient plot.
   * All other temporary contact streams are still released on return. */
  readonly lotSource?: true;
  /** Require pinned real reciprocal cut proof without creating another asset. */
  readonly through?: true;
  /** Explicit limited embed approval. Not an implied lot or through-road join. */
  readonly embedded?: EmbeddedBearingLimits;
  /** Borrow exact source support for a receiver that explicitly accepts a raised port. */
  readonly raisedLotSource?: true;
}
type Refusal = "IncompleteContext" | "BudgetExceeded" | "Stale" | "Unsupported" | "Obstructed";
const unresolved = (reason: Refusal) => ({ kind: "Unresolved", reason }) as const;
const compareCells = (a: Cell, b: Cell) => a[0] - b[0] || a[1] - b[1];

/** @param widthMm - Length in millimetres. @returns Exact supported strip profile. */
function supportedWidth(widthMm: number) {
  return (
    Number.isSafeInteger(widthMm) &&
    widthMm >= 2000 &&
    widthMm <= widestCheckedWidthMm &&
    widthMm % 250 === 0
  );
}

/** Nominal native page centres and terrain-quad boundaries are distinct:
 * the latter are at station centres, half a pitch from the claim-cell grid. */
function nativePageCentre(chart: CenteredSiteClaimChart, [x, z]: Cell) {
  return siteChartPointMm(chart, [(2 * x + 1) * frontierSide, (2 * z + 1) * frontierSide]);
}

function floorDiv(n: bigint, d: bigint) {
  return Number(n / d - BigInt(n < 0n && n % d !== 0n));
}

interface Piece {
  readonly cell: Cell;
  readonly nativeMm: Cell;
  /** Layout divided at actual signed terrain seams, never at demand-window edges. */
  readonly local: HorizontalPatch;
}

/** Portion the exact World rectangle over the original native page owners.
 * Only positive-area pieces of this single strip are touched. BigInt is
 * used for the signed address lookup, not per geometry vertex. */
function pagePieces(chart: CenteredSiteClaimChart, min: Cell, end: Cell, maxPages: number) {
  const zero = siteChartPointMm(chart, [1, 1]);
  if (!zero) return;
  const span = chart.pitchMm * frontierSide;
  const pageAt = (p: number, i: Axis) => floorDiv(BigInt(p) - BigInt(zero[i]), BigInt(span));
  const first: Cell = [pageAt(min[0], 0), pageAt(min[1], 1)];
  const last: Cell = [pageAt(end[0] - 1, 0), pageAt(end[1] - 1, 1)];
  if ((last[0] - first[0] + 1) * (last[1] - first[1] + 1) > maxPages)
    return "BudgetExceeded" as const;
  const pieces: Piece[] = [];
  const bounds = (p: number, i: Axis, a: number, b: number, origin: number) => {
    const seam = zero[i] + p * span;
    // Integer millimetres are subtracted before metre conversion and before
    // entering native Float32. No vertices ever contain a distant absolute XZ.
    return [
      (Math.max(a, seam) - origin) / 1000,
      (Math.min(b, seam + span) - origin) / 1000,
    ] as const;
  };
  for (let z = first[1]; z <= last[1]; z++)
    for (let x = first[0]; x <= last[0]; x++) {
      const cell: Cell = [x, z];
      const nativeMm = nativePageCentre(chart, cell);
      if (!nativeMm) return;
      const [x0, x1] = bounds(x, 0, min[0], end[0], nativeMm[0]);
      const [z0, z1] = bounds(z, 1, min[1], end[1], nativeMm[1]);
      if (!(x0 < x1 && z0 < z1)) return;
      pieces.push({ cell, nativeMm, local: { x0, x1, z0, z1 } });
    }
  return pieces.sort((a, b) => compareCells(a.cell, b.cell));
}

function profile(held: RegionalBearingSource, widthMm: number, half?: RegionalRoadHalf) {
  const { choice, chart, scope } = held;
  const { edge } = scope;
  const along = edge.axis,
    across = along === 0 ? 1 : 0;
  const a = choice.spine[0],
    b = choice.spine.at(-1);
  if (
    !a ||
    !b ||
    a[along] >= edge.cut ||
    b[along] <= edge.cut ||
    choice.entrance[along] !== edge.cut ||
    !choice.spine.every(
      (station, i) =>
        station[along] === a[along] + i && station[across] === choice.entrance[across],
    ) ||
    widthMm >= chart.pitchMm
  )
    return;
  const center = ([x, z]: Cell) => siteChartPointMm(chart, [2 * x + 1, 2 * z + 1]);
  const originMm = center(choice.entrance),
    from = half === "upper" ? originMm : center(a),
    to = half === "lower" ? originMm : center(b);
  // Each cross-section is strictly inside the *same reconstructed held
  // spine cell*. Between successive centres there is no claim gap; none
  // of the house or neighboring hold is spent by this read.
  if (!from || !to || !originMm || to[along] - from[along] > maxSpanMm) return;
  const lower = from[across] - widthMm / 2,
    upper = from[across] + widthMm / 2;
  const at = (u: number, v: number): Cell => (along === 0 ? [u, v] : [v, u]);
  const min = at(from[along], lower),
    end = at(to[along], upper);
  const pieces = pagePieces(chart, min, end, scope.maxPages);
  if (pieces === "BudgetExceeded") return pieces;
  if (
    !pieces ||
    pieces.length < (half ? 1 : 2) ||
    pieces.some(({ cell }) => !choice.pages.some((heldCell) => compareCells(cell, heldCell) === 0))
  )
    return;
  return { from, to, originMm, pieces, widthMm };
}

/** @param from - First exact cross section in signed World millimetres.
 * @param to - Last exact cross section in signed World millimetres.
 * @param axis - Canonical road normal. @param widthMm - Full measured width.
 * @returns The exact rectangle in the world's planar metre representation. */
export function regionalStripBounds(
  from: Cell,
  to: Cell,
  axis: Axis,
  widthMm: number,
): PlanarBounds {
  const [x, z] = from;
  return axis === 0
    ? { min: [x / 1000, (z - widthMm / 2) / 1000], max: [to[0] / 1000, (z + widthMm / 2) / 1000] }
    : { min: [(x - widthMm / 2) / 1000, z / 1000], max: [(x + widthMm / 2) / 1000, to[1] / 1000] };
}

function patchTicks({ x0, x1, z0, z1 }: HorizontalPatch) {
  const a = literalTick(x0),
    b = literalTick(x1),
    c = literalTick(z0),
    d = literalTick(z1);
  if (a === undefined || b === undefined || c === undefined || d === undefined) return;
  return { x0: a, x1: b, z0: c, z1: d };
}

function measuredGround(sheet: Sheet, patch: HorizontalPatch, datumM: number, facesLeft: number) {
  const box = patchTicks(patch),
    plane = literalTick(datumM);
  if (!box || plane === undefined) return "Unsupported" as const;
  let testedFaces = 0,
    changed = false;
  let minM = Infinity,
    maxM = -Infinity;
  for (const stream of streams) {
    const read = literalFaces(sheet[stream], box, facesLeft - testedFaces);
    if (typeof read === "string")
      return read === "BudgetExceeded" ? read : ("IncompleteContext" as const);
    testedFaces += read.examined;
    // Report only an actual finite triangle clipping the rectangle at a
    // different height. A missing/unknown sheet never means earthworks are
    // feasible, nor does a nearest-station height certify full coverage.
    const mismatch = read.faces.some((f) => !respectsPatchHeight(f, box, plane, "level"));
    changed ||= mismatch;
    for (const f of read.faces) {
      minM = Math.min(minM, f.min[1] / literalScale);
      maxM = Math.max(maxM, f.max[1] / literalScale);
    }
    // For a negative grade witness, independently check that the original
    // surface still covers the whole projection before reporting earthwork.
    // Only this temporary coverage view uses Y=0; no vertex is added to a
    // signed page or a candidate body, and the exact source checks above
    // still use every original clipped height.
    const area = mismatch
      ? read.faces.map((f) => {
          const xz = ([x, , z]: typeof f.min) => [x, 0, z] as const;
          const [a, b, c] = f.points;
          return { ...f, points: [xz(a), xz(b), xz(c)] as const, min: xz(f.min), max: xz(f.max) };
        })
      : read.faces;
    const cover = covers(area, {
      normal: 1,
      sign: 1,
      plane: mismatch ? 0 : plane,
      u: 0,
      v: 2,
      u0: box.x0,
      u1: box.x1,
      v0: box.z0,
      v1: box.z1,
    });
    if (cover !== "Covered")
      return cover === "Budget" ? ("BudgetExceeded" as const) : ("IncompleteContext" as const);
  }
  return { testedFaces, changed, minM, maxM };
}

/** Shift the proposed road only. Original signed soil stays in its issued
 * frame and buffer, even when the tested rectangle straddles a page seam. */
function inPage(stock: Sheet, from: Cell, to: Cell): Sheet {
  const dx = (from[0] - to[0]) / 1000,
    dz = (from[1] - to[1]) / 1000;
  const shift = (m: RouteMesh): RouteMesh => {
    const positions = m.positions.slice();
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = Number(m.positions[i]) + dx;
      positions[i + 2] = Number(m.positions[i + 2]) + dz;
    }
    return { positions, indices: m.indices };
  };
  return { geometry: shift(stock.geometry), collision: shift(stock.collision) };
}

/** Convert the complete held rectangle into the same small native frame as
 * the emitted slab before checking its closed topology. Per-page soil stays unchanged. */
function localStrip(
  { from, to, originMm, widthMm }: NonNullable<Exclude<ReturnType<typeof profile>, string>>,
  axis: Axis,
) {
  const dx = (x: number) => (x - originMm[0]) / 1000;
  const dz = (z: number) => (z - originMm[1]) / 1000;
  return axis === 0
    ? {
        x0: dx(from[0]),
        x1: dx(to[0]),
        z0: dz(from[1] - widthMm / 2),
        z1: dz(from[1] + widthMm / 2),
      }
    : {
        x0: dx(from[0] - widthMm / 2),
        x1: dx(from[0] + widthMm / 2),
        z0: dz(from[1]),
        z1: dz(to[1]),
      };
}

/** Test both opaque and colliding source obstacles against the actual
 * final occupied height and headroom, not a previously nominated datum. */
function obstructed(
  obstacles: ObservedSoil["obstacles"],
  rect: HorizontalPatch,
  bottom: number,
  top: number,
) {
  return obstacles.some(
    ({ span, preserveProjection }) =>
      span.min[0] < rect.x1 &&
      span.max[0] > rect.x0 &&
      span.min[2] < rect.z1 &&
      span.max[2] > rect.z0 &&
      (preserveProjection || (span.min[1] < top && span.max[1] > bottom)),
  );
}

/** The common complete rectangle verifier bounds admitted covering faces.
 * Partition the long strip at deterministic local distances instead of
 * weakening that bound when the same native deck has a fine longitudinal LOD. */
function* deckPatches(rect: HorizontalPatch, axis: Axis) {
  const lo = axis === 0 ? rect.x0 : rect.z0,
    hi = axis === 0 ? rect.x1 : rect.z1;
  for (let a = lo; a < hi; a += deckPatchMetres) {
    const b = Math.min(a + deckPatchMetres, hi);
    yield axis === 0 ? { ...rect, x0: a, x1: b } : { ...rect, z0: a, z1: b };
  }
}

/** Read the ordinary signed terrain source and prepare *only* a candidate
 * roadway on the exact already-held, deterministically chosen primary spine.
 * No pre-existing road is invented; this is not a publication, prefab scene,
 * nav claim, lot realization, or authorization derived from a player position.
 * The caller supplies the normal existing pool, not a second computation realm.
 * @param journal - Live or cold-restored exact World. @param kit - Pinned Site.
 * @param hold - Explicitly reviewed v2 reservation, never an address selector.
 * @param widthMm - A narrower nominal strip, 2–4 m in 250 mm increments.
 * @param services - Existing bounded signed-page worker and diagnostics.
 * @param signal - Preparation lifetime, rechecked at every async handoff. */
export async function inspectHeldSettlementBearing(
  journal: WorldHistoryReader,
  kit: SiteInstallation,
  hold: DurableId,
  widthMm: number,
  services: RegionalBearingServices,
  signal: AbortSignal,
  frontage?: RegionalBearingRead,
) {
  const { telemetry, trace } = services;
  const span = telemetry.start("site.regional.bearing", {}, telemetry.extract(trace));
  let status: "ok" | "error" = "error";
  try {
    signal.throwIfAborted();
    const embedded = readEmbeddedBearingLimits(frontage?.embedded);
    if (
      !supportedWidth(widthMm) ||
      (frontage?.receiveVerifiedPrior &&
        (!frontage.restored || !frontage.companion || !frontage.raisedLotSource)) ||
      (frontage?.raisedLotSource && !embedded) ||
      (frontage?.embedded !== undefined &&
        (!embedded || !hasEmbeddedBearing(kit) || frontage.through || frontage.lotSource))
    ) {
      span.setAttribute("site.bearing.outcome", "Unresolved");
      span.setAttribute("site.bearing.reason", "Unsupported");
      status = "ok";
      return unresolved("Unsupported");
    }
    const held = await reopenHeldSettlement(
      journal,
      kit,
      hold,
      signal,
      frontage?.restored,
      frontage?.companion,
      services,
      frontage?.receiveVerifiedPrior,
    );
    const result =
      held.kind === "Source"
        ? await prepareBearing(
            kit,
            held,
            { hold, claimDigest: held.digest },
            held.digest,
            widthMm,
            { ...services, trace: telemetry.inject(span) },
            signal,
            !!frontage,
            !!(frontage?.lotSource || frontage?.raisedLotSource),
            held.scope.maxBytes,
            undefined,
            frontage?.through,
            undefined,
            embedded,
          )
        : held;
    span.setAttribute("site.bearing.outcome", result.kind);
    if (result.kind === "Unresolved") span.setAttribute("site.bearing.reason", result.reason);
    else
      span.setAttributes({
        "site.bearing.pages": result.evidence.pages.length,
        "site.bearing.bytes": result.evidence.pageBytes,
        "site.bearing.faces": result.evidence.examinedFaces,
      });
    telemetry.log("debug", "site.regional.bearing.measured", span);
    status = "ok";
    return result.kind === "BearingCandidate" && result.frontage && held.kind === "Source"
      ? { ...result, liveClaims: held.claims, pairedSelection: held.pairedSelection }
      : { ...result, liveClaims: undefined };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : status);
  }
}

/** Use the same original Worker pages and native tiers before any hold exists.
 * @param kit - Exact installation. @param candidate - Authenticated terrain plus bounded choice.
 * @param candidateDigest - Identity of the independently checked plan, not a World claim.
 * @param widthMm - Exact requested physical strip width in millimetres.
 * @param services - Shared Site Worker/pool. @param signal - Trial lifetime.
 * @param allowance - Total charged bytes left for this alternative.
 * @param read - Shared signed page reader for the same capture, not a direct tile cache.
 * @param retaining - Explicit optional bounded retaining profile.
 * @returns Detached native proof and temporary buffers, never a grant. */
export function inspectRegionalCandidateBearing(
  kit: SiteInstallation,
  candidate: RegionalBearingSource,
  candidateDigest: string,
  widthMm: number,
  services: RegionalBearingServices,
  signal: AbortSignal,
  allowance: number,
  read: RegionalTerrainReader,
  retaining?: EmbeddedBearingLimits,
) {
  const embedded = readEmbeddedBearingLimits(retaining);
  if (retaining !== undefined && (!embedded || !hasEmbeddedBearing(kit)))
    return Promise.resolve(unresolved("Unsupported"));
  return prepareBearing(
    kit,
    candidate,
    { candidateDigest },
    candidateDigest,
    widthMm,
    services,
    signal,
    true,
    true,
    Math.min(allowance, candidate.scope.maxBytes),
    read,
    undefined,
    undefined,
    embedded,
  );
}

/** Common real terrain/road verifier, shared by previews and actual held owners.
 * @param kit - The measured source catalog. @param held - Bounded read, not write authority.
 * @param provenance - Exact historical hold or explicitly detached plan fields.
 * @param commitment - Stable provenance digest used by the aperture receiver.
 * @param widthMm - Road width in exact millimetres. @param services - Existing Worker services.
 * @param signal - Lifetime. @param aperture - Require a measured side port.
 * @param keepLot - Keep the actual nearest soil page for one measured adjoining lot.
 * @param allowance - Cumulative memory charge available to this candidate.
 * @param reader - Optional same-capture signed delivery; old hold callers need not share it.
 * @param through - Require independent actual terrain seam proof when pinned.
 * @param half - Build only one physical owner, terminating at the shared cut.
 * @param embedded - Explicit minimum-waste retaining section within the measured substrate, never implicit grading. */
async function prepareBearing<T extends object>(
  kit: SiteInstallation,
  held: RegionalBearingSource,
  provenance: T,
  commitment: string,
  widthMm: number,
  { pool, telemetry, trace, prepareThroughSeats }: RegionalBearingServices,
  signal: AbortSignal,
  aperture: boolean,
  keepLot: boolean,
  allowance: number,
  reader?: RegionalTerrainReader,
  through?: true,
  half?: RegionalRoadHalf,
  embedded?: EmbeddedBearingLimits,
) {
  signal.throwIfAborted();
  if (!supportedWidth(widthMm)) return unresolved("Unsupported");
  const { scope, source, request, carrier, current, choice } = held;
  const plan = profile(held, widthMm, half);
  if (!plan || plan === "BudgetExceeded") return unresolved(plan ?? "Unsupported");

  const read =
    reader ??
    (await openFrontierReader(
      pool,
      request,
      source,
      telemetry,
      trace,
      kit.metadata.lock,
      undefined,
      undefined,
      current,
    ));
  if (!current()) return unresolved("Stale");
  // Only the two to four incident pieces are requested. Count real transfer
  // plus the retained private ground copies and authored visible/contact
  // output against the review's same finite byte allowance.
  let pageBytes = 0,
    charge = 0,
    examinedFaces = 0;
  const reviewedDatum = Math.fround(choice.bearingM);
  const observed: (ObservedSoil & {
    readonly size: number;
    readonly hash: string;
    readonly band?: ObservedGroundBand;
    readonly bed?: Exclude<ReturnType<typeof measuredGround>, string>;
  })[] = [];
  for (const piece of plan.pieces) {
    signal.throwIfAborted();
    if (!current()) return unresolved("Stale");
    const ceiling = Math.min(regionalBearingPageBytes, allowance - charge);
    if (ceiling < 8192) return unresolved("BudgetExceeded");
    const expected = fitFrontierBlocks(source, [piece.cell], ceiling - 4096, signal)?.[0]?.geometry;
    if (!expected) return unresolved("BudgetExceeded");
    let geometry: SiteGeometry | undefined;
    try {
      geometry = (await read(piece.cell, signal)).geometry;
    } catch {
      signal.throwIfAborted();
      return unresolved(current() ? "IncompleteContext" : "Stale");
    }
    if (!current()) return unresolved("Stale");
    if (!geometry || geometry.owners.length) return unresolved("IncompleteContext");
    const size = frontierPacketBytes(geometry);
    if (size > ceiling) return unresolved("BudgetExceeded");
    const [actualHash, sourceHash] = await Promise.all([
      fingerprint(geometry),
      fingerprint(expected),
    ]);
    if (!current()) return unresolved("Stale");
    if (actualHash !== sourceHash) return unresolved("IncompleteContext");
    const contacts = await readSiteSurfaces(
      geometry,
      { size: frontierSide, cellSize: source.plan.cellSize, placed: [] },
      signal,
      undefined,
      allowance - charge - size,
    );
    if (!current()) return unresolved("Stale");
    if (!contacts || contacts.contacts.length !== 1) return unresolved("IncompleteContext");
    const contact = contacts.contacts[0];
    const ground = contact && splitGroundSheet(geometry, contact);
    if (!ground) return unresolved("IncompleteContext");
    const obstacles = observeRoadObstructions(
      geometry,
      contacts.contacts,
      signal,
      false,
      !!embedded,
    );
    if (!obstacles || typeof obstacles === "string")
      return unresolved(obstacles ?? "IncompleteContext");
    pageBytes += size;
    charge += size + sheetBytes(ground);
    if (charge > allowance) return unresolved("BudgetExceeded");
    if (embedded) {
      const rect = patchTicks(piece.local);
      if (!rect) return unresolved("Unsupported");
      let low = Infinity,
        high = -Infinity;
      for (const stream of streams) {
        signal.throwIfAborted();
        const faces = literalFaces(ground[stream], rect, maxSourceFaces - examinedFaces);
        if (typeof faces === "string")
          return unresolved(faces === "BudgetExceeded" ? faces : "IncompleteContext");
        examinedFaces += faces.examined;
        const band = observeGroundBand(faces.faces, rect);
        if (typeof band === "string") return unresolved(band);
        low = Math.min(low, band.lower);
        high = Math.max(high, band.upper);
      }
      observed.push({
        ...piece,
        ground,
        obstacles,
        size,
        band: { lower: low, upper: high },
        hash: actualHash,
      });
    } else {
      if (obstructed(obstacles, piece.local, reviewedDatum, reviewedDatum + thicknessMm / 1000 + 2))
        return unresolved("Obstructed");
      const bed = measuredGround(
        ground,
        piece.local,
        reviewedDatum,
        maxSourceFaces - examinedFaces,
      );
      if (typeof bed === "string") return unresolved(bed);
      examinedFaces += bed.testedFaces;
      observed.push({ ...piece, ground, obstacles, size, bed, hash: actualHash });
    }
  }
  const sourcePages = observed.map(({ cell, nativeMm, hash, size }) => ({
    cell,
    nativeMm,
    hash,
    size,
  }));
  const common = freezeData({
    edition: embedded ? regionalEmbeddedEdition : edition,
    ...provenance,
    ...(half && { half }),
    edge: scope.edge,
    sourceRecipe: carrier.recipe.digest,
    originMm: plan.originMm,
    fromMm: plan.from,
    toMm: plan.to,
    widthMm,
    pages: sourcePages,
    pageBytes,
    examinedFaces,
    stationScans: held.terrain.sampled,
  });
  // Reviews either authorize the historic exact-level bed or name an
  // explicit bounded retaining envelope. A failed fit cannot choose the
  // other interpretation and never authorizes replacement of this soil.
  const section =
    embedded &&
    selectEmbeddedSection(
      {
        lower: Math.min(...observed.map(({ band }) => band?.lower ?? Infinity)),
        upper: Math.max(...observed.map(({ band }) => band?.upper ?? -Infinity)),
      },
      embedded,
    );
  if ((embedded && !section) || observed.some((p) => p.bed?.changed)) {
    return {
      kind: "NeedsEarthworks" as const,
      evidence: common,
      datumM: reviewedDatum,
      // Historic range is conservative whole touching triangles, whereas
      // the embedded branch records the exact clipped-source dyadic range.
      lowerM: Math.min(
        ...observed.map((p) => p.bed?.minM ?? (p.band?.lower ?? Infinity) / literalScale),
      ),
      upperM: Math.max(
        ...observed.map((p) => p.bed?.maxM ?? (p.band?.upper ?? -Infinity) / literalScale),
      ),
    };
  }
  const bedMm = section?.soleMm ?? Math.round(reviewedDatum * 1000);
  const topMm = section?.topMm ?? bedMm + thicknessMm;
  if (!section && bedMm / 1000 !== reviewedDatum) return unresolved("Unsupported");
  if (
    section &&
    observed.some(({ obstacles, local }) =>
      obstructed(obstacles, local, bedMm / 1000, topMm / 1000 + 2),
    )
  )
    return unresolved("Obstructed");
  const embeddedProof = section ? { limits: embedded, section } : undefined;
  const localTop = (p: Cell): Vec3 => [p[0] - plan.originMm[0], topMm, p[1] - plan.originMm[1]];
  const key = await canonicalHash({ ...common, bedMm });
  if (!current()) return unresolved("Stale");
  const candidate = parseDurableId("regional-draft:" + key, "");
  const layouts: {
    readonly level: 0 | 2;
    readonly stock: NativeStrip;
    readonly digest: readonly string[];
  }[] = [];
  for (const level of tiers) {
    const stock = await materializeNativeRoadStrip(
      {
        frame: carrier.frame,
        fromMm: localTop(plan.from),
        toMm: localTop(plan.to),
        widthMm,
        lod: level,
        section: { thickness: (topMm - bedMm) / 1000, lanes: 1 },
      },
      signal,
    );
    if (!current()) return unresolved("Stale");
    if (stock.kind !== "Built") return unresolved("Unsupported");
    charge +=
      sheetBytes(stock.layer) +
      stock.native.contact.byteLength +
      stock.native.meshes.reduce(
        (n, b) => n + b.positions.byteLength + (b.normals?.byteLength ?? 0) + b.indices.byteLength,
        0,
      );
    if (charge > allowance) return unresolved("BudgetExceeded");
    if (section) {
      const local = localStrip(plan, scope.edge.axis);
      const full = patchTicks(local);
      if (!full) return unresolved("Unsupported");
      for (const stream of streams)
        if (!verifyEmbeddedSlab(stock.layer[stream], full, section, signal))
          return unresolved("IncompleteContext");
    } else {
      for (const piece of observed) {
        const layer = inPage(stock.layer, plan.originMm, piece.nativeMm);
        for (const part of deckPatches(piece.local, scope.edge.axis)) {
          const patch = patchTicks(part);
          if (
            !patch ||
            !supportedNativeDeck(
              { id: candidate, frame: carrier.frame, ...layer },
              { id: carrier.owner, frame: carrier.frame, ...piece.ground },
              patch,
              reviewedDatum,
              signal,
            )
          )
            return unresolved("IncompleteContext");
        }
      }
    }
    layouts.push({ level, stock, digest: await sheetHashes(stock.layer) });
    if (!current()) return unresolved("Stale");
  }
  const port = aperture
    ? await proveFrontage(
        held,
        commitment,
        plan.originMm,
        widthMm,
        bedMm,
        topMm,
        observed,
        layouts,
        signal,
        embedded,
      )
    : undefined;
  if (aperture && !port) return unresolved("IncompleteContext");
  if (port) {
    charge += port.bytes;
    if (charge > allowance) return unresolved("BudgetExceeded");
  }
  const seam =
    through &&
    (await measureRegionalThroughSeam(
      {
        edge: scope.edge,
        roadSource: candidate,
        terrainOwner: carrier.owner,
        frame: carrier.frame,
        catalog: kit.metadata.lock,
        commitment,
        originMm: plan.originMm,
        widthMm,
        bedMm,
        pages: observed,
        tiers: layouts.map(({ level, stock }) => ({ level, layer: stock.layer })),
      },
      prepareThroughSeats,
      signal,
      current,
    ));
  if (through && !seam) return unresolved(current() ? "IncompleteContext" : "Stale");
  if (seam) {
    charge += seam.bytes;
    if (charge > allowance) return unresolved("BudgetExceeded");
  }
  const digest = await canonicalHash({
    ...common,
    bedMm,
    ...(embeddedProof && { embedded: embeddedProof }),
    layouts: layouts.map(({ level, digest, stock }) => [level, digest, stock.native.recipe.digest]),
  });
  signal.throwIfAborted();
  if (!current()) return unresolved("Stale");
  const lotSource =
    port && keepLot && observed.find(({ cell }) => compareCells(cell, port.page) === 0);
  const nominated = port && choice.plots.find(({ item }) => item.id === port.plot);
  return {
    kind: "BearingCandidate" as const,
    digest,
    evidence: common,
    charge,
    bedMm,
    ...(embeddedProof && { embedded: embeddedProof }),
    candidate,
    layouts,
    plots: choice.plots,
    ...(port && { frontage: port, tract: carrier.owner }),
    ...(seam && { seam: seam.evidence }),
    ...(half && { seamSoil: observed }),
    ...(lotSource &&
      nominated && {
        lotSource: {
          lot: nominated,
          page: lotSource.cell,
          nativeMm: lotSource.nativeMm,
          ground: lotSource.ground,
          obstacles: lotSource.obstacles,
          chart: held.chart,
          frame: carrier.frame,
          seed: source.plan.seed,
          holdBudget: scope.maxBytes,
          flatLevelM: reviewedDatum,
        },
      }),
  };
}

/** Reopen one original held scope once, construct two separately supported
 * real native half assets and certify each literal terminal by the same
 * shared seam. Nothing here binds or reserves either side.
 * @param journal - Current observation of the one authoritative World.
 * @param kit - Exact opted-in catalog. @param hold - Frozen v2 scope.
 * @param widthMm - Common exact width. @param services - Existing Worker.
 * @param signal - Read lifetime. @param previous - At most the two exact live
 * same-hold consumers present during explicit restoration/second authoring. */
export async function inspectHeldSplitBearing(
  journal: WorldJournal,
  kit: SiteInstallation,
  hold: DurableId,
  widthMm: number,
  services: RegionalBearingServices,
  signal: AbortSignal,
  previous: readonly [AssetBinding | undefined, AssetBinding | undefined] = [undefined, undefined],
) {
  if (!supportedWidth(widthMm)) return undefined;
  const [first, second] = previous;
  const held = await reopenHeldSettlement(journal, kit, hold, signal, first, second);
  if (held.kind !== "Source") return undefined;
  const stock = await measureSplitStock(
    kit,
    held,
    { hold, claimDigest: held.digest },
    held.digest,
    widthMm,
    services,
    signal,
  );
  return stock ? { ...stock, claims: held.claims } : undefined;
}

/** Reuse physical construction before either separate grant exists. This
 * source identity is a detached plan digest, never a reservation ID.
 * @param kit - Exact installed stock. @param source - Branded original field
 * plus one verified plan. @param plan - Canonical regional decision digest.
 * @param widthMm - Common native width. @param services - Existing Worker.
 * @param signal - Capture lifetime. @returns Both checked native terminals. */
export function inspectPlannedSplitBearing(
  kit: SiteInstallation,
  source: RegionalBearingSource,
  plan: string,
  widthMm: number,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  return measureSplitStock(kit, source, { plan }, plan, widthMm, services, signal);
}

/** Common physical half producer; provenance cannot mint World permissions.
 * @param kit - Exact installed stock. @param held - Verified terrain and plan.
 * @param provenance - Actual hold fields or a detached plan digest.
 * @param commitment - Sealed provenance for the terminal reader.
 * @param widthMm - Exact section. @param services - Existing Worker.
 * @param signal - Capture lifetime. */
async function measureSplitStock<T extends object>(
  kit: SiteInstallation,
  held: RegionalBearingSource,
  provenance: T,
  commitment: string,
  widthMm: number,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  if (!supportedWidth(widthMm)) return undefined;
  // Check the complete joint window before booking either real transfer.
  // The mode cannot buy two page allowances, nor paid duplicate reads at a
  // cut that lands in the middle of an existing physical page.
  const lowerWindow = profile(held, widthMm, "lower"),
    upperWindow = profile(held, widthMm, "upper");
  if (
    !lowerWindow ||
    lowerWindow === "BudgetExceeded" ||
    !upperWindow ||
    upperWindow === "BudgetExceeded"
  )
    return undefined;
  const pages = [...lowerWindow.pieces, ...upperWindow.pieces];
  if (
    pages.length > held.scope.maxPages ||
    new Set(pages.map(({ cell }) => cell.join(":"))).size !== pages.length
  )
    return undefined;
  const maxBytes = held.scope.maxBytes;
  const geometryBudget = Math.floor(maxBytes / 2);
  // The two exact, non-overlapping reads have one captured survey. A
  // second reader would send and reverify the full plan again, despite its
  // unchanged signed memo. A compact miss still performs the ordinary full
  // verification. Each half independently checks its actual page and bed.
  const read = await openFrontierReader(
    services.pool,
    held.request,
    held.source,
    services.telemetry,
    services.trace,
    kit.metadata.lock,
    undefined,
    undefined,
    held.current,
  );
  const prep = (half: RegionalRoadHalf) =>
    prepareBearing(
      kit,
      held,
      provenance,
      commitment,
      widthMm,
      services,
      signal,
      false,
      false,
      geometryBudget,
      read,
      undefined,
      half,
    );
  // A paired scope has at most one full stateful source admission at a time.
  // Do not pay for a second survey across intervening chunks or another pool.
  const lower = await prep("lower");
  if (lower.kind !== "BearingCandidate" || !lower.seamSoil) return undefined;
  const upper = await prep("upper");
  if (upper.kind !== "BearingCandidate" || !upper.seamSoil) return undefined;
  if (lower.seamSoil.length + upper.seamSoil.length > held.scope.maxPages) return undefined;
  const seam = await measureRegionalThroughSeam(
    {
      edge: held.scope.edge,
      roadSource: lower.candidate,
      terrainOwner: held.carrier.owner,
      frame: held.carrier.frame,
      catalog: kit.metadata.lock,
      commitment,
      originMm: lower.evidence.originMm,
      widthMm,
      bedMm: lower.bedMm,
      pages: [...lower.seamSoil, ...upper.seamSoil],
      tiers: lower.layouts.map(({ level, stock }) => ({ level, layer: stock.layer })),
      upperTiers: upper.layouts.map(({ level, stock }) => ({ level, layer: stock.layer })),
    },
    services.prepareThroughSeats,
    signal,
    held.current,
  );
  if (
    !seam ||
    lower.bedMm !== upper.bedMm ||
    lower.charge + upper.charge + seam.bytes > maxBytes ||
    !held.current()
  )
    return undefined;
  return { lower, upper, seam: seam.evidence, source: held.carrier };
}

const frontageWidthMm = 1500;
const frontageHeadroomMm = 2000;
const frontageCollarM = 0.125;
type ObservedSoil = Piece & {
  readonly ground: Sheet;
  readonly obstacles: Exclude<ReturnType<typeof observeRoadObstructions>, string | undefined>;
};
type PreparedTier = { readonly level: 0 | 2; readonly stock: NativeStrip };

export interface VerifiedRegionalFrontage {
  readonly worldMm: Vec3;
  readonly outward: Cell;
  readonly page: Cell;
  readonly plot: string;
  readonly widthMm: number;
  readonly headroomMm: number;
  readonly digest: string;
  readonly bytes: number;
}

/** Find a usable side aperture facing one of the actual held stock plots.
 * It is measured from the independent optical and contact roadway in every
 * available tier. A planned front on its own doesn't create a native edge.
 * No terrain is cropped by rewriting its vertices or projected into
 * a substitute flat supporting bed. */
async function proveFrontage(
  held: RegionalBearingSource,
  commitment: string,
  originMm: Cell,
  widthMm: number,
  bedMm: number,
  topMm: number,
  observed: readonly ObservedSoil[],
  layouts: readonly PreparedTier[],
  signal: AbortSignal,
  embedded?: EmbeddedBearingLimits,
): Promise<VerifiedRegionalFrontage | undefined> {
  const along = held.scope.edge.axis,
    across = along === 0 ? 1 : 0;
  const bedM = bedMm / 1000;
  for (const { front, item } of held.choice.plots) {
    signal.throwIfAborted();
    if (front[along] !== item.at[along] || front[across] === item.at[across]) continue;
    const facing = item.at[across] > front[across] ? 1 : -1;
    const middle = siteChartPointMm(held.chart, [2 * front[0] + 1, 2 * front[1] + 1]);
    if (!middle) continue;
    const world: Cell =
      along === 0
        ? [middle[0], middle[1] + (facing * widthMm) / 2]
        : [middle[0] + (facing * widthMm) / 2, middle[1]];
    const outward: Cell = along === 0 ? [0, facing] : [facing, 0];
    const worldMm: Vec3 = [world[0], topMm, world[1]];
    const half = frontageWidthMm / 2000;
    for (const piece of observed) {
      const [dx, dz] = [
        (world[0] - piece.nativeMm[0]) / 1000,
        (world[1] - piece.nativeMm[1]) / 1000,
      ];
      const [radiusX, radiusZ] = along === 0 ? [half, frontageCollarM] : [frontageCollarM, half];
      const box = { x0: dx - radiusX, x1: dx + radiusX, z0: dz - radiusZ, z1: dz + radiusZ };
      // Actual terrain quad ownership starts at the first station centre.
      // This edition requires the whole aperture in one owned page; a
      // boundary-spanning aperture may not pretend the other half exists.
      const p = held.chart.pitchMm / 1000;
      const low = (0.5 - frontierSide / 2) * p,
        high = low + p * frontierSide;
      if ([box.x0, box.z0].some((v) => v < low) || [box.x1, box.z1].some((v) => v > high)) continue;
      if (obstructed(piece.obstacles, box, bedM, (topMm + frontageHeadroomMm) / 1000)) continue;
      const measured = [];
      let bytes = 0;
      for (const tier of layouts) {
        const result = measurePavementEnd(
          {
            rimM: [dx, topMm / 1000, dz],
            axis: across === 0 ? 0 : 2,
            outward: facing,
            widthMm: frontageWidthMm,
            headroomMm: frontageHeadroomMm,
            bedM,
            ...(embedded && { embedded }),
          },
          inPage(tier.stock.layer, originMm, piece.nativeMm),
          piece.ground,
          signal,
        );
        if (result.kind !== "Measured") break;
        bytes += sheetBytes(result.ground) + sheetBytes(result.pavement);
        measured.push({
          level: tier.level,
          ground: await sheetHashes(result.ground),
          pavement: await sheetHashes(result.pavement),
        });
      }
      if (measured.length !== layouts.length) continue;
      const aperture = {
        worldMm,
        outward,
        page: piece.cell,
        plot: item.id,
        widthMm: frontageWidthMm,
        headroomMm: frontageHeadroomMm,
        bytes,
      };
      const digest = await canonicalHash({ aperture, measured, held: commitment });
      signal.throwIfAborted();
      return freezeData({ ...aperture, digest });
    }
  }
  return undefined;
}
