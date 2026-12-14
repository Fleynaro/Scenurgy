import { canonicalHash } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  densePageBytes,
  frontierDisplayKeyBytes,
  frontierPacketBytes,
  frontierSide,
  issuedCollector,
  planSiteFrontier,
  roadSurface,
  supportsDryApproaches,
  supportsFrontierArms,
  verifyFrontierStock,
  visitPad,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { literalScale as L } from "@scenurgy/settlement-pack/transport/literal-exact";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { respectsPatchHeight, type Face } from "@scenurgy/generation/routes/mesh";
import type { WorldJournal } from "@scenurgy/world";
import { readSiteSurfaces } from "../../../rendering/site/physical-surfaces";
import { observeRoadObstructions } from "../../../rendering/site/transport/clearance";
import { sheetHashes, splitCollectorSheets } from "../../../rendering/site/transport/streams";
import { siteForLock } from "../../site-installation";
import { fixtureSitePrefix } from "../sidewalk-fixtures/custody";
import { box, full, Survey, type Section } from "./native";

/** Ask about one OCCUPIED station edge, never a free or constructible port. */
export interface CollectorJoint {
  readonly zone: string;
  readonly pair: readonly [Cell, Cell];
  /** Per lane, including its own share of any divider. */ readonly minimumLaneMm: number;
  /** Per footway, excluding the entire flush kerb. */ readonly minimumWalkMm: number;
  /** Horizontal length on EACH side where the indexed ground must be flat.
   * This is not the depth of a proposed bridge or the thickness of a slab. */
  readonly bearingMm: number;
}
const page = (p: Cell): Cell => [Math.floor(p[0] / frontierSide), Math.floor(p[1] / frontierSide)];

// Addresses alone grant nothing: re-read the locally issued district,
// typed direction mask, adjoining station and original landing claims.
function locate(field: SiteFrontier, ask: CollectorJoint) {
  const { plan, growth } = field,
    { cellSize: pitch, districts } = plan;
  const [a, b] = ask.pair,
    grid = plan.blockStreets?.find((r) => r.zone === ask.zone);
  if (
    !growth ||
    !grid ||
    !grid.transverseLane ||
    !districts?.some((d) => d.zone === ask.zone && d.port === grid.port) ||
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1
  )
    return;
  const axis = a[0] !== b[0] ? 0 : 1,
    across = axis === 0 ? 1 : 0;
  const [lo, hi] = a[axis] < b[axis] ? [a, b] : [b, a];
  const base = page(lo),
    other = page(hi),
    band = lo[across] - base[across] * frontierSide;
  // Soil quads belong to their low station. At offset zero, half the
  // proposed width could come from an unexamined third page.
  if (base[axis] === other[axis] || band === 0 || !Number.isSafeInteger(pitch * 2)) return;
  const first = issuedCollector(field, ...lo),
    second = issuedCollector(field, ...hi);
  if (
    !first ||
    !second ||
    first.crosswalk ||
    second.crosswalk ||
    Boolean(first.junction) === Boolean(second.junction)
  )
    return;
  const hub = first.junction ? first : second,
    straight = first.junction ? second : first;
  const turn = (axis === 0 ? 1 : 0) + (first.junction ? 0 : 2);
  const through = hub.axis === axis,
    junction = first.junction ? lo : hi;
  if (
    !grid.rows.slice(1, -1).includes(junction[hub.axis]) ||
    !grid.columns.includes(junction[hub.axis === 0 ? 1 : 0])
  )
    return;
  if (
    !hub.junction ||
    !(hub.junction.arms & (1 << turn)) ||
    straight.axis !== axis ||
    (through ? hub.lane : hub.junction.transverse.lane) !== straight.lane ||
    hub.kerb !== straight.kerb
  )
    return;

  const bed = field.sample(...lo).y;
  const inCollar = (x: number, z: number) => {
    const q = axis === 0 ? x : z,
      r = axis === 0 ? z : x;
    return q >= lo[axis] && q <= hi[axis] && Math.abs(r - lo[across]) <= 1;
  };
  if (districts.some((d) => inCollar(...d.front) || !visitPad(d.item, (x, z) => !inCollar(x, z))))
    return;
  for (const cell of [lo, hi])
    for (const offset of [-1, 0, 1]) {
      const t = field.sample(
        cell[0] + (axis === 0 ? 0 : offset),
        cell[1] + (axis === 0 ? offset : 0),
      );
      if (
        t.excluded ||
        t.water ||
        t.bridge ||
        (!offset && (!t.road || t.port !== grid.port || t.y !== bed))
      )
        return;
    }
  const lane = straight.lane,
    rim = pitch / 2,
    center = (band + 0.5 - frontierSide / 2) * pitch;
  const s: Section = {
    axis: axis === 0 ? 0 : 2,
    center,
    lane,
    walk: rim - lane,
    top: Math.fround(roadSurface(bed, false)),
    bed: Math.fround(bed),
  };
  // Require actual delivered cuts, not a decimal profile that would permit
  // a slightly narrower walk on one side after packing to Float32.
  const width = [-1, 1].map((sign) => {
    const cut = sign * (Math.fround(center + sign * lane) - center);
    const edge = sign * (Math.fround(center + sign * (lane + straight.kerb)) - center);
    return { sign, cut, edge, clear: rim - edge };
  });
  if (
    width.some(
      (w) =>
        w.cut * 1000 < ask.minimumLaneMm || w.clear * 1000 < ask.minimumWalkMm || w.edge <= w.cut,
    )
  )
    return;
  return {
    lo,
    hi,
    through,
    turn,
    s,
    width,
    pitch,
    rim,
    port: grid.port,
    hubLow: Boolean(first.junction),
    seat: ask.bearingMm / 1000,
  };
}

type Joint = NonNullable<ReturnType<typeof locate>>;
type Excerpt = NonNullable<ReturnType<typeof splitCollectorSheets>>;

// The receiver already matched the actual indexed draw to all contact
// corners in ordinal order. Recover labelled bands without copying or
// replacing either stream. In particular a T's unpainted return has
// continuous solid geometry but cannot pass the carriageway test.
function panelKind(j: Joint, hub: boolean, key: string) {
  if (!hub) {
    if (key.startsWith("lane.")) return "road";
    if (key.startsWith("walk.")) return "walk";
    if (key.startsWith("kerb.")) return "kerb";
    return;
  }
  if (key.startsWith("junction." + String(j.turn) + ".crossing.")) return "road";
  if (!key.startsWith("junction.corner.")) return;
  if (key.endsWith(".walk")) return "walk";
  if (key.endsWith(j.through ? ".through" : ".branch")) return "kerb";
  return;
}
function strips(data: readonly Face[], split: Excerpt, j: Joint, hub: boolean) {
  const bands: { road: Face[]; walk: Face[]; kerb: Face[] } = { road: [], walk: [], kerb: [] };
  let cursor = 0;
  for (const part of split.selected) {
    const key = part.part.split(".").slice(4).join(".");
    const kind = panelKind(j, hub, key);
    if (kind)
      for (let i = cursor; i < cursor + part.faceCount; i++) {
        const face = data[i];
        if (!face) return;
        bands[kind].push(face);
      }
    cursor += part.faceCount;
  }
  return cursor === data.length ? bands : undefined;
}

async function inspectPage(
  field: SiteFrontier,
  j: Joint,
  low: boolean,
  survey: Survey,
  signal: AbortSignal,
) {
  const at = low ? j.lo : j.hi,
    p = page(at),
    { s, pitch, seat, rim } = j;
  if (field.growth?.plots(p).length) return;
  const near = buildFrontierBlock(field, p).geometry,
    far = buildFrontierBlock(field, p, "far").geometry;
  if (
    !near ||
    !far ||
    !verifyFrontierStock(field, p, near) ||
    !verifyFrontierStock(field, p, far) ||
    !supportsFrontierArms(field, p, near)
  )
    return;
  const native = await readSiteSurfaces(
    near,
    { size: frontierSide, cellSize: pitch, placed: [] },
    signal,
    undefined,
    densePageBytes,
  );
  const body = native?.contacts[0];
  if (
    !body ||
    body.owner !== null ||
    native.contacts.length !== 1 ||
    !supportsDryApproaches(field, near, body, p)
  )
    return;
  const bytes =
    Math.max(frontierPacketBytes(near), frontierPacketBytes(far)) +
    frontierDisplayKeyBytes(near) +
    body.positions.byteLength +
    body.indices.byteLength;
  if (bytes > densePageBytes) return;

  const seam = (low ? 1 : -1) * frontierSide * rim,
    from = low ? seam - seat : seam,
    to = low ? seam : seam + seat;
  const rectangle = box(s, from, to);
  const station = low ? box(s, seam - pitch, seam) : box(s, seam, seam + pitch);
  const support = box(s, seam - seat, seam + seat);
  const fingerprints = [];
  for (const detail of [near, far]) {
    signal.throwIfAborted();
    const read = splitCollectorSheets(detail, body, at);
    if (!read) return;
    const other = observeRoadObstructions(detail, [body], signal, false, true, read.selected);
    if (
      !other ||
      typeof other === "string" ||
      other.some(
        ({ span }) =>
          span.max[0] * L > rectangle.x0 &&
          span.min[0] * L < rectangle.x1 &&
          span.max[2] * L > rectangle.z0 &&
          span.min[2] * L < rectangle.z1,
      )
    )
      return;
    for (const channel of ["geometry", "collision"] as const) {
      const path = survey.read(read.sheets.path[channel], station);
      if (!path) return;
      const groups = strips(path.faces, read, j, low === j.hubLow);
      if (!groups) return;
      for (const { sign, cut, edge } of j.width) {
        const solid = (parts: Face[], a: number, b: number) =>
          full(parts, box(s, from, to, sign > 0 ? a : -b, sign > 0 ? b : -a), s.top);
        if (
          !solid(groups.road, 0, cut) ||
          !solid(groups.kerb, cut, edge) ||
          !solid(groups.walk, edge, rim)
        )
          return;
      }
      // The lower page alone owns the complete ground quad across the
      // seam. A matching grade at first centres cannot prove a flat seat.
      if (low) {
        const soil = survey.read(read.sheets.ground[channel], support);
        if (
          !soil ||
          !full(soil.faces, support, s.bed) ||
          soil.faces.some((f) => !respectsPatchHeight(f, support, s.bed * L, "atMost"))
        )
          return;
      }
    }
    fingerprints.push([
      await sheetHashes(read.sheets.path),
      ...(low ? [await sheetHashes(read.sheets.ground)] : []),
    ]);
  }
  return { page: p, bytes, fingerprints };
}

/** @param journal - Exact live or recovered single-birth owner.
 * @param request - A junction and its previously attached straight neighbour, in either order.
 * @param signal - Shared cancellation fence. @returns A non-transferable readout
 * of the mated wheel and foot apertures, never permission to attach anything.
 * Fail closed on missing member, non-level seat, partial window or stale source. */
export async function inspectCollectorJoint(
  journal: WorldJournal,
  request: CollectorJoint,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const tuple = (p: unknown): boolean => Array.isArray(p) && p.length === 2;
  const address = (p: Cell) =>
    tuple(p) && [p[0], p[1]].every((v) => Number.isSafeInteger(v) && Math.abs(v) < 2 ** 24);
  const raw: unknown = request;
  if (
    !raw ||
    !tuple(request.pair) ||
    !address(request.pair[0]) ||
    !address(request.pair[1]) ||
    typeof request.zone !== "string" ||
    request.zone.length > 32 ||
    ![request.minimumLaneMm, request.minimumWalkMm, request.bearingMm].every(
      (n) => Number.isSafeInteger(n) && n > 0,
    ) ||
    request.bearingMm < 250 ||
    request.bearingMm > 1000 ||
    request.bearingMm % 125
  )
    return;
  const [a, b] = request.pair;
  const d: CollectorJoint = {
    zone: request.zone,
    minimumLaneMm: request.minimumLaneMm,
    minimumWalkMm: request.minimumWalkMm,
    bearingMm: request.bearingMm,
    pair: [
      [a[0], a[1]],
      [b[0], b[1]],
    ],
  };
  const snapshot = journal.snapshot(),
    root = fixtureSitePrefix(journal, snapshot);
  if (!root) return;
  const { head, view } = snapshot,
    current = () => journal.head() === head && journal.read() === view && !signal.aborted;
  const kit = await siteForLock(head.catalog);
  if (!current()) return;
  const original = await restoreSite(root.source, undefined, kit);
  if (!current()) return;
  const field = planSiteFrontier(original.request, original.plan, kit.stock, kit);
  if (field.kind !== "Planned" || !current()) return;
  const j = locate(field, d);
  if (!j) return;
  const survey = new Survey();
  const lower = await inspectPage(field, j, true, survey, signal);
  if (!lower || !current()) return;
  const upper = await inspectPage(field, j, false, survey, signal);
  if (!upper || !current()) return;
  const pair = [j.lo, j.hi] as const;
  const policy = "mated-collector/1";
  const fingerprint = await canonicalHash({
    policy,
    lock: head.catalog,
    world: head.world,
    timeline: head.timeline,
    owner: root.surface.owner,
    source: root.surface.recipe.digest,
    zone: d.zone,
    port: j.port,
    pair,
    seat: d.bearingMm,
    lower,
    upper,
  });
  if (!current()) return;
  return {
    kind: "AlreadyJoined" as const,
    owner: root.surface.owner,
    pair,
    port: j.port,
    axis: j.s.axis,
    top: j.s.top,
    bed: j.s.bed,
    lanes: j.width.map((w) => w.cut),
    clearWalks: j.width.map((w) => w.clear),
    bearingMm: d.bearingMm,
    faces: 8192 - survey.remaining,
    bytes: [lower.bytes, upper.bytes],
    fingerprint,
    current,
  };
}
