import {
  canonicalHash,
  freezeData,
  normalizeLengthTicks,
  parseDurableId,
  type DurableId,
  type Vec3,
} from "@scenurgy/contracts";
import { covers } from "@scenurgy/generation/routes/coverage";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  centeredSiteClaimChart,
  fitFrontierBlocks,
  frontierSide,
  planSiteFrontier,
  roadSection,
  roadSurface,
  siteChartPointMm,
  type CenteredSiteClaimChart,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  siteAuthority,
  siteFrame,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { literalFaces, literalTick } from "@scenurgy/settlement-pack/transport/literal-exact";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import type { WorldJournal } from "@scenurgy/world";
import { openFrontierReader, type SiteCompute } from "../../../compute/site";
import { frontierPacketBytes } from "../../../compute/site/packet";
import { fingerprint } from "../display-hash";
import { frontierBasis } from "../frontier-basis";
import { readSiteSurfaces } from "../physical-surfaces";
import {
  openRoadSource,
  openHeldRoadSource,
  roadSourceCurrent,
  type HeldRoadObservation,
  type RoadSourceScope,
} from "./source";
import { sheetHashes, splitRoadSheets } from "./streams";

const release = "site:retained-pavement-port/v1";
const halfDepthMm = 250;
const packetBytes = 1_500_000;

type Axis = 0 | 1;
const other = (axis: Axis): Axis => (axis === 0 ? 1 : 0);
const sameCell = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const cellOf = ([x, z]: Cell): Cell => [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
const at = (axis: Axis, normal: number, tangent: number): Cell =>
  axis === 0 ? [normal, tangent] : [tangent, normal];
const valid = (p: unknown): p is Cell =>
  Array.isArray(p) &&
  p.length === 2 &&
  p.every(
    (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && Math.abs(v) < 2 ** 31 - 3,
  );
const refused = (reason: "Scope" | "Source" | "Frame" | "Physical" | "Budget" | "Stale") =>
  ({ kind: "Rejected", reason }) as const;

/** One real existing seam, with a measured section smaller than the
 * road half-arms. The upper station is the lexically higher normal side. */
export interface PavementPortDemand {
  readonly upper: Cell;
  readonly halfWidthMm: number;
}

export interface PavementPortReceipt {
  readonly id: DurableId;
  readonly digest: string;
  readonly frame: DurableId;
  /** The durable terrain binding, not either transient native page owner. */
  readonly owner: DurableId;
  readonly sourceRecipe: string;
  readonly sourceRevision: number;
  readonly outlet: string;
  readonly axis: Axis;
  readonly out: Cell;
  readonly pages: readonly [Cell, Cell];
  readonly worldMm: Cell;
  readonly halfWidthMm: number;
  readonly topM: number;
  readonly bytes: number;
}

const issued = new WeakMap<
  PavementPortReceipt,
  {
    readonly originsMm: readonly [Cell, Cell];
    readonly current: () => boolean;
  }
>();

/** Exact difference before any native narrowing. These are metre offsets
 * around a neighboring live window, never absolute Float32 GPU vertices. */
function offsetMetres(pointMm: Cell, originMm: Cell, deltaMm: Cell): Cell {
  const component = (i: Axis) =>
    Number(BigInt(pointMm[i]) - BigInt(originMm[i]) + BigInt(deltaMm[i])) / 1000;
  return [component(0), component(1)];
}

/** A caller may sample only within the measured opening and one of its two
 * incident native windows. This gives coordinates, never a mounting lease. */
export function localPavementPoint(
  receipt: PavementPortReceipt,
  window: Cell,
  alongMm: number,
  acrossMm: number,
): Vec3 | undefined {
  const proof = issued.get(receipt);
  if (
    !proof?.current() ||
    !Number.isSafeInteger(alongMm) ||
    Math.abs(alongMm) > halfDepthMm ||
    !Number.isSafeInteger(acrossMm) ||
    Math.abs(acrossMm) > receipt.halfWidthMm
  )
    return;
  const index = sameCell(receipt.pages[0], window)
    ? 0
    : sameCell(receipt.pages[1], window)
      ? 1
      : undefined;
  if (index === undefined) return;
  const originMm = proof.originsMm[index];
  const [x, z] = offsetMetres(receipt.worldMm, originMm, at(receipt.axis, alongMm, acrossMm));
  return [x, receipt.topM, z];
}

function pageNominalMm(chart: CenteredSiteClaimChart, page: Cell) {
  return siteChartPointMm(chart, [
    (2 * page[0] + 1) * frontierSide,
    (2 * page[1] + 1) * frontierSide,
  ]);
}

async function proveHalf(
  field: SiteFrontier,
  geometry: SiteGeometry,
  chart: CenteredSiteClaimChart,
  page: Cell,
  worldMm: Cell,
  axis: Axis,
  side: -1 | 1,
  widthMm: number,
  heightM: number,
  signal: AbortSignal,
) {
  const origin = pageNominalMm(chart, page);
  if (!origin) return;
  const [x0, z0] = offsetMetres(worldMm, origin, at(axis, side < 0 ? -halfDepthMm : 0, -widthMm));
  const [x1, z1] = offsetMetres(worldMm, origin, at(axis, side < 0 ? 0 : halfDepthMm, widthMm));
  const box = [x0, z0, x1, z1, heightM].map(literalTick);
  const [a, b, c, d, plane] = box;
  if (
    a === undefined ||
    b === undefined ||
    c === undefined ||
    d === undefined ||
    plane === undefined
  )
    return;
  const surfaces = await readSiteSurfaces(
    geometry,
    {
      size: frontierSide,
      cellSize: field.plan.cellSize,
      placed: [],
    },
    signal,
    undefined,
    packetBytes,
  );
  const contact = surfaces?.contacts[0];
  if (!contact || surfaces.contacts.length !== 1) return;
  const stock = splitRoadSheets(geometry, contact);
  if (!stock) return;
  let remaining = 4096;
  for (const mesh of [stock.path.geometry, stock.path.collision]) {
    const faces = literalFaces(mesh, { x0: a, x1: c, z0: b, z1: d }, remaining);
    if (
      typeof faces === "string" ||
      covers(faces.faces, { normal: 1, sign: 1, u: 0, v: 2, u0: a, u1: c, v0: b, v1: d, plane }) !==
        "Covered"
    )
      return;
    remaining -= faces.examined;
  }
  return sheetHashes(stock.path);
}

/** Open only an exact existing outlet's dry, same-grade continuation. The
 * authorized host supplies the existing pool, never a new worker or a camera
 * pose. Probe one seam and two ordinary pages, and check both complete
 * upward pavement halves with independent optical/contact indices.
 *
 * This is a read permit for a scoped approach, not an Asset.Bind, new end
 * point construction, traversal claim, or a grant over neighboring land. */
export async function readPavementPort(
  journal: WorldJournal,
  kit: SiteInstallation,
  scope: RoadSourceScope,
  input: PavementPortDemand,
  {
    pool,
    telemetry,
    trace,
    held,
  }: {
    readonly pool: SiteCompute;
    readonly telemetry: Telemetry;
    readonly trace: TraceCarrier;
    readonly held?: HeldRoadObservation;
  },
  signal: AbortSignal,
) {
  const { upper: selection, halfWidthMm } = input;
  if (
    !valid(selection) ||
    !Number.isSafeInteger(halfWidthMm) ||
    halfWidthMm < 250 ||
    halfWidthMm > 3000
  )
    return refused("Scope");
  const upper: Cell = [selection[0], selection[1]];
  const opening = held
    ? await openHeldRoadSource(journal, kit, scope, held, signal)
    : await openRoadSource(journal, kit, scope, signal);
  if (opening.kind !== "Ready")
    return refused(
      opening.reason === "Stale"
        ? "Stale"
        : opening.reason === "BudgetExceeded"
          ? "Budget"
          : "Source",
    );
  const { source } = opening;
  const current = () => !signal.aborted && roadSourceCurrent(source, journal, kit);
  if (!current()) return refused("Stale");
  const proof = journal.read().asset(source.owner);
  if (
    !proof ||
    proof.frame !== siteFrame ||
    proof.pose.position.some((n) => n !== 0) ||
    proof.pose.rotation.some((n, i) => n !== Number(i === 3))
  )
    return refused("Frame");
  const { request, plan } = await restoreSite(journal, undefined, kit);
  if (!current()) return refused("Stale");
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned" || field.growth || plan.feeders || plan.avenue || plan.tributary)
    return refused("Source");
  const port = field.ports.find(({ id, kind }) => kind === "road" && id === source.port);
  if (!port || !sameCell(port.out, source.mouth.out)) return refused("Source");
  const axis: Axis = port.out[0] === 0 ? 1 : 0,
    tangent = other(axis);
  const low = at(axis, upper[axis] - 1, upper[tangent]);
  if (
    upper[axis] % frontierSide !== 0 ||
    Math.min(
      (low[axis] - port.at[axis]) * port.out[axis],
      (upper[axis] - port.at[axis]) * port.out[axis],
    ) < frontierSide ||
    halfWidthMm / 1000 >= roadSection(plan.cellSize).pathHalf
  )
    return refused("Scope");
  const a = field.sample(...low),
    b = field.sample(...upper);
  if (
    [a, b].some((t) => !t.road || t.water || t.bridge || t.excluded || t.port !== port.id) ||
    a.y !== b.y ||
    a.y !== port.y
  )
    return refused("Source");
  const chart = centeredSiteClaimChart(plan);
  if (!chart) return refused("Frame");
  const worldMm = siteChartPointMm(chart, at(axis, 2 * upper[axis], 2 * upper[tangent] + 1));
  if (!worldMm) return refused("Frame");
  const pages = [cellOf(low), cellOf(upper)] as const;
  if (!pages.every(valid)) return refused("Frame");
  const topM = Math.fround(roadSurface(a.y, false));
  const capacity = siteAuthority(journal.head(), kit).scope;
  const margin = at(axis, halfDepthMm, halfWidthMm);
  for (const i of [0, 1] as const) {
    const n = i === 0 ? 0 : 2;
    if (
      worldMm[i] - margin[i] < normalizeLengthTicks(capacity.min[n], "m", "/pavement/min") ||
      worldMm[i] + margin[i] > normalizeLengthTicks(capacity.max[n], "m", "/pavement/max")
    )
      return refused("Scope");
  }
  // Capture the existing dry-window integral basis before returning any
  // transfer buffers or view data. Later mutation cannot change a sealed
  // port's local projection.
  const nativeOrigin = (page: Cell): Cell => {
    const { origin } = frontierBasis(plan, page, true);
    return [
      normalizeLengthTicks(origin[0], "m", "/pavement/window/x"),
      normalizeLengthTicks(origin[1], "m", "/pavement/window/z"),
    ];
  };
  const originsMm = [nativeOrigin(pages[0]), nativeOrigin(pages[1])] as const;
  const read = await openFrontierReader(
    pool,
    request,
    field,
    telemetry,
    trace,
    kit.metadata.lock,
    undefined,
    undefined,
    current,
  );
  if (!current()) return refused("Stale");
  // Independently reconstruct the two exact authorized pages. No mutable
  // worker packet, restocked replacement or borrowed terrain receipt can
  // acquire this source identity by merely carrying a plausible road face.
  const expected = fitFrontierBlocks(field, pages, 2 * (packetBytes - 4096), signal);
  if (!expected) return refused("Budget");
  const observations = [];
  let bytes = 0;
  for (const [i, cell] of pages.entries()) {
    let actual: SiteGeometry | undefined;
    try {
      actual = (await read(cell, signal)).geometry;
    } catch (error) {
      signal.throwIfAborted();
      if (!current()) return refused("Stale");
      throw error;
    }
    const signed = expected[i]?.geometry;
    if (!current()) return refused("Stale");
    if (!actual || !signed) return refused("Physical");
    const charge = frontierPacketBytes(actual);
    if (charge > packetBytes) return refused("Budget");
    const [actualDigest, signedDigest] = await Promise.all([
      fingerprint(actual),
      fingerprint(signed),
    ]);
    if (!current()) return refused("Stale");
    if (actualDigest !== signedDigest) return refused("Physical");
    const proof = await proveHalf(
      field,
      actual,
      chart,
      cell,
      worldMm,
      axis,
      i === 0 ? -1 : 1,
      halfWidthMm,
      topM,
      signal,
    );
    if (!current()) return refused("Stale");
    if (!proof) return refused("Physical");
    observations.push({ cell, actual, actualDigest, proof });
    bytes += charge;
  }

  const id = parseDurableId(
    "pavement:" +
      (await canonicalHash({
        release,
        world: source.world,
        timeline: source.sourceTimeline,
        catalog: source.catalog,
        frame: siteFrame,
        owner: source.owner,
        recipe: proof.recipe.digest,
        outlet: port.id,
        upper,
        axis,
      })),
    "",
  );
  const digest = await canonicalHash({
    id,
    chart,
    worldMm,
    topM,
    halfWidthMm,
    halfDepthMm,
    observed: observations.map(({ actualDigest, proof }) => [actualDigest, proof]),
  });
  if (!current()) return refused("Stale");
  const receipt: PavementPortReceipt = freezeData({
    id,
    digest,
    frame: siteFrame,
    owner: source.owner,
    sourceRecipe: proof.recipe.digest,
    sourceRevision: source.sourceRevision,
    outlet: port.id,
    axis,
    out: port.out,
    pages,
    worldMm,
    halfWidthMm,
    topM,
    bytes,
  });
  issued.set(receipt, { originsMm, current });
  return {
    kind: "Measured" as const,
    receipt,
    field,
    pages: observations.map(({ cell, actual }) => ({ cell, geometry: actual })),
  };
}
