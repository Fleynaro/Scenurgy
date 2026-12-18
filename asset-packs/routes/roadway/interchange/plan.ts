import { offset, routeFrame } from "../../core/index";
import type { Point, RoutePath, RoutePort } from "../../core/index";
import { bridgeSettings } from "../../bridges/index";
import type { BridgeStructure } from "../../bridges/index";
import { roadPorts, roadSection, roadSettings } from "../section";
import type { RoadSettings } from "../section";

/** Only shape and marking dimensions vary per edge; the assembly's common
 * palette is an explicit constraint, never a discarded per-arm request. */
const sectionKeys = [
  "lanes",
  "laneWidth",
  "shoulder",
  "walkLeft",
  "walkRight",
  "opposing",
  "crossing",
  "phase",
  "stripe",
  "gap",
  "dash",
  "edgeLine",
  "doubleLine",
  "reflectorPitch",
  "seed",
  "holes",
  "holeDepth",
  "holeSize",
  "crackDensity",
] as const;
const structureKeys = [
  "depth",
  "girderDepth",
  "girderCount",
  "piers",
  "pierWidth",
  "shaftSpread",
  "footY",
  "railHeight",
  "railRows",
  "panelLength",
  "trussHeight",
  "member",
] as const;
type Section = Partial<Pick<RoadSettings, (typeof sectionKeys)[number]>>;
type Span = Pick<BridgeStructure, (typeof structureKeys)[number]>;
/** A degree-one node is an exposed endpoint. Other nodes own actual
 * intersection pavement and trim every incident arm before it reaches them. */
export interface RoadNode {
  /** Stable address. */ readonly id: string;
  /** Centre XYZ metres, independent of upstream terrain. */ readonly at: Point;
  /** Optional centre-line setback (m), otherwise calculated from local angles. */ readonly setback?: number;
  /** Outer radius of the mountable roundabout apron (m); absent for ordinary crossings. */
  readonly roundaboutRadius?: number;
  /** Curved outer kerbs with tapered radial entrances, not a mini retaining the fan envelope. */
  readonly roundaboutAnnular?: true;
  /** Ordered incoming/outgoing edge IDs of a separately channelled right turn. */
  readonly rightTurn?: readonly [string, string];
  /** If set, add a central shaft down to this Y. */ readonly footY?: number;
}
/** Each directed link owns precisely one circular plan arc and cubic elevation transition. */
export interface RoadLink {
  /** Stable local road address. */ readonly id: string;
  /** Source node. */ readonly from: string;
  /** Destination node. */ readonly to: string;
  /** Signed turn in degrees. Zero is the direct chord. */ readonly bend?: number;
  /** Explicit one-way traffic from source to destination. Directional paint
   * follows the trimmed profile when enabled, independent of lane count. */
  readonly oneWay?: boolean;
  /** Treat a straight chord as the centre of the complete right-of-way.
   * The carriageway may shift, but the measured plot edges remain fixed. */
  readonly centreReserve?: boolean;
  /** Optional occurrence-specific section/marking controls. */ readonly section?: Section;
  /** Explicit structure below this edge. Omission never authorizes a crossing. */ readonly bridge?: Span;
}
/** Editable network graph. Crossing lines are not implicit junctions. */
export interface RoadNetwork {
  /** Demand-side anchor positions. */ readonly nodes: readonly RoadNode[];
  /** Named connections and their material-independent profile edits. */ readonly edges: readonly RoadLink[];
  /** Free height above lower courses, measured to the upper soffit. */ readonly clearance?: number;
}
/** Computed mouth ownership, independent of any load order. */
export interface PlannedNode extends RoadNode {
  /** Circular trim distance, zero only at a terminal. */ readonly radius: number;
}
/** Cutting is resolved before surface generation so no junction overlays
 * untrimmed lanes or their wheel contacts. */
export interface PlannedLink {
  /** Original director connection. */ readonly edge: RoadLink;
  /** Bounded centre line after clipping. */ readonly path: RoutePath;
  /** Resolved shared material and occurrence-specific section. */ readonly p: RoadSettings;
  /** Exposed start or junction. */ readonly from: PlannedNode;
  /** Exposed end or junction. */ readonly to: PlannedNode;
  /** Endpoints measured on the clipped curve. */ readonly ports: readonly RoutePort[];
}
const rad = Math.PI / 180;
const tau = 2 * Math.PI;
const token = (v: unknown) => typeof v === "string" && /^[A-Za-z][A-Za-z0-9_-]{0,22}$/u.test(v);
/** @param data - Untrusted field. @param keys - Allowed domain. Reject
 * unknown fields instead of quietly dropping a director's constraint. */
function fields(data: unknown, keys: readonly string[]) {
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new RangeError("Expected graph record");
  for (const key of Object.keys(data))
    if (!keys.includes(key)) throw new RangeError("Unsupported graph field " + key);
}
/** @param values - Numeric section or structure overrides. @param keys -
 * Supported numeric keys. JSON null must not silently become the default. */
function numeric(values: unknown, keys: readonly string[]) {
  fields(values, keys);
  if (!Object.values(values as Record<string, unknown>).every(Number.isFinite))
    throw new RangeError("Expected finite section controls");
}
/** @param data - Plain graph. @returns Bounded schema or explicit refusal.
 * Operation budgets below constrain generated work independently of JSON size. */
export function readNetwork(data: unknown): RoadNetwork {
  fields(data, ["nodes", "edges", "clearance"]);
  const graph = data as RoadNetwork;
  if (
    !Array.isArray(graph.nodes) ||
    !Array.isArray(graph.edges) ||
    graph.nodes.length < 2 ||
    graph.nodes.length > 96 ||
    graph.edges.length < 1 ||
    graph.edges.length > 128
  )
    throw new RangeError("Expected 2–96 nodes and 1–128 edges per assembly");
  if (
    graph.clearance !== undefined &&
    (!Number.isFinite(graph.clearance) || graph.clearance < 0.5 || graph.clearance > 20)
  )
    throw new RangeError("Invalid crossing clearance");
  const names = new Set<string>();
  for (const n of graph.nodes as readonly RoadNode[]) {
    fields(n, ["id", "at", "setback", "footY", "roundaboutRadius", "roundaboutAnnular", "rightTurn"]);
    const position: readonly number[] = n.at;
    if (
      !token(n.id) ||
      names.has(n.id) ||
      !Array.isArray(position) ||
      position.length !== 3 ||
      !position.every((c: number) => Number.isFinite(c) && Math.abs(c) <= 1024)
    )
      throw new RangeError("Invalid or duplicate road node");
    if (
      n.setback !== undefined &&
      (!Number.isFinite(n.setback) || n.setback < 0.2 || n.setback > 150)
    )
      throw new RangeError("Invalid node setback");
    if (n.footY !== undefined && (!Number.isFinite(n.footY) || n.footY > n.at[1] - 1))
      throw new RangeError("Invalid node footing");
    if (n.roundaboutRadius !== undefined && (!Number.isFinite(n.roundaboutRadius) ||
        n.roundaboutRadius < 1.80 || n.roundaboutRadius > 30 || n.footY !== undefined))
      throw new RangeError("Invalid roundabout radius or footing at " + n.id);
    if (n.roundaboutAnnular !== undefined && (n.roundaboutAnnular !== true || n.roundaboutRadius === undefined))
      throw new RangeError("An annular junction needs a declared roundabout radius at " + n.id);
    if (n.rightTurn !== undefined && (!Array.isArray(n.rightTurn) || n.rightTurn.length !== 2 ||
        !n.rightTurn.every(token) || n.rightTurn[0] === n.rightTurn[1] ||
        n.roundaboutRadius !== undefined || n.footY !== undefined))
      throw new RangeError("A channelized turn needs two distinct at-grade edges at " + n.id);
    names.add(n.id);
  }
  const ids = new Set<string>();
  for (const e of graph.edges as readonly RoadLink[]) {
    fields(e, ["id", "from", "to", "bend", "oneWay", "centreReserve", "section", "bridge"]);
    if (e.centreReserve !== undefined && (typeof e.centreReserve !== "boolean" ||
        (e.centreReserve && (e.bridge || e.bend))))
      throw new RangeError("Reserved axes require straight non-bridge sections");
    if (e.oneWay !== undefined && typeof e.oneWay !== "boolean")
      throw new RangeError("Expected a boolean one-way flag");
    if (!token(e.id) || ids.has(e.id) || !names.has(e.from) || !names.has(e.to) || e.from === e.to)
      throw new RangeError("Invalid, missing or duplicate road edge");
    if (e.bend !== undefined && (!Number.isFinite(e.bend) || Math.abs(e.bend) > 210))
      throw new RangeError("Invalid arc bend");
    if (e.section !== undefined) numeric(e.section, sectionKeys);
    if (e.bridge !== undefined) {
      numeric(e.bridge, structureKeys);
      bridgeSettings(e.bridge);
    }
    ids.add(e.id);
  }
  for (const n of graph.nodes as readonly RoadNode[]) if (n.rightTurn) {
    const incident = graph.edges.filter(e => e.to === n.id || e.from === n.id);
    if ((incident.length < 3 || incident.length > 4) || incident.some(e => e.bridge || e.oneWay || e.bend) ||
        n.rightTurn.some(id => !incident.some(e => e.id === id)))
      throw new RangeError("A channelized right turn needs an undivided T or cross junction at " + n.id);
  }
  return graph;
}
/** @param graph - Directed graph. @param common - Common wearing course.
 * @returns Measured arms and intersection set. A radius is derived from
 * the most acute incident angle; real trimmed edges are checked again
 * during assembly because curved approaches may return to the same hub. */
export function planNetwork(graph: RoadNetwork, common: RoadSettings) {
  const doc = readNetwork(graph);
  const nodes = new Map(
    doc.nodes.map((node) => [node.id, { node, arms: [] as { heading: number; half: number }[] }]),
  );
  const lines = doc.edges.map((edge) => {
    const from = nodes.get(edge.from),
      to = nodes.get(edge.to);
    if (!from || !to) throw new RangeError("Missing junction");
    const a = from.node.at,
      b = to.node.at;
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      chord = Math.hypot(dx, dz);
    if (chord < 0.01) throw new RangeError("Coincident plan endpoints need a separate connector");
    // A per-edge one-way declaration replaces the common divider default
    // but must never silently override a conflicting local traffic profile.
    if (edge.oneWay && edge.section?.opposing)
      throw new RangeError("One-way edge cannot have opposing lanes");
    const p = roadSettings({ ...common, ...(edge.oneWay && { opposing: 0 }), ...edge.section });
    const { left, right } = roadSection(p),
      half = edge.centreReserve ? (right - left) / 2 : Math.max(-left, right);
    if (edge.bridge && p.walkLeft !== p.walkRight)
      throw new RangeError("Deck needs a centered section or a lateral adapter");
    const angle = (edge.bend ?? 0) * rad,
      h = angle / 2;
    // For a circular arc, the chord bisects the total deflection. Recover
    // arc length and its initial tangent *before* cutting either end.
    const heading = Math.atan2(dx, dz) - h,
      length = chord * (h === 0 ? 1 : h / Math.sin(h));
    from.arms.push({ heading, half });
    to.arms.push({ heading: heading + angle + Math.PI, half });
    return { edge, p, a, b, heading, length, angle };
  });
  const hubs = new Map<string, PlannedNode>();
  for (const { node, arms } of nodes.values()) {
    if (!arms.length) throw new RangeError("Isolated anchor " + node.id);
    if (arms.length === 1) {
      if (node.setback !== undefined || node.footY !== undefined || node.roundaboutRadius !== undefined)
        throw new RangeError("Terminal is not a supported hub");
      hubs.set(node.id, { ...node, radius: 0 });
      continue;
    }
    if (node.roundaboutRadius !== undefined && (arms.length < 3 || arms.length > 4))
      throw new RangeError("Roundabout needs three or four road approaches at " + node.id);
    if (arms.length > 16) throw new RangeError("Split high-degree junctions before building");
    const angles = arms.map((a) => ((a.heading % tau) + tau) % tau).sort((a, b) => a - b);
    let smallest = Math.PI / 2;
    for (const [i, a] of angles.entries()) {
      const b = angles[(i + 1) % angles.length] ?? a;
      smallest = Math.min(smallest, b + (i === angles.length - 1 ? tau : 0) - a);
    }
    if (smallest < 3 * rad)
      throw new RangeError("Converging mouths need an upstream split at " + node.id);
    const outer = Math.max(...arms.map((a) => a.half));
    const radius = node.setback ?? outer / Math.tan(smallest / 2) + 1.25;
    hubs.set(node.id, { ...node, radius });
  }
  let count = 0;
  const spans: PlannedLink[] = lines.map(({ edge, p, a, b, heading, length, angle }) => {
    const from = hubs.get(edge.from),
      to = hubs.get(edge.to);
    if (!from || !to) throw new RangeError("Missing planned hub");
    const run = length - from.radius - to.radius;
    if (run < 2) throw new RangeError("No room for clipped span " + edge.id);
    const start = from.radius / length;
    const first = routeFrame(
      { origin: a, length, heading: heading / rad, bend: angle / rad },
      start,
    );
    // Use the surveyed frame on both the straight and its reversed hub
    // arm. Contact, ports, wear and geometry now share the same translation.
    const origin = edge.centreReserve ? offset(first, (p.walkLeft - p.walkRight) / 2) : first.center;
    // Re-ease elevation on the shortened interval. Both transverse planes
    // are level even when the *interior* of the link climbs steeply.
    const path = {
      origin,
      heading: (heading + start * angle) / rad,
      length: run,
      bend: ((angle / rad) * run) / length,
      rise: b[1] - a[1],
      easing: 1,
    };
    count += Math.max(2, Math.ceil(run / 2), Math.ceil(Math.abs(path.bend) / 2.5));
    if (count > 4096) throw new RangeError("Route survey budget exceeded");
    const ports = roadPorts(path, p);
    return { edge, p, path, from, to, ports };
  });
  return { nodes: [...hubs.values()], spans, clearance: doc.clearance ?? 4.5 };
}
