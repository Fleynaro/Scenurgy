import { canonicalJson, parseDurableId } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { RampLayer } from "@scenurgy/generation/routes/ramp";
import { buildRoadBearing, type RoadBearing } from "./bearing";
import type { GroundedDistrictChoice } from "./grounded-district";
import { buildPlanarRoadDeck, type PlanarRoadDeck } from "./planar-deck";

export type Grounded = Extract<GroundedDistrictChoice, { kind: "Proposed" }>;
export type StockSource =
  | {
      readonly kind: "lane" | "junction";
      readonly owner: DurableId;
      readonly stock: PlanarRoadDeck;
    }
  | { readonly kind: "bearing"; readonly owner: DurableId; readonly stock: RoadBearing };

const limits = {
  maxBytes: 8192,
  maxDepth: 10,
  maxNodes: 512,
  maxArrayItems: 32,
  maxObjectFields: 20,
};
// Runtime records can arrive via structured clone. These tags do not
// themselves establish authority; never project a refused proof as a body.
const verified = (proof: { readonly kind: string }) => proof.kind === "Verified";
const point = (p: readonly number[]) =>
  Array.isArray(p) && p.length === 3 && p.every(Number.isSafeInteger);
const same = (a: unknown, b: unknown) => canonicalJson(a, limits) === canonicalJson(b, limits);

/** @param input - A stock-owned stream, not a view into a page or shared memory.
 * @param reference - Fresh output of the pinned edition, bounding all work.
 * @returns Byte identity including signed zero, index width and vertex order. */
function matches(input: unknown, reference: Float32Array | Uint16Array | Uint32Array) {
  return (
    (input instanceof Float32Array || input instanceof Uint16Array) &&
    input.constructor === reference.constructor &&
    input.buffer instanceof ArrayBuffer &&
    input.byteLength === input.buffer.byteLength &&
    input.length === reference.length &&
    input.every((n, i) => Object.is(n, reference[i]))
  );
}

/** @param source - Previously measured ramp or support.
 * @param reference - Independent rebuild, never a substitute for an absent stream.
 * @returns True only for both original streams, including visual information
 * not identified solely by the road choice's positional/indexed digest. */
function identical(source: RampLayer, reference: PlanarRoadDeck | RoadBearing) {
  const { geometry: draw, collision } = source;
  const pair = (a: RouteMesh, b: RouteMesh) =>
    matches(a.positions, b.positions) && matches(a.indices, b.indices);
  return (
    source.frame === reference.frame &&
    "version" in source &&
    source.version === reference.version &&
    pair(draw, reference.geometry) &&
    pair(collision, reference.collision) &&
    "id" in draw &&
    draw.id === reference.geometry.id &&
    "normals" in draw &&
    matches(draw.normals, reference.geometry.normals) &&
    "surfaces" in draw &&
    same(draw.surfaces, reference.geometry.surfaces) &&
    "mapping" in draw &&
    same(draw.mapping, reference.geometry.mapping) &&
    !("colors" in draw) &&
    !("skin" in draw)
  );
}

/** @param picked - The already measured physical support.
 * @returns The compact stock metadata that must survive a fresh build. */
function declaration({
  id,
  level,
  deckId,
  foundationId,
  parts,
  slots,
  attachments,
  lods,
}: RoadBearing) {
  return { id, level, deckId, foundationId, parts, slots, attachments, lods };
}

/** @param choice - A previously measured choice; no raw wire or planner input.
 * @returns Detached, exactly compared stock assembled before the first async yield.
 * No solver, bed lookup, candidate search, or authority check is repeated here. */
export function roadSources(choice: GroundedDistrictChoice): StockSource[] | undefined {
  if (choice.kind !== "Proposed") return;
  const { network, evidence } = choice.value;
  const { frame, links, stops, junctions = [] } = network;
  if (
    !verified(evidence) ||
    !links.length ||
    links.length > 12 ||
    junctions.length > 4 ||
    stops.length > 24 ||
    stops.some((s) => !point(s.atMm)) ||
    network.required.length > 32 ||
    evidence.paths.length > 32 ||
    evidence.paths.some((p) => p.length > 24) ||
    choice.beds.length + choice.supports.length !== links.length ||
    choice.junctionBeds.length + choice.junctionSupports.length !== junctions.length
  )
    return;
  parseDurableId(frame, "");
  const pending = new Map<DurableId, StockSource["kind"]>();
  const seen = new Set([frame]);
  const result: StockSource[] = [];
  const add = (row: StockSource) => {
    if (seen.has(parseDurableId(row.owner, ""))) return false;
    seen.add(row.owner);
    if (row.kind !== "bearing") pending.set(row.owner, row.kind);
    result.push(row);
    return true;
  };
  // v1 has a constant positive vertical thickness and exactly eight
  // welded corners. Derive the section from the measured lowest Y; the
  // full stock comparison then checks every corner and every face.
  let thickness: number | undefined;
  const deck = (
    owner: DurableId,
    kind: "lane" | "junction",
    mesh: RampLayer,
    fromMm: Vec3,
    toMm: Vec3,
    widthMm: number,
  ) => {
    const vertices = mesh.collision.positions;
    if (!(vertices instanceof Float32Array) || vertices.length !== 24) return false;
    let bottom = Infinity;
    for (let i = 1; i < vertices.length; i += 3) bottom = Math.min(bottom, Number(vertices[i]));
    const thicknessMm = Math.min(fromMm[1], toMm[1]) - 1000 * bottom;
    thickness ??= thicknessMm;
    if (thickness !== thicknessMm) return false;
    const stock = buildPlanarRoadDeck({ frame, fromMm, toMm, widthMm, thicknessMm });
    return identical(mesh, stock) && add({ owner, kind, stock });
  };
  const where = new Map(stops.map((s) => [s.id, s.atMm]));
  for (const { id, from, to, mesh } of links) {
    const a = where.get(from),
      b = where.get(to);
    if (!a || !b || !deck(id, "lane", mesh, a, b, network.widthMm)) return;
  }
  for (const { id, demand, mesh } of junctions) {
    // The root digest snapshots this small metadata before the async work.
    // Do not let an extra bulky field ride into structuredClone alongside it.
    if (demand.ports.length > 4 || demand.required.length > 12) return;
    canonicalJson(demand, limits);
    const [x, y, z] = demand.centreMm;
    const h = demand.sideMm / 2;
    if (!deck(id, "junction", mesh, [x - h, y, z], [x + h, y, z], demand.sideMm)) return;
  }
  // The member inventory must be one-to-one even when an ID is locally
  // legal on each of two independent support chains. A bed belongs to the
  // retained survey, never to this set of new structural stock.
  for (const bed of choice.beds)
    if (!verified(bed) || pending.get(bed.road) !== "lane" || !pending.delete(bed.road)) return;
  for (const bed of choice.junctionBeds)
    if (!verified(bed) || pending.get(bed.road) !== "junction" || !pending.delete(bed.road)) return;
  let left = 64;
  for (const chain of [...choice.supports, ...choice.junctionSupports]) {
    const id = "lane" in chain ? chain.lane : chain.junction;
    if (
      pending.get(id) !== ("lane" in chain ? "lane" : "junction") ||
      !pending.delete(id) ||
      !verified(chain.proof) ||
      !chain.proof.bearings.length ||
      chain.proof.bearings.length > left
    )
      return;
    left -= chain.proof.bearings.length;
    for (const { request, stock: measured, evidence: fit } of chain.proof.bearings) {
      if (
        request.frame !== frame ||
        request.deckId !== id ||
        !verified(fit) ||
        fit.bearing !== request.id ||
        fit.deck !== id ||
        fit.foundation !== request.foundationId
      )
        return;
      canonicalJson(request, limits);
      const stock = buildRoadBearing(request);
      if (
        !identical(measured, stock) ||
        !same(declaration(measured), declaration(stock)) ||
        !add({ kind: "bearing", owner: request.id, stock })
      )
        return;
    }
  }
  return pending.size ? undefined : result.sort((a, b) => (a.owner < b.owner ? -1 : 1));
}
