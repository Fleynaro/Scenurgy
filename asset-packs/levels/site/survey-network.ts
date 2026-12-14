import type { SiteGeometry, SiteItem } from "@scenurgy/settlement-pack";
import { sitePedestrian, siteRangeBehavior } from "@scenurgy/settlement-pack";
import { curved, fans, reachable } from "./branches";
import type { circuit } from "./circuit";
import { edgeId, nodeId, rooted, type TierPitches } from "./circulation";
import { turned } from "./read-turn";
import { swing, turnLimit } from "./turn";
import { conflict } from "../plan/spatial";
import { datum, storey, stairCount } from "./plan";
import { point, radius, tolerance, verifyWing } from "./readback";
import { acceptStepFace } from "./read-steps";

export const circulationOperation = "rooms:circulation";

/** @param mesh - Actual transferred triangles. @param id - Authored stair edge.
 * @param start - End of the bottom platform (-Z). @param end - Upper lip (+Z).
 * @param measuredPitch - Bind both triangles of every named tread and riser
 * for the resident edition without reinterpreting old floor-only checks.
 * @param route - On a two-flight graph, independent axis, base elevation
 * and the only other admitted stair ID. No other flight may lend a panel.
 * @returns Exact transverse coverage and ordered vertical progress of all
 * named treads. verifyWing separately measures continuous shoulder cuts and
 * the ceiling. An arbitrary staircase in a neighbouring branch is not proof. */
function flight(
  mesh: SiteGeometry,
  id: string,
  start: number,
  end: number,
  measuredPitch?: number,
  route?: { x: number; y: number; peer: string; count?: number },
) {
  const pitch = measuredPitch ?? storey;
  const minimum = Math.ceil(pitch / (sitePedestrian.stepMetres - 0.001));
  // A shorter rise does not shorten the run or release any stock slots.
  // Requiring the exact original count also preserves both landings.
  const steps = route?.count ?? minimum;
  if (steps < minimum) return false;
  const covered = new Set<string>();
  for (const batch of mesh.batches)
    for (const range of batch.parts) {
      const riser = measuredPitch !== undefined && range.part.endsWith(".riser.rib");
      if (!riser && !range.part.endsWith(".tread.deck")) continue;
      const match = /^link\.([^.]+)\.bay\.(\d+)\.(?:tread\.deck|riser\.rib)$/u.exec(range.part);
      if (route && match?.[1] === route.peer) continue;
      if (match?.[1] !== id || range.faceCount !== 2 || covered.has(range.part)) return false;
      covered.add(range.part);
      const i = Number(match[2]);
      if (!Number.isInteger(i) || String(i) !== match[2] || i < 0 || i >= steps) return false;
      const high = start + ((end - start) * i) / steps,
        low = start + ((end - start) * (i + 1)) / steps;
      if (measuredPitch !== undefined) {
        const { solid, opaque } = siteRangeBehavior(batch, range);
        if (!solid || !opaque) return false;
        const corners = Array.from({ length: 6 }, (_, j) => point(batch, 3 * range.firstFace + j));
        const y = (route?.y ?? datum) + (pitch * i) / steps;
        const panel = {
          x: Math.min(...corners.map((v) => v[0])),
          X: Math.max(...corners.map((v) => v[0])),
          y,
          Y: riser ? y + pitch / steps : y,
          z: low,
          Z: riser ? low : high,
          seen: 0,
          landing: false,
        };
        // The registered stock receiver pairs widths across all panels.
        // Here prove their winding and two diagonally complementary halves
        // from the graph's measured platform lips, not a declared role.
        if (
          panel.x > (route?.x ?? 0) - radius ||
          panel.X < (route?.x ?? 0) + radius ||
          !acceptStepFace(panel, corners.slice(0, 3)) ||
          !acceptStepFace(panel, corners.slice(3)) ||
          panel.seen !== 15
        )
          return false;
        continue;
      }
      let left = Infinity,
        right = -Infinity,
        nearest = -Infinity,
        farthest = Infinity;
      for (let k = 3 * range.firstFace; k < 3 * (range.firstFace + range.faceCount); k++) {
        const [x, y, z] = point(batch, k);
        if (Math.abs(y - datum - (pitch * i) / steps) > tolerance) return false;
        left = Math.min(left, x);
        right = Math.max(right, x);
        nearest = Math.max(nearest, z);
        farthest = Math.min(farthest, z);
      }
      if (
        left > -radius ||
        right < radius ||
        Math.abs(nearest - high) > tolerance ||
        Math.abs(farthest - low) > tolerance
      )
        return false;
    }
  return covered.size === steps * (measuredPitch === undefined ? 1 : 2);
}

/** @param graph - Mandatory endpoint pairs as independently admitted.
 * @param measured - Resolved floor centres and their actual outlines.
 * @param floors - One elevation, a single flight, or two nested flights.
 * @param admit - This recipe’s structural contract, never a seeded solver.
 * @param sweep - Require a laterally displaced free terminal.
 * @param selected - Optional directed links whose terminal fans must move.
 * @param pitch - Exact storey height required by the pinned recipe.
 * @returns A legal street junction measured from the transferred arrangement.
 * No seeded search, intended orientation, or chosen riser is known here.
 * Distinct lattice stations plus one-step cardinal connections rule out a
 * straight edge that skips a room, crosses another edge, or uses two levels
 * of the same footprint. The prism and floor checks below catch bad seams. */
function closureRoot(
  graph: NonNullable<SiteItem["topology"]>["graph"],
  measured: NonNullable<ReturnType<typeof fans>>,
  floors: number,
  admit: typeof circuit,
  sweep: boolean,
  selected?: readonly string[],
  pitch = storey,
  second = pitch,
) {
  const allowed = admit(graph);
  if (!allowed || measured.size !== graph.nodes.length) return;
  const front = Math.max(...[...measured.values()].map((fan) => fan.at[2]));
  const rows = floors === 3 ? [0, 14.7, 29.4] : floors === 2 ? [0, 14.7, 22.7] : [0, 8, 16];
  const placed = new Map<string, readonly [number, number]>();
  const occupied = new Set<number>();
  let root: (typeof graph.nodes)[number] | undefined;
  const bends = new Set<string>();
  for (const name of graph.nodes) {
    const fan = measured.get(nodeId(name));
    if (!fan) return;
    const [x, y, z] = fan.at;
    // Only a degree-one circular endpoint may leave its nominal station.
    // Its travel is under half a pitch, so the recovered address is unique;
    // no connected neighbour can slide or use the vacated slot.
    const mobile = sweep && curved(fan) === true;
    const limit = tolerance + (mobile ? swing.max : 0);
    const j = rows.findIndex((gap) => Math.abs(front - z - gap) <= limit);
    const i = Math.round(x / 8);
    const address = 5 * j + i + 2;
    if (
      j < 0 ||
      Math.abs(i) > 2 ||
      Math.abs(i * 8 - x) > limit ||
      occupied.has(address) ||
      // Half of the largest permitted cell is 2.6 m. A circumscribed
      // 48-sided drum adds under 6 mm. Never accept an oversized room
      // reaching another station just because its centre was distinct.
      fan.rim.some((p) => Math.max(Math.abs(p[0] - x), Math.abs(p[2] - z)) > 2.61) ||
      Math.min(
        Math.abs(y - datum),
        Math.abs(y - datum - pitch),
        floors === 3 ? Math.abs(y - datum - (pitch + second)) : Infinity,
      ) > tolerance
    )
      return;
    if (mobile) {
      const row = rows[j];
      if (row === undefined || allowed.neighbours.get(name)?.length !== 1) return;
      const u = Math.abs(front - z - row),
        v = Math.abs(i * 8 - x);
      if (Math.min(u, v) > tolerance || Math.max(u, v) < swing.min - tolerance) return;
      bends.add(name);
    }
    if (i === 0 && j === 0) root = name;
    occupied.add(address);
    placed.set(name, [i, j]);
  }
  if (!root || !allowed.roots.includes(root) || (sweep && bends.size !== (selected?.length ?? 1)))
    return;
  if (selected) {
    if (!bends.size || bends.size > turnLimit) return;
    // Compare both entire transferred polygons, not just the centreline
    // clearances. A clipped drum may intrude into its neighbour away from
    // the walked path. Plinths run down to grade even on an upper deck.
    const footprints = [...bends].map((id) => {
      const fan = measured.get(nodeId(id));
      if (!fan) throw Error("Missing measured chamber");
      return { min: 0, max: fan.at[1], poly: fan.rim.map(([x, , z]) => [x, z] as const) };
    });
    const [first, second] = footprints;
    if (first && second && conflict(first, second)) return;
  }
  for (const { from, to, id } of graph.edges) {
    if (selected && selected.includes(id) !== bends.has(to)) return;
    const a = placed.get(from),
      b = placed.get(to);
    if (!a || !b || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return;
  }
  return { root, allowed, bends };
}

/** @param item - Durable named obligations, not a solved placement.
 * @param mesh - Single owner's independently indexed detail.
 * @param closure - Installed predicate for named graphs, if this edition has one.
 * @param sweep - Admit the bent socket reader instead of a direct horizontal chord.
 * @param selector - Only this edition may accept explicit edge labels.
 * @param measuredPitch - Installed structural pitch, not a reported mesh extent.
 * @param relay - Allow exactly one further flight in a distinct column.
 * @param outlet - A separate receiving proof owns this one extra sweep at the upper landing.
 * @returns The observed floor graph, rejoined by stable endpoints, covers
 * every named edge. No assignment solver, seed or plans are used here. */
export function verifyCirculation(
  item: SiteItem,
  mesh: SiteGeometry,
  closure?: typeof circuit,
  sweep = false,
  selector?: string,
  measuredPitch?: number | TierPitches,
  relay = false,
  outlet?: { edge: string; run: string },
) {
  const tiers = typeof measuredPitch === "object" ? measuredPitch : undefined;
  const lower = typeof measuredPitch === "number" ? measuredPitch : tiers?.[0];
  const pitch = lower ?? storey;
  const second = tiers?.[1] ?? pitch;
  const paired = item.floors === 3;
  if (item.floors > 2 && (!paired || !relay || !measuredPitch || !closure)) return false;
  const topology = item.topology;
  if (
    topology?.operation !== circulationOperation ||
    (topology.selection && (!sweep || topology.selection.operation !== selector))
  )
    return false;
  // Both three-floor fits use the bounded closure search, even for
  // trees. Recover actual stations and both stretched intervals instead
  // of letting an old one-flight tree checker accept a shorter span.
  const tree = sweep || paired ? undefined : rooted(topology.graph);
  if (!tree && !closure) return false;
  const measured = fans(mesh, /^cell\.((?!core\.)[^.]+)\.floor\.deck$/u);
  if (!measured) return false;
  if (tiers) {
    // `fans` validates every rim and pivot at native Float32 precision.
    // Do not silently pass a nearby local altitude under seam tolerance:
    // these actual platform elevations also back hard survey predicates.
    const decks = [datum, datum + pitch, datum + (pitch + second)].map(Math.fround);
    if (!paired || [...measured.values()].some((fan) => !decks.includes(fan.at[1]))) return false;
  }
  const closed =
    !tree && closure
      ? closureRoot(
          topology.graph,
          measured,
          item.floors,
          closure,
          sweep,
          topology.selection?.edges,
          pitch,
          second,
        )
      : undefined;
  const root = tree?.root ?? closed?.root;
  if (!root) return false;
  const first = measured.get(nodeId(root));
  if (
    measured.size !== topology.graph.nodes.length ||
    !first ||
    Math.abs(first.at[0]) > tolerance ||
    Math.abs(first.at[1] - datum) > tolerance ||
    first.at[2] >= 0
  )
    return false;
  // A face without a physical support slot cannot discharge an edge. The
  // named floor inventory also rules out an extra, unrequested shortcut.
  const spans = new Set(["stem", "entry", ...topology.graph.edges.map((e) => edgeId(e.id))]);
  if (outlet) spans.add(outlet.run);
  for (const batch of mesh.batches)
    for (const range of batch.parts) {
      if (!range.part.endsWith(".floor.deck") && !range.part.endsWith(".tread.deck")) continue;
      const { solid, opaque } = siteRangeBehavior(batch, range);
      if (!solid || !opaque) return false;
      if (range.part.startsWith("link.")) {
        const id = /^link\.([^.]+)\.bay\.\d+\.(?:tread|floor)\.deck$/u.exec(range.part)?.[1];
        if (!id || !spans.has(id)) return false;
      }
    }
  if (!reachable("stem", [0, datum, 0], first.at, mesh, "core", nodeId(root))) return false;
  let drums = 0;
  for (const id of topology.graph.nodes) {
    const fan = measured.get(nodeId(id)),
      shape = fan && curved(fan);
    if (
      shape === undefined ||
      (shape &&
        (tree
          ? tree.outgoing.get(id)?.length
          : id === root || (closed?.allowed.neighbours.get(id)?.length ?? 5) > 2))
    )
      return false;
    if (shape) drums++;
  }
  const mouths = new Set<string>([nodeId(root) + "/2"]);
  // Reconstruct vertical order from measured landing fans, never from
  // solver iteration order or the name chosen for a stair. A connected
  // graph with exactly one inter-deck edge at each grade proves each of
  // those edges is a cut: an alternative path would change height too.
  const rises = new Map<
    number,
    {
      id: string;
      x: number;
      y: number;
      upperZ: number;
      lowerZ: number;
      start: number;
      end: number;
      to: string;
    }
  >();
  for (const edge of topology.graph.edges) {
    const from = nodeId(edge.from),
      to = nodeId(edge.to),
      id = edgeId(edge.id);
    const a = measured.get(from),
      b = measured.get(to);
    if (!a || !b) return false;
    const x = b.at[0] - a.at[0],
      z = b.at[2] - a.at[2];
    if (closed?.bends.has(edge.from)) return false;
    const bend = closed?.bends.has(edge.to);
    const cross = Math.min(Math.abs(x), Math.abs(z));
    const gap = Math.max(Math.abs(x), Math.abs(z));
    if (
      bend &&
      (cross < swing.min - tolerance ||
        cross > swing.max + tolerance ||
        Math.min(Math.abs(gap - 8), Math.abs(gap - 14.7)) > tolerance)
    )
      return false;
    const limit = tolerance + (bend ? swing.max : 0);
    const axis = Math.abs(z) < limit ? Math.sign(x) : Math.abs(x) < limit ? 2 * Math.sign(z) : 0;
    const p = from + "/" + String(axis),
      q = to + "/" + String(-axis);
    if (!axis || mouths.has(p) || mouths.has(q)) return false;
    mouths.add(p);
    mouths.add(q);
    const dy = b.at[1] - a.at[1];
    if (Math.abs(dy) <= tolerance) {
      if (!(bend ? turned(id, a, b, mesh) : reachable(id, a.at, b.at, mesh, from, to)))
        return false;
    } else {
      const level = paired && Math.abs(a.at[1] - datum - pitch) <= tolerance ? 1 : 0;
      if (
        rises.has(level) ||
        (paired && !sweep && (curved(a) !== false || curved(b) !== false)) ||
        bend ||
        (level === 0
          ? edge.from !== root || (closed && !closed.allowed.flights.some((f) => f.id === edge.id))
          : Math.abs(a.at[0]) < 8 - tolerance ||
            Math.abs(first.at[2] - a.at[2] - 14.7) > tolerance) ||
        Math.abs(dy - (level === 0 ? pitch : second)) > tolerance ||
        axis !== -2
      )
        return false;
      rises.set(level, {
        id,
        x: a.at[0],
        y: a.at[1],
        upperZ: b.at[2],
        lowerZ: a.at[2],
        start: Math.min(...a.rim.map((v) => v[2])),
        end: Math.max(...b.rim.map((v) => v[2])),
        to,
      });
    }
  }
  if (drums !== (topology.selection?.edges.length ?? 1) || rises.size !== item.floors - 1)
    return false;
  for (const [level, span] of rises) {
    const peer = rises.get(1 - level);
    if (
      !flight(
        mesh,
        span.id,
        span.start,
        span.end,
        level === 1 ? second : lower,
        peer
          ? { x: span.x, y: span.y, peer: peer.id, ...(tiers && { count: stairCount }) }
          : undefined,
      )
    )
      return false;
  }
  const upper = rises.get(1);
  if (outlet && upper?.id !== edgeId(outlet.edge)) return false;
  return verifyWing(
    true,
    item,
    mesh,
    rises.get(0)?.to ?? nodeId(root),
    pitch,
    upper ? { x: upper.x, from: upper.upperZ, to: upper.lowerZ, rise: second } : undefined,
  );
}
