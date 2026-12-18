import { checkJoin, cross, offset, scale, shift, sub } from "../../core/index";
import type { Point, RoutePort } from "../../core/index";
import type { RouteSkin } from "../../core/skin";
import { beam } from "../../core/sweep";
import { pavedTop, type Footway } from "../footway";
import type { RoadSettings } from "../section";
import type { PlannedNode } from "./plan";
import { measuredWidth, shaftCell } from "./verify";
import type { Cell } from "./verify";
import { curbReturn } from "./curb-return";
import { channelSector, type guidewayCutters } from "./motor-bands";
import { addRoundabout, fitRoundabout, roundaboutLane } from "./roundabout";
import { roundaboutFillet } from "./roundabout-fillet";
import { addSlipGuide, addSlipIsland, fitSlipCorner, type SlipCorner } from "./slip-corner";

const tau = 2 * Math.PI;
const up: Point = [0, 1, 0];
/** A real clipped opening. All strips have separate addresses and surveyed widths. */
export interface Mouth {
  /** Surveyed section for the physical ring. Independent of old straight-through paint. */
  readonly roundaboutSection?: RoadSettings;
  /** A centred divider actually reaching this mouth. */ readonly through?: RoadSettings;
  /** Stable source edge. */ readonly edge: string;
  /** All incident strips in a common frame. */ readonly strips: readonly RoutePort[];
  /** Original envelope defines corners only. Not an advertised motor socket. */ readonly envelope?: RoutePort;
}
/** A corner from the driving surface out to the footway boundary (at datum Y). */
interface Corner {
  readonly inner: Point;
  readonly outer: Point;
  readonly width: number;
}
const bearing = (p: Point) => Math.atan2(p[0], p[2]);
/** @param a - Left radial vector. @param b - Right radial vector.
 * @returns Signed small deflection near the current arm, including wrap. */
const angle = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** @param outlet - Opposing section. @returns Hub side of the shared boundary. */
function mate(outlet: RoutePort): RoutePort {
  return {
    ...outlet,
    id: "joint." + outlet.id,
    right: scale(outlet.right, -1),
    forward: scale(outlet.forward, -1),
  };
}
/** @param node - Hub. @param source - One actual clipped road end.
 * @returns Side strips matched by *physical* lateral position, not by
 * label: when a span is reversed its left walking strip becomes right. */
function outlet(node: PlannedNode, source: Mouth) {
  const sockets = source.strips.map(mate);
  const core = source.envelope ? mate(source.envelope) : sockets.find((s) => s.surface === "road");
  if (!core) throw new RangeError("Junction mouth without carriageway");
  const corner = (side: number): Corner => {
    const inner = offset(core, (side * core.width) / 2);
    const walk = sockets.find(
      (port) =>
        port.surface === "walk" &&
        (port.center[0] - inner[0]) * side * core.right[0] +
          (port.center[2] - inner[2]) * side * core.right[2] >
          0,
    );
    const width = walk?.width ?? 0;
    return { inner, outer: offset(core, side * (core.width / 2 + width)), width };
  };
  return {
    core,
    source,
    sockets,
    left: corner(-1),
    right: corner(1),
    heading: bearing(sub(core.center, node.at)),
  };
}
/** @param mouths - Existing ends in outward radial order.
 * @returns Two matching mouths of a simple bend, never a merge or crossing.
 * Curved arcs and tight returns require a dedicated swept path. */
function continuous(mouths: ReturnType<typeof outlet>[]) {
  const [from, to] = mouths;
  if (mouths.length !== 2 || !from || !to) return;
  const p = from.source.through,
    q = to.source.through;
  if (!p || !q || p.stripe !== q.stripe || p.doubleLine !== q.doubleLine || p.lanes !== q.lanes)
    return;
  const a = from.core,
    b = to.core;
  const angleCos = a.right[0] * b.right[0] + a.right[2] * b.right[2];
  if (angleCos > -0.5) return;
  return { a, b, p, q, angleCos };
}
const orderedMouths = (node: PlannedNode, mouths: readonly Mouth[]) =>
  mouths.map((mouth) => outlet(node, mouth)).sort((a, b) => a.heading - b.heading);

/** Native perimeter fan, before adding any render-only kerb detail. */
function* junctionSectors(node: PlannedNode, arms: ReturnType<typeof orderedMouths>, rounded = false, slip?: SlipCorner) {
  const c = node.at;
  const outerRadius = node.roundaboutAnnular && node.roundaboutRadius !== undefined
    ? node.roundaboutRadius + roundaboutLane(arms.map(a => a.source.roundaboutSection)) + .085
    : undefined;
  for (const [i, a] of arms.entries()) {
    const b = arms[(i + 1) % arms.length];
    if (!b) throw new RangeError("Missing adjacent mouth");
    yield { tag: a.source.edge, a: a.left, b: a.right, opening: true };
    const turn = b.heading - a.heading + (i === arms.length - 1 ? tau : 0);
    const trimA = angle(a.heading, bearing(sub(a.right.outer, c)));
    const trimB = angle(b.heading, bearing(sub(b.left.outer, c)));
    if (turn - trimA + trimB < 0.001)
      throw new RangeError("Overlapping clipped mouths: enlarge setback at " + node.id);
    if (outerRadius !== undefined) {
      const curved = roundaboutFillet(c,
        { mouth: a.core, side: 1, corner: a.right },
        { mouth: b.core, side: -1, corner: b.left }, a.heading, b.heading, outerRadius);
      if (!curved) throw new RangeError("No nonoverlapping tangent fillet at " + node.id + " along " + a.source.edge);
      let prior = a.right;
      for (const [j, next] of curved.entries()) {
        yield { tag: a.source.edge + ".r" + String(j), a: prior, b: next, opening: false };
        prior = next;
      }
      continue;
    }
    const curved = slip && a.source.edge === node.rightTurn?.[1] && b.source.edge === node.rightTurn[0]
      ? slip.cuts
      : (rounded || slip) && turn < Math.PI - 0.01 ? curbReturn(c,
        { cut: a.right, forward: a.core.forward, lanes: a.core.profile?.lanes ?? 0 },
        { cut: b.left, forward: b.core.forward, lanes: b.core.profile?.lanes ?? 0 },
      ) : undefined;
    if (curved) {
      let previous = a.right;
      for (const next of [...curved, b.left]) {
        // Every small span belongs to the original semantic corner.
        yield { tag: a.source.edge + ".1", a: previous, b: next, opening: false };
        previous = next;
      }
      continue;
    }
    const start = angle(a.heading, bearing(sub(a.right.inner, c))) + a.heading;
    const stop = a.heading + turn + angle(b.heading, bearing(sub(b.left.inner, c)));
    // A reflex angle must be split, while an ordinary rectangular street
    // keeps its straight kerb. Interior samples sit inside the clipping radius.
    const pieces = stop - start < Math.PI - 0.01 ? 1 : Math.ceil((stop - start) / (Math.PI / 5));
    let previous = a.right;
    for (let j = 1; j <= pieces; j++) {
      const t = j / pieces,
        yaw = start + (stop - start) * t;
      const width = a.right.width * (1 - t) + b.left.width * t;
      const axis: Point = [Math.sin(yaw), 0, Math.cos(yaw)];
      const inside = Math.max(0.25, node.radius * 0.85 - width);
      const next =
        j === pieces
          ? b.left
          : { inner: shift(c, axis, inside), outer: shift(c, axis, inside + width), width };
      yield { tag: a.source.edge + "." + String(j), a: previous, b: next, opening: false };
      previous = next;
    }
  }
}

/** Read the real trimmed Roadway mouths before changing the occurrence.
 * This is the same fit/width check the visual builder repeats at all LODs. */
export function surveyedRoundaboutRadius(node: PlannedNode, mouths: readonly Mouth[], common: RoadSettings) {
  const arms = orderedMouths(node, mouths);
  const sectors = [...junctionSectors(node, arms)];
  return fitRoundabout(node, sectors,
    arms.map(({ core, source }) => ({ core, edge: source.edge, section: source.roundaboutSection })),
    common, node.roundaboutRadius,
  )?.apronRadius;
}

/** Confirm the fit against the native kerb (not a bounding rectangle). In clockwise
 * order the east side of the outgoing arm meets the right-hand incoming lane. */
function channel(node: PlannedNode, arms: ReturnType<typeof orderedMouths>) {
  const pair = node.rightTurn;
  if (!pair) return;
  const i = arms.findIndex(a => a.source.edge === pair[1]);
  const a = arms[i], b = arms[(i + 1) % arms.length];
  if (!a || !b || b.source.edge !== pair[0]) return;
  return fitSlipCorner(node.at,
    { cut: a.right, forward: a.core.forward, lanes: a.core.profile?.lanes ?? 0 },
    { cut: b.left, forward: b.core.forward, lanes: b.core.profile?.lanes ?? 0 });
}

export function surveyedSlipWidth(node: PlannedNode, mouths: readonly Mouth[]) {
  return channel(node, orderedMouths(node, mouths))?.laneWidth;
}

/** @returns The same physical ground sectors emitted by the hub,
 * including the pavement between otherwise disconnected radial strips. */
export function hubPavedFootprint(node: PlannedNode, mouths: readonly Mouth[]) {
  const arms = orderedMouths(node, mouths);
  const slip = channel(node, arms);
  if (node.rightTurn && !slip) throw new RangeError("No physical right-turn corner at " + node.id);
  return Array.from(junctionSectors(node, arms, false, slip),
    ({ a, b }) => [node.at, a.outer, b.outer] as const);
}

/** @param skin - Local assembly. @param node - Hub ownership and elevation.
 * @param mouths - Trimmed approaches. @param p - Shared wearing course.
 * @param footway - Optional edge profile shared by every approach.
 * @param curve - Same cut as the two short throats, already certified in
 * the external socket frame; absent on a perpendicular crossing.
 * @param cells - Broad-phase envelopes. @returns Number of verified strip mates.
 *
 * Sorted mouths contribute one transverse opening each. The gaps form a fan
 * of drivable triangles, surrounded by a raised walking band. A reflex gap
 * needs additional perimeter samples; a single chord would cut through the
 * centre and leave a bow tie. No road is built underneath the hub itself.
 */
export function addHub(
  skin: RouteSkin,
  node: PlannedNode,
  mouths: readonly Mouth[],
  p: RoadSettings,
  cells: Cell[],
  footway?: Footway,
  curve?: ReturnType<typeof guidewayCutters>,
  rounded = false,
) {
  const arms = orderedMouths(node, mouths);
  const bend = continuous(arms);
  const id = "hub." + node.id;
  const slip = curve ? undefined : channel(node, arms);
  if (node.rightTurn && !slip) throw new RangeError("No physical right-turn corner at " + node.id);
  const sectors = [...junctionSectors(node, arms, rounded && !curve && node.roundaboutRadius === undefined, slip)];
  const roundabout = node.roundaboutRadius === undefined ? undefined : !curve && fitRoundabout(
    node, sectors, arms.map(({ core, source }) => ({ core, edge: source.edge, section: source.roundaboutSection })),
    p, node.roundaboutRadius,
  );
  if (node.roundaboutRadius !== undefined && !roundabout)
    throw new RangeError("No surveyed space for roundabout circulation and splitter lanes at " + node.id);
  const first = skin.contact.length;
  if (roundabout) addRoundabout(skin, id, node.at, roundabout, sectors, p);
  const c = node.at;
  const down = (v: Point) => shift(v, up, -p.thickness);
  const high = (v: Point) => shift(v, up, p.curb);
  const cell = (a: Point, b: Point) => {
    if (cross(sub(a, c), sub(b, c))[1] <= 1e-7)
      throw new RangeError("Inverted intersection sector " + node.id);
    cells.push({
      owner: id,
      polygon: [c, a, b],
      low: c[1] - p.thickness,
      top: c[1] + p.curb,
      deck: false,
    });
  };
  const fill = (tag: string, a: Corner, b: Corner, opening: boolean) => {
    cell(a.outer, b.outer);
    if (curve) channelSector(skin, id, [c, a.inner, b.inner], curve);
    else if (slip) channelSector(skin, id, [c, a.inner, b.inner], [slip.cutter], false);
    else if (!roundabout) skin.tri(id + ".apron", "road", c, a.inner, b.inner, true);
    skin.tri(id + ".floor", "base", down(c), down(b.outer), down(a.outer), true);
    if (opening) return;
    const hasWalk = a.width > 0 || b.width > 0;
    const A = high(a.inner),
      B = high(a.outer),
      C = high(b.outer),
      D = high(b.inner);
    const corner = id + ".corner." + tag;
    // Zero-width tapers contain exactly one triangle; avoid a degenerate
    // second face in the physical stream, or a fake through-walk in the graph.
    const split = footway && a.width && b.width;
    const triangle = (x: Point, y: Point, z: Point) => {
      if (cross(sub(y, x), sub(z, x))[1] <= 1e-7)
        throw new RangeError("Overlapping sidewalk corner " + tag);
      if (split) skin.contactTri(x, y, z);
      else skin.tri(corner + ".walk", "walk", x, y, z, true);
    };
    if (a.width) triangle(A, B, C);
    if (b.width) triangle(A, C, D);
    if (footway && split) pavedTop(skin, corner + ".walk", footway, A, B, C, D);
    if (hasWalk && p.curb) skin.quad(corner + ".kerb", "kerb", a.inner, A, D, b.inner, true);
    const rimA = hasWalk ? B : a.outer,
      rimB = hasWalk ? C : b.outer;
    skin.quad(corner + ".fascia", "base", down(a.outer), down(b.outer), rimB, rimA, true);
    // Visible, separate edge paint stays inside the asphalt rather than on
    // top of the raised band. Short corners receive a correspondingly fine line.
    if (p.stripe && p.edgeLine && !(bend?.p.edgeLine && bend.q.edgeLine)) {
      const line = (x: Point, n: number) =>
        shift(shift(x, sub(c, x), n / Math.max(1, Math.hypot(...sub(c, x)))), up, 0.009);
      skin.quad(
        corner + ".edge",
        "paint",
        line(a.inner, 0.06),
        line(b.inner, 0.06),
        line(b.inner, 0.06 + p.stripe),
        line(a.inner, 0.06 + p.stripe),
      );
    }
  };
  for (const { tag, a, b, opening } of sectors) fill(tag, a, b, opening);
  if (slip) {
    addSlipIsland(skin, id, slip, p.curb);
    if (p.stripe > 0) addSlipGuide(skin, id, slip, Math.max(0.10, p.stripe));
  }
  if (bend) {
    // A and B face out of the hub. Along A→B the lateral axes are
    // therefore -A.right and +B.right. Their offset lines intersect at
    // the common mitre below; a chord between the mouths cuts the bend.
    const { a, b, angleCos, p: section } = bend;
    const miter = scale(sub(b.right, a.right), 1 / (1 - angleCos));
    const top = shift(c, up, 0.009);
    // The outer paint follows the actual chord of the kerb, not the
    // centre mitre. Its offsets include each end's physical shoulder.
    if (section.edgeLine && bend.q.edgeLine)
      for (const sign of [-1, 1]) {
        const half = section.stripe / 2;
        const x = sign * (a.width / 2 - section.shoulder - section.stripe * 0.65);
        const y = sign * (b.width / 2 - bend.q.shoulder - section.stripe * 0.65);
        skin.quad(
          id + ".edge." + String(sign + 1),
          "paint",
          offset(a, -x + half, 0.009),
          offset(b, y - half, 0.009),
          offset(b, y + half, 0.009),
          offset(a, -x - half, 0.009),
        );
      }
    for (const sign of section.doubleLine ? [-1, 1] : [0]) {
      const left = (sign * 0.9 - 0.5) * section.stripe,
        right = left + section.stripe;
      const u = shift(top, miter, left),
        v = shift(top, miter, right);
      const role = id + ".median." + String(sign + 1);
      skin.quad(role, "divider", offset(a, -left, 0.009), u, v, offset(a, -right, 0.009));
      skin.quad(role, "divider", u, offset(b, left, 0.009), offset(b, right, 0.009), v);
    }
  }
  const last = skin.contact.length;
  let joined = 0;
  for (const arm of arms)
    for (const [i, socket] of arm.sockets.entries()) {
      const source = arm.source.strips[i];
      if (!source || !checkJoin(source, socket).ok)
        throw new RangeError("Disconnected strip " + socket.id);
      measuredWidth(skin.contact, { first, last }, socket);
      joined++;
    }
  if (node.footY !== undefined) {
    const foot: Point = [c[0], node.footY, c[2]];
    const width = Math.min(3, node.radius * 0.3);
    if (c[1] - p.thickness <= node.footY) throw new RangeError("Buried hub support");
    beam(skin, id + ".pier", "shaft", foot, down(c), width, width, true);
    cells.push(shaftCell(id, foot, width / Math.SQRT2, c[1]));
  }
  return joined;
}
