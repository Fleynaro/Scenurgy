import type { AttachmentPort } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  freezeData,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  type DurableId,
  type Vec3,
} from "@scenurgy/contracts";
import { maxCoverFaces } from "@scenurgy/generation/routes/coverage";
import type { HorizontalPatch, RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { Cell } from "@scenurgy/settlement-pack";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";
import { discoverySide, type DiscoveryScope } from "@scenurgy/settlement-pack/regional-discovery";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import {
  literalFaces,
  literalScale,
  literalTick,
} from "@scenurgy/settlement-pack/transport/literal-exact";
import { measurePavementEnd } from "@scenurgy/settlement-pack/transport/pavement-end";
import type { PrepareRoadSeats } from "../../compute/road-seats";
import { sheetBytes, sheetHashes, type Sheet } from "../../rendering/site/transport/streams";
import { supportedNativeDeck } from "../transport/native-connect-geometry";

const namespace = "regionseam";
const version = "1.0.0";
const edition = "site:regional-through-seam/v1";
const contract = parseSymbol(namespace + ":ThroughDry", "");
const pavement = parseLocalId("pavement", "");
const portIds = [parseLocalId("through-lower", ""), parseLocalId("through-upper", "")] as const;
const metreMm = 1000;
const collarMm = 1000;
const headroomMm = 2000;
const thicknessMm = 125;
const maxLocalReadFaces = 8192;
const halves = [-1, 1] as const;
type Sign = (typeof halves)[number];
type Axis = 0 | 2;
/** A separately authorized physical owner at the one exact shared cut. */
export type RegionalRoadHalf = "lower" | "upper";

/** Optional metadata pins the new physical interpretation. There is no new
 * write operation, source provider, or implicit enablement in Standard. */
export const regionalThroughSeamSitePack: SiteProviderPack = freezeData({
  namespace,
  version,
  recipes: [],
  symbols: [
    {
      id: contract,
      kind: "value",
      label: "Reciprocal through aperture on a single owned dry road",
    },
  ],
});

export interface RegionalSeamSoil {
  /** Original authoritative signed geometry page and asset-relative metric origin. */
  readonly cell: Cell;
  readonly nativeMm: Cell;
  /** Whole already checked road footprint in this page's original frame. */
  readonly local: HorizontalPatch;
  readonly ground: Sheet;
  /** Fingerprint of the complete actually received page, not this cropped read. */
  readonly hash: string;
}

interface SeamTier {
  readonly level: 0 | 2;
  readonly layer: Sheet; // immutable candidate in the small common seam frame
}

interface SeamInput {
  readonly edge: DiscoveryScope["edge"];
  readonly roadSource: DurableId;
  readonly terrainOwner: DurableId;
  readonly frame: DurableId;
  readonly catalog: string;
  readonly commitment: string;
  readonly originMm: Cell;
  readonly widthMm: number;
  readonly bedMm: number;
  readonly pages: readonly RegionalSeamSoil[];
  readonly tiers: readonly SeamTier[];
  /** Separate upper indexed owner; when absent the old through road spans both sides. */
  readonly upperTiers?: readonly SeamTier[];
}

interface EdgeSide {
  readonly region: Cell;
  readonly page: Cell;
  readonly nativeMm: Cell;
  readonly direction: Sign;
  readonly port: AttachmentPort;
  readonly originalTerrain: string;
  /** Exact hashes of the indexed soil facets at this side's own half-collar. */
  readonly ground: readonly string[];
  /** Each indexed visible/native strip contributes from actual nearby source facets. */
  readonly pavement: readonly { readonly level: 0 | 2; readonly draw: readonly string[] }[];
}

export interface RegionalThroughSeam {
  /** Two compatible ports of the *same* owner; not two independently published roads. */
  readonly evidence: {
    readonly edition: typeof edition;
    /** Opt-in variant: both native roads truly end here; no interior through alias. */
    readonly separatelyTerminated?: true;
    readonly edge: DiscoveryScope["edge"];
    readonly frame: DurableId;
    readonly originMm: Vec3;
    readonly bedMm: number;
    readonly clearMm: { readonly width: number; readonly height: number; readonly collar: number };
    readonly shared: string;
    readonly sides: readonly [EdgeSide, EdgeSide];
  };
  readonly bytes: number;
}

const hull = (p: HorizontalPatch, axis: Axis) =>
  axis === 0 ? ([p.x0, p.x1] as const) : ([p.z0, p.z1] as const);

/** @param axis - World X/Z normal. @param inside - Half receiving support.
 * @param widthMm - Exact full usable width. @returns Closed exact local patch in private literal ticks. */
function patch(axis: Axis, inside: Sign, widthMm: number): HorizontalPatch | undefined {
  const edge = literalTick((inside * collarMm) / metreMm);
  const half = literalTick(widthMm / (2 * metreMm));
  if (edge === undefined || half === undefined) return;
  const low = Math.min(edge, 0),
    high = Math.max(edge, 0);
  return axis === 0
    ? { x0: low, x1: high, z0: -half, z1: half }
    : { x0: -half, x1: half, z0: low, z1: high };
}

/** @param m - Unmodified indexed mesh in its own native frame. @param x - Signed X shift in metres.
 * @param z - Signed Z shift in metres. @returns Private seam-local vertices, unchanged index order. */
function rebaseMesh(m: RouteMesh, x: number, z: number): RouteMesh | undefined {
  const xyz = m.positions.slice();
  for (let i = 0; i < xyz.length; i += 3) {
    const a = Number(xyz[i]) + x,
      b = Number(xyz[i + 2]) + z;
    // Do not let frame conversion close a real microscopic gap. If the
    // post-subtraction native coordinates are not exact, this edition refuses.
    if (Math.fround(a) !== a || Math.fround(b) !== b) return;
    xyz[i] = a;
    xyz[i + 2] = b;
  }
  return { positions: xyz, indices: m.indices };
}

/** @param data - Actual in-frame indexed stream. @param rect - Subscope.
 * @returns Original touching triangles in their same winding; no filled holes or cut faces. */
function excerpt(data: RouteMesh, rect: HorizontalPatch): RouteMesh | undefined {
  const found = literalFaces(data, rect, maxLocalReadFaces);
  if (typeof found === "string" || !found.faces.length || found.faces.length > maxCoverFaces)
    return;
  const positions = Float32Array.from(
    found.faces.flatMap((face) => face.points.flatMap((p) => p.map((n) => n / literalScale))),
  );
  return { positions, indices: Uint16Array.from({ length: positions.length / 3 }, (_n, i) => i) };
}

/** @param pair - Actual optical/contact streams. @param rect - Exact half collar.
 * @returns Compact proof input without changing the topology outside the declared read. */
function excerptPair(pair: Sheet, rect: HorizontalPatch): Sheet | undefined {
  const geometry = excerpt(pair.geometry, rect),
    collision = excerpt(pair.collision, rect);
  return geometry && collision ? { geometry, collision } : undefined;
}

/** @param input - Original held road. @param axis - Actual cut normal. @param sign - Owned half.
 * @returns Its actual adjacent terrain page, without guessing page addresses from a camera. */
function incidentPage(input: SeamInput, axis: Axis, sign: Sign) {
  const along = axis === 0 ? 0 : 1,
    across = along === 0 ? 1 : 0;
  const cut = input.originMm[along],
    cross = input.originMm[across];
  const width = input.widthMm / 2;
  const fits = input.pages.filter((p) => {
    const [a, b] = hull(p.local, axis),
      [u, v] = hull(p.local, axis === 0 ? 2 : 0);
    const at = p.nativeMm[along],
      other = p.nativeMm[across];
    const low = a * metreMm + at,
      high = b * metreMm + at;
    // This edge must actually be a shared native page seam. A logically
    // adjacent address whose original patch stops short cannot qualify.
    if (sign < 0 ? high !== cut || low > cut - collarMm : low !== cut || high < cut + collarMm)
      return false;
    return u * metreMm + other <= cross - width && v * metreMm + other >= cross + width;
  });
  return fits.length === 1 ? fits[0] : undefined;
}

/** @param axis - World X/Z normal. @param out - Travels from this half to its peer.
 * @param topMm - Actual pavement level. @param widthMm - Independently measured clear width.
 * @param id - Stable SDK recipient key. @returns Opposed pose at the same road-local origin. */
function makePort(
  axis: Axis,
  out: Sign,
  topMm: number,
  widthMm: number,
  id: AttachmentPort["id"],
): AttachmentPort {
  const q = Math.SQRT1_2;
  return {
    id,
    part: pavement,
    contract,
    version: 1,
    required: true,
    tolerance: 0.001,
    pose: {
      position: [0, topMm / metreMm, 0],
      rotation: axis === 0 ? [0, out * q, 0, q] : out > 0 ? [0, 0, 0, 1] : [0, 1, 0, 0],
    },
    clearance: {
      min: [-widthMm / (2 * metreMm), 0, 0],
      max: [widthMm / (2 * metreMm), headroomMm / metreMm, collarMm / metreMm],
    },
  };
}

/** Join evidence from two *unchanged* ground excerpts in their common
 * small seam frame. Their shared limiting edge may meet, but no new faces
 * are emitted to cover a gap. @param a - Lower stream. @param b - Upper
 * stream. @returns A bounded indexed read of both original inputs. */
function groundedPair(a: RouteMesh, b: RouteMesh): RouteMesh {
  const n = a.positions.length / 3;
  const positions = new Float32Array(a.positions.length + b.positions.length);
  const indices = new Uint16Array(a.indices.length + b.indices.length);
  positions.set(a.positions);
  positions.set(b.positions, a.positions.length);
  indices.set(a.indices);
  for (let i = 0; i < b.indices.length; i++)
    indices[a.indices.length + i] = Number(b.indices[i]) + n;
  return { positions, indices };
}

/** @param input - Two authenticated original neighbors and the one native road.
 * @param seats - Optional portable preparation on the existing ComputePool; advisory only.
 * @param signal - Lifetime. @param current - Exact captured original revision.
 * @returns Small digest of both reciprocal native interfaces. No World write,
 * geometry rewriting, or claim that two unrelated assets meet at the cut. */
export async function measureRegionalThroughSeam(
  input: SeamInput,
  seats: PrepareRoadSeats | undefined,
  signal: AbortSignal,
  current: () => boolean,
): Promise<RegionalThroughSeam | undefined> {
  signal.throwIfAborted();
  const axis = input.edge.axis === 0 ? 0 : 2;
  const lower = incidentPage(input, axis, -1),
    upper = incidentPage(input, axis, 1);
  const validTiers = (value: readonly SeamTier[]) =>
    value.length === 2 && value[0]?.level === 0 && value[1]?.level === 2;
  if (
    !lower ||
    !upper ||
    !current() ||
    !validTiers(input.tiers) ||
    (input.upperTiers && !validTiers(input.upperTiers))
  )
    return;
  const along = input.edge.axis,
    across = along === 0 ? 1 : 0;
  // Native address ownership must really be incident to the same
  // semantic edge. Exact geometry does not legitimize relabeling a matched
  // floating rectangle as an aperture for unrelated coarse regions.
  const coarse = (page: Cell, i: 0 | 1) => Math.floor((page[i] * frontierSide) / discoverySide);
  if (
    upper.cell[along] !== lower.cell[along] + 1 ||
    upper.cell[across] !== lower.cell[across] ||
    upper.cell[along] * frontierSide !== input.edge.cut ||
    ([0, 1] as const).some(
      (i) =>
        coarse(lower.cell, i) !== input.edge.lower[i] ||
        coarse(upper.cell, i) !== input.edge.upper[i],
    )
  )
    return;
  const work = [];
  let bytes = 0;
  for (const [i, page] of [lower, upper].entries()) {
    const sign = halves[i],
      id = portIds[i];
    if (sign === undefined || !id) return;
    const rect = patch(axis, sign, input.widthMm);
    if (!rect) return;
    // Exact signed millimetre differences first; never pass a distant
    // absolute coordinate through Float32 when re-examining a tight collar.
    const x = (page.nativeMm[0] - input.originMm[0]) / metreMm;
    const z = (page.nativeMm[1] - input.originMm[1]) / metreMm;
    const geometry = rebaseMesh(page.ground.geometry, x, z);
    const collision = rebaseMesh(page.ground.collision, x, z);
    if (!geometry || !collision) return;
    const rebased = { geometry, collision };
    const ground = excerptPair(rebased, rect);
    if (!ground) return;
    bytes += sheetBytes(rebased) + sheetBytes(ground);
    work.push({ page, sign, id, rect, ground });
  }
  if (seats) {
    // Two self-contained transfers use existing stateless seat prep; a 2m
    // hypothetical clearance gauge tests flat support, it adds no pier/body.
    const ok = await Promise.all(
      work.map(async ({ ground, page, sign }) => {
        const cap = input.bedMm + 2 * collarMm;
        const at = (side: number): Vec3 => (axis === 0 ? [side, cap, 0] : [0, cap, side]);
        const id = parseDurableId("regionseam-seat:" + String(sign < 0 ? "lower" : "upper"), "");
        const rows = await seats(
          {
            catalog: input.catalog,
            survey: page.hash,
            capsMm: [cap],
            feet: [
              {
                seat: {
                  frame: input.frame,
                  id,
                  deckId: input.roadSource,
                  foundationId: input.terrainOwner,
                  kind: "abutment",
                  widthMm: input.widthMm,
                  fromMm: at(sign < 0 ? -collarMm : 0),
                  toMm: at(sign < 0 ? 0 : collarMm),
                },
                foundation: { id: input.terrainOwner, frame: input.frame, kind: "soil", ...ground },
              },
            ],
          },
          signal,
          current,
        );
        return rows[0]?.[0] === input.bedMm;
      }),
    ).catch(() => undefined);
    signal.throwIfAborted();
    if (!ok || !ok.every(Boolean) || !current()) return;
    // At most one private wire copy per half plus a bounded row/options header.
    bytes += work.reduce((n, item) => n + sheetBytes(item.ground) + 2048, 0);
  }
  const aGround = work[0]?.ground,
    bGround = work[1]?.ground;
  const pairedGround = input.upperTiers &&
    aGround &&
    bGround && {
      geometry: groundedPair(aGround.geometry, bGround.geometry),
      collision: groundedPair(aGround.collision, bGround.collision),
    };
  if (input.upperTiers && !pairedGround) return;
  if (pairedGround) bytes += sheetBytes(pairedGround);
  const result: EdgeSide[] = [];
  for (const { page, sign, id, rect, ground } of work) {
    const pavementProof = [];
    const out = sign === -1 ? 1 : -1;
    for (const tier of sign === 1 ? (input.upperTiers ?? input.tiers) : input.tiers) {
      signal.throwIfAborted();
      const road = excerptPair(tier.layer, rect);
      if (
        !road ||
        !supportedNativeDeck(
          { id: input.roadSource, frame: input.frame, ...road },
          { id: input.terrainOwner, frame: input.frame, ...ground },
          rect,
          input.bedMm / metreMm,
          signal,
        )
      )
        return;
      bytes += sheetBytes(road);
      if (pairedGround) {
        // A one-owner through alias must never authorize a second deck on
        // already occupied land. Both genuine half assets must physically
        // terminate: the actual outward 125mm collar is empty at every tier.
        const end = measurePavementEnd(
          {
            rimM: [0, (input.bedMm + thicknessMm) / metreMm, 0],
            axis,
            outward: out,
            widthMm: input.widthMm,
            headroomMm,
            bedM: input.bedMm / metreMm,
          },
          tier.layer,
          pairedGround,
          signal,
        );
        if (end.kind !== "Measured") return;
        bytes += sheetBytes(end.pavement) + sheetBytes(end.ground);
      }
      pavementProof.push({ level: tier.level, draw: await sheetHashes(road) });
    }
    // supportedNativeDeck certifies *closed* rectangular coverage, including
    // limiting sections at the cut in both streams (see coverage.ts). The
    // two independently indexed halves therefore meet the same physical rim.
    result.push({
      region: sign === -1 ? input.edge.lower : input.edge.upper,
      page: page.cell,
      nativeMm: page.nativeMm,
      direction: out,
      port: makePort(axis, out, input.bedMm + thicknessMm, input.widthMm, id),
      originalTerrain: page.hash,
      ground: await sheetHashes(ground),
      pavement: pavementProof,
    });
  }
  const [a, b] = result;
  if (!a || !b || !current()) return;
  const authority = {
    edition,
    ...(input.upperTiers && { separatelyTerminated: true as const }),
    frame: input.frame,
    edge: input.edge,
    originMm: [input.originMm[0], input.bedMm + thicknessMm, input.originMm[1]] as Vec3,
    bedMm: input.bedMm,
    clearMm: { width: input.widthMm, height: headroomMm, collar: collarMm },
    sides: [a, b],
  } as const;
  const shared = await canonicalHash({
    ...authority,
    catalog: input.catalog,
    carrier: input.terrainOwner,
    obligation: input.commitment,
  });
  return current() ? { evidence: freezeData({ ...authority, shared }), bytes } : undefined;
}
