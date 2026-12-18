import type { Footway } from "../footway";
import type { DriveCut } from "../dropped-crossings";
import type { PriorityTableEnd } from "../priority-table";
import { admitRefuge, type RefugeEnd } from "../refuge-crossing";
import { addTurnHead, turnHeadEnd, type TurnHead } from "../turn-head";
import { RouteSkin } from "../../core/skin";
import { offset } from "../../core/index";
import type { RoutePort } from "../../core/index";
import { addBridge, bridgePalette, bridgeSettings } from "../../bridges/index";
import { roadPalette, roadSettings } from "../section";
import type { RoadEdits } from "../section";
import { Pavement } from "../paving";
import { exposurePalette, roadExposure, type RoadSurfaceLook } from "../exposure";
import { markings } from "../markings";
import { planNetwork } from "./plan";
import type { RoadNetwork } from "./plan";
import { addHub, hubPavedFootprint, surveyedRoundaboutRadius, surveyedSlipWidth } from "./hub";
import type { Mouth } from "./hub";
import { roundaboutPalette } from "./roundabout";
import { measuredWidth, shaftCell, verifyOverpasses } from "./verify";
import type { Cell } from "./verify";
import { guidewayCutters, motorPorts, raisedRailMotorPartition } from "./motor-bands";

export { planNetwork, readNetwork } from "./plan";
export type { RoadNetwork, RoadNode, RoadLink } from "./plan";
export { measuredWidth } from "./verify";

/** @param graph - The same editable cross-sections as the road builder.
 * @returns Ground sectors filled at the clipped mouths, without building meshes. */
export function junctionPavedFootprint(graph: RoadNetwork, edits: RoadEdits = {}) {
  const plan = planNetwork(graph, roadSettings(edits));
  const mouths = new Map<string, Mouth[]>();
  for (const { edge, from, to, ports, p } of plan.spans) {
    for (const [end, node] of [["start", from], ["end", to]] as const) {
      if (!node.radius) continue;
      const list = mouths.get(node.id) ?? [];
      list.push({ edge: edge.id, strips: ports.filter((p) => p.id === end || p.id.startsWith(end + ".")),
        ...(node.roundaboutAnnular && { roundaboutSection: p }) });
      mouths.set(node.id, list);
    }
  }
  return plan.nodes.flatMap((node) => {
    const outlets = mouths.get(node.id);
    return outlets ? hubPavedFootprint(node, outlets) : [];
  });
}

/** Survey the intended turn before the World planner trims the adjoining spans. */
export function offerChannelizedTurn(graph: RoadNetwork, edits: RoadEdits = {}) {
  const plan = planNetwork(graph, roadSettings(edits));
  const hubs = plan.nodes.filter(n => n.radius > 0);
  const node = hubs[0];
  if (!node?.rightTurn || hubs.length !== 1 || (plan.spans.length < 3 || plan.spans.length > 4)) return;
  const mouths: Mouth[] = [];
  for (const { edge, from, to, p, path, ports } of plan.spans) {
    if (edge.bridge || edge.oneWay || path.bend || path.rise || path.length < 2.84 ||
        Math.min(p.walkLeft, p.walkRight) < 1.25 || p.opposing !== 0.5) return;
    const end = from.id === node.id ? "start" : to.id === node.id ? "end" : undefined;
    if (!end) return;
    mouths.push({ edge: edge.id,
      strips: ports.filter(port => port.id === end || port.id.startsWith(end + ".")) });
  }
  return surveyedSlipWidth(node, mouths);
}

/** Radius a compact at-grade city junction can take entirely inside the
 * unchanged pavement. Never increases the socket setback or claims new land.
 * Explicit authored graphs set roundaboutRadius and receive a useful error;
 * the generator calls this optional offer and simply keeps its old hub if none. */
export function offerRoundabout(graph: RoadNetwork, edits: RoadEdits = {}) {
  const common = roadSettings(edits);
  const plan = planNetwork(graph, common);
  const hubs = plan.nodes.filter(n => n.radius > 0);
  const node = hubs[0];
  if (!node || hubs.length !== 1 || plan.spans.length < 3 || plan.spans.length > 4 ||
      node.roundaboutRadius !== undefined && !node.roundaboutAnnular) return;
  const mouths: Mouth[] = [];
  for (const { edge, from, to, p, path, ports } of plan.spans) {
    // At least 2.85 m between the certified hub cut and existing public
    // socket for a 1.50 m zebra and both returns, even on a cropped page.
    if (edge.bridge || edge.oneWay || path.bend || path.rise || path.length < 2.84 ||
        Math.min(p.walkLeft, p.walkRight) < 1.25) return;
    const end = from.id === node.id ? "start" : to.id === node.id ? "end" : undefined;
    if (!end) return;
    mouths.push({ edge: edge.id, roundaboutSection: p,
      strips: ports.filter(port => port.id === end || port.id.startsWith(end + ".")) });
  }
  return surveyedRoundaboutRadius(node, mouths, common);
}

/**
 * @param graph - Admitted XYZ network, solved in a single asset frame.
 * @param edits - Common section and finish. Per-link edits override only
 * the indicated dimensions; material and overlap policy are consistent.
 * @param lod - Requested geometry level. @param signal - Cooperative fence.
 * @returns Actual endpoints, contact measurements and crossing gaps.
 * No renderer, placement service, live traffic or World registration required.
 * @param inferredMotorLanes - Only the World generator's unconstrained
 * lane widths may trade a small part of the vacant centre for edge asphalt.
 */
function assemble(
  graph: RoadNetwork,
  edits: RoadEdits = {},
  lod: 0 | 1 | 2 = 0,
  signal?: AbortSignal,
  look?: RoadSurfaceLook,
  cuts?: readonly DriveCut[],
  heads?: readonly TurnHead[],
  footway?: Footway,
  separated?: ReadonlySet<string>,
  surveyedTurn = false,
  priorityTable?: PriorityTableEnd,
  roundedCorners = false,
  refugeEnd?: RefugeEnd,
  inferredMotorLanes = false,
) {
  signal?.throwIfAborted();
  const common = roadSettings(edits);
  if (footway && (
    !Number.isFinite(footway.road) || !Number.isFinite(footway.garden) ||
    footway.road <= 0 || footway.road > 0.25 || footway.garden <= 0 || footway.garden > 0.15
  )) throw new RangeError("Footway edge widths outside the section envelope");
  const plan = planNetwork(graph, common);
  if (plan.spans.some(({ from, to, p, edge }) =>
    (from.roundaboutRadius !== undefined || to.roundaboutRadius !== undefined) &&
    (edge.bridge || edge.oneWay || separated?.has(edge.id) || p.opposing !== 0.5 ||
      Math.abs(from.at[1] - to.at[1]) > 0.05 * Math.hypot(to.at[0] - from.at[0], to.at[2] - from.at[2]))))
    throw new RangeError("A roundabout needs at-grade two-way approaches without a segregated guideway");
  let curve: ReturnType<typeof guidewayCutters>;
  if (surveyedTurn) {
    const [a, b] = plan.spans;
    const node = plan.nodes.find(n => n.radius > 0);
    // World surveys the rail between the TWO EXTERNAL sockets. The
    // pavement builder trims a second time for its internal hub fan.
    // Do not reconstruct another quadratic from those internal ports:
    // even a shallow bend then covers an inner tyre strip at each throat.
    const terminal = (span: typeof a) => {
      if (!node || !span || !separated?.has(span.edge.id)) return;
      const fromHub = span.from.id === node.id;
      if (!fromHub && span.to.id !== node.id) return;
      const outside = fromHub ? span.to : span.from;
      if (outside.radius) return;
      const port = span.ports.find(s => s.id === (fromHub ? "end" : "start") && s.surface === "road");
      const band = raisedRailMotorPartition(span.p.lanes, span.p.laneWidth, inferredMotorLanes);
      if (port && band) return { port, band };
      return;
    };
    const first = terminal(a), last = terminal(b);
    if (node && first && last && plan.spans.length === 2)
      curve = guidewayCutters(first.port, last.port, node.at, first.band.reserve, last.band.reserve);
    if (!curve) throw new RangeError("Raised tram curve has no paired external motor sockets");
  }
  if(refugeEnd && (plan.spans.length!==1 || plan.nodes.some(n=>n.radius) ||
      !footway || footway.postfit || look || cuts?.length || heads?.length || separated?.size ||
      priorityTable || plan.spans.some(({edge})=>edge.bridge || edge.oneWay)))
    throw new RangeError("Refuge needs an isolated level arterial with uninterrupted sidewalks");
  if (cuts?.length && (plan.spans.length !== 1 || graph.edges.length !== 1))
    throw new RangeError("Drive openings require an isolated surveyed street course");
  if (heads?.length && (plan.spans.length !== 1 || graph.edges.length !== 1 ||
      plan.spans.some(({ from, to, edge }) => from.radius || to.radius || edge.bridge || edge.bend ||
        from.at[0] !== to.at[0] || from.at[1] !== to.at[1] || from.at[2] >= to.at[2])))
    throw new RangeError("Turn head needs a true straight level terminal");
  if(priorityTable && (plan.spans.length!==1 || graph.edges.length!==1 || heads?.length || separated?.size ||
      surveyedTurn || cuts?.length || plan.spans.some(({edge})=>edge.bridge||edge.oneWay||edge.bend)))
    throw new RangeError("Priority table must stay on an isolated feeder");
  const startHead = heads?.find(h => turnHeadEnd(h) === "start");
  const endHead = heads?.find(h => turnHeadEnd(h) === "end");
  const exposure = roadExposure(look);
  const eligible = exposure
    ? plan.spans.filter(({ edge }) => !edge.bridge && !edge.oneWay).length
    : 0;
  // Bounded per assembly as well as per stand-alone piece. Distribute by
  // admitted drawable arm count, never by render order, page or camera.
  const style =
    eligible && exposure
      ? {
          ...exposure,
          rutLimit: Math.floor(exposure.rutLimit / eligible),
          repairLimit: Math.floor(exposure.repairLimit / eligible),
        }
      : undefined;
  const skin = new RouteSkin("network", lod, {
    ...exposurePalette(roadPalette(common), style),
    ...bridgePalette(),
    ...(plan.nodes.some(n => n.roundaboutRadius !== undefined) && roundaboutPalette),
    ...(separated?.size && {
      guideway: { color: 0x79776f, substance: "concrete", roughness: 0.94 },
    }),
  });
  const cells: Cell[] = [],
    ports: RoutePort[] = [];
  const openings = new Map<string, Mouth[]>();
  let joins = 0;
  for (const { edge, path, p, from, to, ports: ends } of plan.spans) {
    signal?.throwIfAborted();
    const id = "link." + edge.id;
    const band = separated?.has(edge.id) && raisedRailMotorPartition(p.lanes, p.laneWidth, inferredMotorLanes);
    if (separated?.has(edge.id) && (!band || edge.bridge || edge.oneWay || cuts?.length || heads?.length))
      throw new RangeError("Raised rail motor bands outside compatible carriageway at " + edge.id);
    const row = new Pavement(
      skin,
      id,
      path,
      p,
      undefined,
      edge.bridge || edge.oneWay ? undefined : style,
      cuts,
      footway,
      priorityTable,
      refugeEnd && admitRefuge(path,p,refugeEnd),
    );
    const first = skin.contact.length;
    row.build(!from.radius && !startHead, !to.radius && !endHead,
      band ? band.reserve : 0, curve);
    const last = skin.contact.length;
    for (const end of ["start", "end"] as const) {
      const node = end === "start" ? from : to;
      const full = ends
        .filter((v) => v.id === end || v.id.startsWith(end + "."))
        .map((v) => ({ ...v, id: id + "." + v.id }));
      const envelope = band ? full.find((port) => port.surface === "road") : undefined;
      const strips = band && envelope
        ? full.flatMap((port) => port === envelope ? motorPorts(port, band, end === "start") : [port])
        : full;
      for (const strip of strips) measuredWidth(skin.contact, { first, last }, strip);
      if (!node.radius) {
        ports.push(...strips);
        continue;
      }
      const list = openings.get(node.id) ?? [];
      // A lane centre is not necessarily a median. Keep a proof only
      // for an actual undivided two-way road with balanced traffic.
      const through =
        !band &&
        !edge.oneWay &&
        !edge.bridge &&
        !edge.bend &&
        p.stripe > 0 &&
        !(p.crossing & (end === "start" ? 1 : 2)) &&
        Math.round(p.opposing * p.lanes) * 2 === p.lanes;
      list.push({ edge: edge.id, strips, ...(through && { through: p }),
        ...(node.roundaboutRadius !== undefined && { roundaboutSection: p }),
        ...(band && envelope && { envelope }) });
      openings.set(node.id, list);
    }
    if (startHead) addTurnHead(skin, id, from.at, startHead, p, footway);
    if (endHead) addTurnHead(skin, id, to.at, endHead, p, footway);
    markings(row, edge.oneWay, band ? band.reserve : 0, !!curve);
    const structure = edge.bridge ? bridgeSettings(edge.bridge) : undefined;
    // Reserve the full wearing section plus the actual lateral stock. A
    // girder, flange or handrail must not gain free clearance merely because
    // a graph's centre lines are at different elevations.
    const margin = structure?.member ?? 0;
    const soffit =
      p.thickness +
      (structure
        ? structure.depth + (structure.girderCount ? structure.girderDepth + 0.01 : 0)
        : 0);
    const top = Math.max(
      p.walkLeft || p.walkRight ? p.curb : 0,
      structure ? Math.max(structure.trussHeight, structure.railHeight) + structure.member : 0,
      0.04,
    );
    for (let i = 0; i < row.bays; i++) {
      const a = row.frame(i),
        b = row.frame(i + 1);
      const l = row.section.left - margin,
        r = row.section.right + margin;
      const polygon = [offset(a, l), offset(b, l), offset(b, r), offset(a, r)];
      cells.push({
        owner: id,
        polygon,
        low: Math.min(a.center[1], b.center[1]) - soffit,
        top: Math.max(a.center[1], b.center[1]) + top,
        deck: !!structure,
      });
    }
    if (structure) {
      const supports = addBridge(
        skin,
        id + ".bridge",
        path,
        row.section.width,
        structure,
        p.thickness,
      );
      for (const support of supports) {
        cells.push(
          shaftCell(id, support.center, support.radius, Math.max(...support.beam.map((v) => v[1]))),
        );
        // Reserve the transverse cap, not just the shaft centres. This prism is
        // below the lowest structural member; deduct its half-depth on both sides.
        const [a, b] = support.beam,
          depth = Math.min(0.68, structure.pierWidth * 0.5);
        const width = structure.pierWidth / 2;
        const len = Math.hypot(a[0] - b[0], a[2] - b[2]);
        const dx = ((a[2] - b[2]) * width) / len,
          dz = ((b[0] - a[0]) * width) / len;
        cells.push({
          owner: id,
          polygon: [
            [a[0] + dx, a[1], a[2] + dz],
            [b[0] + dx, b[1], b[2] + dz],
            [b[0] - dx, b[1], b[2] - dz],
            [a[0] - dx, a[1], a[2] - dz],
          ],
          low: Math.min(a[1], b[1]) - depth / 2,
          top: Math.max(a[1], b[1]) + depth / 2,
          deck: true,
        });
      }
    }
  }
  for (const hub of plan.nodes) {
    if (!hub.radius) continue;
    const mouths = openings.get(hub.id);
    if (!mouths || mouths.length < 2) throw new RangeError("Unserved hub " + hub.id);
    joins += addHub(skin, hub, mouths, common, cells, footway, curve, roundedCorners);
  }
  const gaps = verifyOverpasses(cells, plan.clearance);
  return { skin, ports, joins, gaps, plan, common };
}

/** @param graph - Actual network in one frame. @param edits - Shared defaults.
 * @param lod - Resident detail. @param signal - Cooperative cancel.
 * @param look - Optional optical and wear survey.
 * @param cuts - Signed driveway crossings on a retained single span.
 * @param heads - Checked terminal turning aprons.
 * @param footway - Optional paired stone edges and recessed crossing landings.
 * @returns The same clearance and opening checks, measured physical cuts,
 * and packed geometry as the sealed pathway. No authority to bind or write.
 * @param separated - Certified arms. A plain set preserves explicit lane
 * widths. Only the World planner wraps its automatically counted arms to
 * permit drawing width from their surplus centre instead.
 * @param surveyedTurn - The two external native sockets already bound one actual
 * raised tram curve. Use one shared cut for its fan and both internal throats.
 * @param priorityTable - Single isolated auto feeder with independently certified walks.
 * @param roundedCorners - Physically surveyed returns for the world-owned flat public junction. */
export function projectInterchange(
  graph: RoadNetwork,
  edits: RoadEdits = {},
  lod: 0 | 1 | 2 = 0,
  signal?: AbortSignal,
  look?: RoadSurfaceLook,
  cuts?: readonly DriveCut[],
  heads?: readonly TurnHead[],
  footway?: Footway,
  separated?: ReadonlySet<string> | { readonly inferredArms: ReadonlySet<string> },
  surveyedTurn = false,
  priorityTable?: PriorityTableEnd,
  roundedCorners = false,
  refugeEnd?: RefugeEnd,
) {
  const inferred = !!separated && "inferredArms" in separated;
  const bands = separated && "inferredArms" in separated ? separated.inferredArms : separated;
  const { skin, ports, joins, gaps } = assemble(
    graph, edits, lod, signal, look, cuts, heads, footway, bands,
    surveyedTurn, priorityTable, roundedCorners, refugeEnd, inferred,
  );
  return { ...skin.project(signal), ports, joins, gaps };
}

/** @param graph - Actual network in one frame. @param edits - Shared defaults.
 * @param lod - Resident detail. @param signal - Cooperative cancel.
 * @returns Checked physical connections and the sealed, validated network. */
export async function buildInterchange(
  graph: RoadNetwork,
  edits: RoadEdits = {},
  lod: 0 | 1 | 2 = 0,
  signal?: AbortSignal,
) {
  const footway = graph.nodes.some(n => n.roundaboutRadius !== undefined || n.rightTurn) ? { road: 0.17, garden: 0.08 } : undefined;
  const { skin, ports, joins, gaps, plan, common } =
    assemble(graph, edits, lod, signal, undefined, undefined, undefined, footway);
  const built = await skin.build(ports, { graph, common }, signal);
  return { ...built, ports, joins, gaps, plan };
}
