import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import {
  siteRangeBehavior,
  type Cell,
  type SiteGeometry,
  type SitePartRange,
} from "@scenurgy/settlement-pack";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";
import type { BearingClearance } from "@scenurgy/settlement-pack/transport/bearing";
import type { SiteContactSource } from "../physical-surfaces";
import { isWetCourseSurface, type Sheet } from "./streams";

const axes = [0, 1, 2] as const;
const horizontal = [0, 2] as const;
const maxVolumes = 48;
const maxFaces = 65_536;
type MutableVec = [number, number, number];
interface Span {
  readonly min: MutableVec;
  readonly max: MutableVec;
}

type ObstructionRead = readonly Obstruction[] | "BudgetExceeded" | undefined;
interface Obstruction {
  /** Null means an attributed part of the terrain carrier, not an unobserved owner. */
  readonly owner: string | null;
  readonly span: Span;
  /** No new embedded owner may cover original paving or wet strata from above. */
  readonly preserveProjection?: true;
}

export interface RoadClearanceProfile {
  /** Closed XZ survey region in signed page-local millimetres. */
  readonly minMm: Cell;
  readonly maxMm: Cell;
  /** Requested free height over every actual paved face in this window. */
  readonly headroomMm: number;
}

interface Region extends BearingClearance {
  readonly owner: string;
  readonly kind: "Pavement" | "Obstruction";
}

export interface MeasuredRoadClearance {
  readonly kind: "Measured";
  readonly frame: DurableId;
  readonly survey: string;
  /** An outward upper bound on terrain in the selected window, not a bed or a grade. */
  readonly terrainCeilingMm: number;
  readonly regions: readonly Region[];
}
export type RoadClearanceRead =
  | MeasuredRoadClearance
  | {
      readonly kind: "Unknown";
      readonly reason: "Scope" | "Stale" | "BudgetExceeded" | "Incomplete";
    };

const empty = (): Span => ({
  min: [Infinity, Infinity, Infinity],
  max: [-Infinity, -Infinity, -Infinity],
});
const pair = (a: readonly number[]) => Array.isArray(a) && a.length === 2;
const valid = (v: Span) => axes.every((k) => Number.isFinite(v.min[k]) && v.min[k] <= v.max[k]);
const unknown = (reason: Extract<RoadClearanceRead, { kind: "Unknown" }>["reason"]) =>
  ({ kind: "Unknown", reason }) as const;

/** @param span - Mutable local envelope; no scaled position buffer is needed.
 * @param mesh - One prepared indexed stream. @param from - Inclusive index offset.
 * @param end - Exclusive index offset. @returns False on a missing or nonfinite corner. */
function corners(span: Span, mesh: RouteMesh, from: number, end: number): boolean {
  if (end > mesh.indices.length) return false;
  for (let i = from; i < end; i++) {
    const offset = 3 * Number(mesh.indices[i]);
    for (const k of axes) {
      const v = mesh.positions[offset + k];
      if (v === undefined || !Number.isFinite(v)) return false;
      span.min[k] = Math.min(span.min[k], v);
      span.max[k] = Math.max(span.max[k], v);
    }
  }
  return true;
}

/** @param geometry - Complete named/ownerless near render ranges.
 * @param contacts - Independently attributed native shapes from the same verified read.
 * @param signal - Host read lifetime. @returns Owner envelopes from both streams.
 * Missing or excessive stock invalidates this optional proof, not the existing road mouth.
 * Do not treat all of the ownerless collider as an obstruction: its paved and soil
 * faces use distinct downstream semantics and retain their own native indices.
 * @param wetCourse - Include existing water/bank stock in a separate receiver.
 * @param preservePavementAndWater - Embedded profiles cannot bury an originally
 * signed pavement, bank or water surface even if it is below their structural sole.
 * @param collector - Only ranges already read as the exact station's opposing
 * lanes, divider, kerbs and footways. All other paving remains a blocker. */
export function observeRoadObstructions(
  geometry: SiteGeometry,
  contacts: readonly SiteContactSource[],
  signal: AbortSignal,
  wetCourse = false,
  preservePavementAndWater = false,
  collector?: ReadonlySet<SitePartRange>,
): ObstructionRead {
  const nativeRoot = contacts.find(({ owner }) => owner === null);
  if (!nativeRoot) return undefined;
  if (geometry.batches.reduce((n, batch) => n + batch.indices.length / 3, 0) > maxFaces)
    return "BudgetExceeded";
  const rows: Obstruction[] = [];
  const owners = new Map<string, Span>();
  let root = 0;
  for (const batch of geometry.batches) {
    signal.throwIfAborted();
    for (const part of batch.parts) {
      const behavior = siteRangeBehavior(batch, part);
      const end = root + 3 * part.faceCount;
      const ownerlessSolid = part.owner === null && behavior.solid;
      const wet =
        (wetCourse || preservePavementAndWater) &&
        (part.part === "bank" || isWetCourseSurface(batch.material, part.part));
      const preserveProjection =
        preservePavementAndWater && part.owner === null && (part.part === "path" || wet);
      const substrate =
        part.owner === null &&
        !preserveProjection &&
        (part.part === "ground" ||
          part.part === "path" ||
          (wetCourse && wet) ||
          (preservePavementAndWater &&
            ownerlessSolid &&
            part.part.startsWith("street.collector.") &&
            collector?.has(part)));
      if (!substrate && (preserveProjection || behavior.opaque || behavior.solid)) {
        const span = (part.owner !== null && owners.get(part.owner)) || empty();
        if (
          !corners(span, batch, 3 * part.firstFace, 3 * (part.firstFace + part.faceCount)) ||
          (ownerlessSolid && !corners(span, nativeRoot, root, end))
        )
          return undefined;
        if (part.owner !== null) owners.set(part.owner, span);
        else {
          if (rows.length === 2048) return "BudgetExceeded";
          rows.push({ owner: null, span, ...(preserveProjection && { preserveProjection: true }) });
        }
      }
      if (ownerlessSolid) root = end;
    }
  }
  if (root !== nativeRoot.indices.length) return undefined;
  if (owners.size > 100) return "BudgetExceeded";
  for (const body of contacts) {
    if (body.owner === null) continue;
    signal.throwIfAborted();
    const span = owners.get(body.owner) ?? empty();
    if (!corners(span, body, 0, body.indices.length)) return undefined;
    owners.set(body.owner, span);
  }
  for (const [owner, span] of owners) rows.push({ owner, span });
  return rows.every(({ span }) => valid(span)) ? rows : undefined;
}

interface Page {
  readonly owner: DurableId;
  /** Exact source-to-page horizontal offset in metres. */
  readonly delta: Cell;
  readonly ground: Sheet;
  readonly path: Sheet;
  readonly obstructions: ObstructionRead;
}

interface RoadClearanceContext {
  readonly frame: DurableId;
  readonly survey: string;
  readonly pitch: number;
  /** Exact number of cells in a complete indexed source. The existing detached
   * page lease still has the same default side and subdivides identically. */
  readonly sideCells?: number;
  readonly pages: readonly Page[];
}

/** @param a - Previous integer enclosure. @param b - Next enclosure, same owner and meaning.
 * @returns Rectangular union only when it introduces no new XZ or vertical gap. */
function union(a: Region, b: Region): Region | undefined {
  if (a.owner !== b.owner || a.kind !== b.kind) return undefined;
  const differs = axes.filter((k) => a.minMm[k] !== b.minMm[k] || a.maxMm[k] !== b.maxMm[k]);
  const k = differs[0];
  if (k === undefined) return a;
  if (differs.length !== 1 || a.maxMm[k] < b.minMm[k] || b.maxMm[k] < a.minMm[k]) return undefined;
  const min: MutableVec = [...a.minMm];
  const max: MutableVec = [...a.maxMm];
  min[k] = Math.min(min[k], b.minMm[k]);
  max[k] = Math.max(max[k], b.maxMm[k]);
  return { ...a, minMm: min, maxMm: max };
}

/** @param p - Requested window in signed local millimetres. @param pitch - Measured cell metres.
 * @returns Whether the window is strictly nonempty and completely inside the single certified page. */
function admitted(
  { minMm, maxMm, headroomMm }: RoadClearanceProfile,
  pitch: number,
  cells: number,
) {
  const half = (cells * pitch * 1000) / 2;
  return (
    Number.isSafeInteger(cells) &&
    cells >= 1 &&
    cells <= 64 &&
    Number.isFinite(half) &&
    half > 0 &&
    Number.isSafeInteger(headroomMm) &&
    headroomMm > 0 &&
    headroomMm <= 32_000 &&
    pair(minMm) &&
    pair(maxMm) &&
    ([0, 1] as const).every(
      (i) =>
        Number.isSafeInteger(minMm[i]) &&
        Number.isSafeInteger(maxMm[i]) &&
        minMm[i] >= -half &&
        maxMm[i] <= half &&
        minMm[i] < maxMm[i],
    )
  );
}

/** @param span - Actual triangle or owner bounds in the original mesh basis.
 * @param delta - Offset from that basis into the signed page basis, metres.
 * @param window - Requested signed page window. @param lift - Free space above paving in mm.
 * @returns Outward-rounded signed bounds only where relevant. Millimetre rounding enlarges
 * the restriction, never moves a mesh or makes a missing contact appear. One extra tick on
 * the XZ planes also protects zero-thickness face bounds and basis roundoff. */
function envelope(
  span: Span,
  delta: Cell,
  window: RoadClearanceProfile,
  lift: number,
): BearingClearance | undefined {
  const min: MutableVec = [
    Math.max(window.minMm[0], Math.floor((span.min[0] + delta[0]) * 1000) - 1),
    Math.floor(span.min[1] * 1000) - 1,
    Math.max(window.minMm[1], Math.floor((span.min[2] + delta[1]) * 1000) - 1),
  ];
  const max: MutableVec = [
    Math.min(window.maxMm[0], Math.ceil((span.max[0] + delta[0]) * 1000) + 1),
    Math.ceil(span.max[1] * 1000) + Math.max(1, lift),
    Math.min(window.maxMm[1], Math.ceil((span.max[2] + delta[1]) * 1000) + 1),
  ];
  return horizontal.every((k) => min[k] < max[k]) ? { minMm: min, maxMm: max } : undefined;
}

/** @param source - Private exact World source, both sheets in both original frames.
 * @param window - Local planner-nominated area and traffic height. @returns Measured upper
 * terrain bound and conservative obstacle/traffic restrictions, or Unknown without a partial
 * prefix. Union uses all indexed render/native contributors; no hull authorizes a route. */
export function measureRoadClearance(
  source: RoadClearanceContext,
  window: RoadClearanceProfile,
): RoadClearanceRead {
  const cells = source.sideCells ?? frontierSide;
  if (!admitted(window, source.pitch, cells)) return unknown("Scope");
  let terrainCeilingMm = -Infinity;
  let faces = 0;
  const regions: Region[] = [];
  /** @param region - One conservative box. @returns False on excess finite work. */
  function keep(region: Region): boolean {
    for (let i = 0; i < regions.length; ) {
      const old = regions[i];
      if (!old) return false;
      const joined = union(old, region);
      if (!joined) {
        i++;
        continue;
      }
      regions.splice(i, 1);
      region = joined;
      i = 0;
    }
    if (regions.length === maxVolumes) return false;
    regions.push(region);
    return true;
  }
  const tile = source.pitch * 1000;
  const half = (cells * tile) / 2;
  for (const page of source.pages) {
    // Use one conservative rectangle per local traffic cell, not one per triangle.
    // A fully declared narrow road is not widened to the entire cell: the box is
    // the union of clipped face enclosures within that cell. Avoid a single box
    // that bridges two unrelated roads across the entire page.
    const pavement = new Map<number, Span>();
    if (page.obstructions === "BudgetExceeded") return unknown("BudgetExceeded");
    if (!page.obstructions) return unknown("Incomplete");
    for (const { owner, span } of page.obstructions) {
      const box = envelope(span, page.delta, window, 0);
      if (box && !keep({ ...box, owner: owner ?? page.owner, kind: "Obstruction" }))
        return unknown("BudgetExceeded");
    }
    for (const part of ["ground", "path"] as const) {
      for (const mesh of [page[part].geometry, page[part].collision]) {
        if (!mesh.indices.length || mesh.indices.length % 3) return unknown("Incomplete");
        faces += mesh.indices.length / 3;
        if (faces > maxFaces) return unknown("BudgetExceeded");
        const span = empty();
        for (let i = 0; i < mesh.indices.length; i += 3) {
          span.min.fill(Infinity);
          span.max.fill(-Infinity);
          if (!corners(span, mesh, i, i + 3)) return unknown("Incomplete");
          const box = envelope(span, page.delta, window, window.headroomMm);
          if (!box) continue;
          if (part === "ground") {
            terrainCeilingMm = Math.max(terrainCeilingMm, Math.ceil(span.max[1] * 1000));
            continue;
          }
          const begin = (n: number) => Math.max(0, Math.floor((n + half) / tile));
          const end = (n: number) => Math.min(cells, Math.ceil((n + half) / tile));
          for (let z = begin(box.minMm[2]); z < end(box.maxMm[2]); z++) {
            for (let x = begin(box.minMm[0]); x < end(box.maxMm[0]); x++) {
              const key = x + z * cells;
              const out = pavement.get(key) ?? empty();
              const xMin = Math.floor(x * tile - half),
                xMax = Math.ceil((x + 1) * tile - half);
              const zMin = Math.floor(z * tile - half),
                zMax = Math.ceil((z + 1) * tile - half);
              out.min[0] = Math.min(out.min[0], Math.max(box.minMm[0], xMin));
              out.max[0] = Math.max(out.max[0], Math.min(box.maxMm[0], xMax));
              out.min[1] = Math.min(out.min[1], box.minMm[1]);
              out.max[1] = Math.max(out.max[1], box.maxMm[1]);
              out.min[2] = Math.min(out.min[2], Math.max(box.minMm[2], zMin));
              out.max[2] = Math.max(out.max[2], Math.min(box.maxMm[2], zMax));
              pavement.set(key, out);
            }
          }
        }
      }
    }
    for (const key of [...pavement.keys()].sort((a, b) => a - b)) {
      const span = pavement.get(key);
      if (!span || !keep({ minMm: span.min, maxMm: span.max, owner: page.owner, kind: "Pavement" }))
        return unknown("BudgetExceeded");
    }
  }
  const mm = (p: Vec3) => p.every((n) => Number.isSafeInteger(n) && Math.abs(n) <= 64_000);
  if (!Number.isSafeInteger(terrainCeilingMm) || regions.some((p) => !mm(p.minMm) || !mm(p.maxMm)))
    return unknown("Incomplete");
  return {
    kind: "Measured",
    frame: source.frame,
    survey: source.survey,
    terrainCeilingMm,
    regions,
  };
}

/** @param mesh - Complete prepared deck (either draw or native representation).
 * @returns Indexed bounds in page mm, never intake metadata or an inferred traffic shape. */
export function deckEnvelope(mesh: RouteMesh): BearingClearance | undefined {
  const span = empty();
  if (
    !mesh.indices.length ||
    mesh.indices.length / 3 > maxFaces ||
    !corners(span, mesh, 0, mesh.indices.length) ||
    !valid(span)
  )
    return;
  return {
    minMm: [
      Math.floor(span.min[0] * 1000),
      Math.floor(span.min[1] * 1000),
      Math.floor(span.min[2] * 1000),
    ],
    maxMm: [
      Math.ceil(span.max[0] * 1000),
      Math.ceil(span.max[1] * 1000),
      Math.ceil(span.max[2] * 1000),
    ],
  };
}
