import {
  fortificationAccess,
  fortificationProfile,
  gateDrumRadius,
  towerSockets,
  type EnclosureProfile,
  type EnclosureSpec,
} from "@scenurgy/buildings-pack/fortification/profile";
import type { Vec3 } from "@scenurgy/contracts";
import type { Bounds, XZ, XYZ } from "../../contracts";
import { boundsOf, dice, pointInPolygon } from "../../core";
import { touches } from "../../core/spatial";
import { distance, heading, interpolate, offset, cut, crosses, sweep } from "../metric";
import { type GateStation, type RoadLeg, roadY } from "./road";
import { edges, refuse, turn } from "./survey";
import type { Belt, Crossing, FortifiedInput, FortifiedPiece, WorldPort } from "./types";

const width = 3.4;
const arr = (p: XYZ): Vec3 => [p.x, p.y, p.z];
const normalize = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const centre = (a: XZ, b: XZ) => interpolate(a, b, 0.5);
function transform(at: XYZ, yaw: number, p: Vec3): XYZ {
  return { ...offset(at, yaw, p[0], p[2]), y: at.y + p[1] };
}
const id = (input: FortifiedInput, belt: Belt, kind: string, ...points: (XZ | number)[]) =>
  JSON.stringify([
    input.id,
    "enclosure",
    belt,
    kind,
    ...points.map((p) => (typeof p === "number" ? p : [p.x, p.z])),
  ]);
const mixSeed = (input: FortifiedInput, key: string) =>
  Math.floor(dice(input.seed, key) * 4294967296) >>> 0;

function measure(input: FortifiedInput, belt: Belt, p: XZ) {
  const y = input.groundAt(p),
    wet = input.wetDistance?.(p) ?? Infinity;
  if (!Number.isFinite(y) || wet < 2.2 || Number.isNaN(wet))
    refuse(input, "terrain", "A masonry bearing is wet or has no surveyed elevation", belt, p);
  return y;
}
const rect = (x0: number, x1: number, z0: number, z1: number): XZ[] => [
  { x: x0, z: z0 },
  { x: x0, z: z1 },
  { x: x1, z: z1 },
  { x: x1, z: z0 },
];
function sites(p: EnclosureProfile): XZ[][] {
  const round = (x: number, z: number, r: number) => {
    const n = p.round ? 16 : 4,
      phase = p.round ? 0 : -Math.PI / 4;
    return Array.from({ length: n }, (_, i) =>
      offset({ x, z }, phase + (Math.PI * 2 * i) / n, 0, r),
    );
  };
  const w = p.width / 2;
  if (p.kind === "tower") {
    return [
      round(0, 0, p.radius),
      ...towerSockets(p).map(({ yaw, reach }) =>
        rect(-w, w, 0, reach).map((v) => offset({ x: 0, z: 0 }, yaw, v.x, v.z)),
      ),
    ];
  }
  if (p.kind === "gatehouse") {
    const span = p.span / 2,
      deep = p.length / 2;
    const r = gateDrumRadius(p),
      x = (span + p.passWidth / 2) / 2;
    return [
      rect(-span, span, -deep - 0.046, deep + 0.046),
      round(-x, -w - r - 0.045, 1.065 * r),
      round(x, -w - r - 0.045, 1.065 * r),
    ];
  }
  const z = p.length / 2;
  return [rect(-w - (p.outer ? 0.033 : 0.125), w + 0.033, -z, z)];
}
function worldSites(p: EnclosureProfile, at: XZ, yaw: number) {
  return sites(p).map((polygon) => polygon.map((q) => offset(at, yaw, q.x, q.z)));
}
function checkObstacle(input: FortifiedInput, belt: Belt, claim: Bounds, at: XZ) {
  const hit = input.obstacles?.find((r) => touches(r.bounds, claim));
  if (hit)
    refuse(
      input,
      "collision",
      "The fitted enclosure crosses an existing reserve: " + hit.id,
      belt,
      at,
    );
}
/** Sample the wall's full width and the two end planes. Since the native
 * footings are ramps between sampled grade datums, rise between these
 * witnesses must be hidden by real embed depth, never a flat floating slab. */
function stripFoundation(input: FortifiedInput, belt: Belt, a: XYZ, b: XYZ) {
  const d = distance(a, b),
    n = Math.ceil(d / 2.5),
    ya = heading(a, b);
  let embed = 0.95;
  for (let i = 0; i <= n; i++) {
    const p = interpolate(a, b, i / n),
      line = a.y + ((b.y - a.y) * i) / n;
    for (const x of [-width / 2, 0, width / 2]) {
      const at = offset(p, ya, x, 0),
        y = measure(input, belt, at);
      embed = Math.max(embed, line - y + 0.19);
      if (y - line > 2.15)
        refuse(
          input,
          "terrain",
          "The actual land would bury the wall walk or its shoulder",
          belt,
          at,
        );
    }
  }
  if (embed > 4)
    refuse(
      input,
      "terrain",
      "Wall foundation would have to bridge a cut in the terrain",
      belt,
      centre(a, b),
    );
  return embed;
}
/** Find a level stock base projected on sloping ground. Reserve the full
 * OBB in XZ for buildability, but use a separate native contact source. */
function foundation(input: FortifiedInput, belt: Belt, at: XYZ, yaw: number, spec: EnclosureSpec) {
  const recipe = fortificationProfile(spec);
  const box = fortificationAccess(recipe).bounds;
  const support = sites(recipe);
  const cols = Math.ceil((box.max[0] - box.min[0]) / 2.5),
    rows = Math.ceil((box.max[2] - box.min[2]) / 2.5);
  let embed = 1.18;
  for (let i = 0; i <= cols; i++)
    for (let j = 0; j <= rows; j++) {
      const x = box.min[0] + ((box.max[0] - box.min[0]) * i) / cols,
        z = box.min[2] + ((box.max[2] - box.min[2]) * j) / rows;
      if (!support.some((poly) => pointInPolygon({ x, z }, poly))) continue;
      const w = transform(at, yaw, [x, 0, z]);
      const y = measure(input, belt, w);
      embed = Math.max(embed, at.y - y + 0.22);
      if (y - at.y > 2.15)
        refuse(
          input,
          "terrain",
          "No level bearing that keeps this opening or landing accessible",
          belt,
          w,
        );
    }
  if (embed > 4)
    refuse(
      input,
      "terrain",
      "Courtyard slope is deeper than this module's supported foundation",
      belt,
      at,
    );
  return embed;
}
function build(
  input: FortifiedInput,
  belt: Belt,
  key: string,
  at: XYZ,
  yaw: number,
  spec: EnclosureSpec,
) {
  const result = () => {
    const params = fortificationProfile({
      ...spec,
      width,
      outer: belt === "outer",
      seed: mixSeed(input, key),
    });
    const { ports } = fortificationAccess(params);
    const hulls = worldSites(params, at, yaw);
    const claim = boundsOf(hulls.flat());
    // Occupied stock, not the rotated AABB of a round tower, has to fit the
    // surveyed land. Reject through-cuts on concave outline fences too.
    for (const hull of hulls)
      for (const [p, q] of edges(hull)) {
        if (
          !pointInPolygon(p, input.envelope) ||
          !pointInPolygon(q, input.envelope) ||
          edges(input.envelope).some(([a, b]) => {
            const hit = cut(p, q, a, b);
            return (
              hit &&
              hit.t > 1e-7 &&
              hit.t < 1 - 1e-7 &&
              !pointInPolygon(
                interpolate(p, q, Math.min(0.999999, hit.t + 0.000001)),
                input.envelope,
              )
            );
          })
        )
          refuse(
            input,
            "setback",
            "Occupied stock crosses the outline of the surveyed town",
            belt,
            p,
          );
      }
    checkObstacle(input, belt, claim, at);
    const world: WorldPort[] = ports.map(({ center, outward, ...port }) => ({
      ...port,
      center: transform(at, yaw, center),
      outward: transform({ x: 0, z: 0, y: 0 }, yaw, outward),
    }));
    return {
      id: key,
      belt,
      classId:
        spec.kind === "wall"
          ? "curtain-wall"
          : spec.kind === "gatehouse"
            ? "town-gatehouse"
            : "wall-tower",
      at: { ...at },
      yaw,
      params,
      ports: world,
      claim,
      sites: hulls,
    } satisfies FortifiedPiece;
  };
  try {
    return result();
  } catch (error) {
    if (error instanceof RangeError) refuse(input, "fit", error.message, belt, at);
    throw error;
  }
}
function port(input: FortifiedInput, p: FortifiedPiece, key: string) {
  const result = p.ports.find((r) => r.id === key);
  if (!result)
    refuse(input, "fit", "The native piece has no required socket: " + key, p.belt, p.at);
  return result;
}
function exact(input: FortifiedInput, belt: Belt, a: WorldPort, b: WorldPort) {
  const xyz = arr(a.center).map((v, k) => v - Number(arr(b.center)[k]));
  const normal = arr(a.outward).map((v, k) => v + Number(arr(b.outward)[k]));
  if (
    Math.hypot(...xyz) > 1e-6 ||
    Math.hypot(...normal) > 1e-6 ||
    Math.abs(a.width - b.width) > 1e-6
  )
    refuse(input, "fit", "Stock attachments do not meet in the same walk plane", belt, a.center);
}

interface Node {
  piece: FortifiedPiece;
  arrival: WorldPort;
  departure: WorldPort;
}
function tower(input: FortifiedInput, belt: Belt, p: XZ, prev: XZ, next: XZ): Node {
  const start = heading(p, prev),
    end = heading(p, next),
    angle = turn(start, end);
  const flip = angle > Math.PI,
    corner = (flip ? 2 * Math.PI - angle : angle) * (180 / Math.PI);
  const baseY = measure(input, belt, p);
  if (corner < 65 - 1e-6)
    refuse(input, "clearance", "Contour corner is too sharp for two receiving walks", belt, p);
  const key = id(input, belt, "tower", p),
    variety = dice(input.seed, key);
  const at = { ...p, y: baseY },
    yaw = normalize(flip ? end : start);
  const bore = Math.min(distance(p, prev), distance(p, next)) / 2 - 3.7;
  if (bore < 3)
    refuse(input, "clearance", "The two neighbouring tower collars leave no curtain", belt, p);
  const params: EnclosureSpec = {
    kind: "tower",
    width,
    height: belt === "outer" ? 6.1 : 9.25,
    corner: Math.min(180, corner),
    radius: Math.min(bore, (belt === "outer" ? 3.8 : 4.5) + variety * 0.9),
    round: corner < 87 || variety > 0.43,
    capHeight: belt === "outer" ? 1.65 : 2.65 + 0.62 * variety,
    roofRise: belt === "outer" ? (variety > 0.88 ? 1.5 : 0) : 3.6 + 2.35 * variety,
    outer: belt === "outer",
  };
  const p1 = build(input, belt, key, at, yaw, {
    ...params,
    foundation: foundation(input, belt, at, yaw, params),
  });
  return {
    piece: p1,
    arrival: port(input, p1, flip ? "walk.b" : "walk.a"),
    departure: port(input, p1, flip ? "walk.a" : "walk.b"),
  };
}
function gate(input: FortifiedInput, belt: Belt, station: GateStation, arc: readonly [XZ, XZ]) {
  const { at, leg, length, chainage } = station;
  // In a CCW XZ contour, local +X follows the arc and local +Z points in.
  const wallYaw = heading(arc[0], arc[1]),
    yaw = normalize(wallYaw - Math.PI / 2);
  if (Math.cos(yaw - leg.yaw) < 1 - 1e-7)
    refuse(
      input,
      "approach",
      "The selected public road does not enter the town at this gate",
      belt,
      at,
    );
  const west = offset(at, yaw, 0, -length / 2),
    east = offset(at, yaw, 0, length / 2);
  const y0 = roadY(input, west),
    y1 = roadY(input, east);
  if (!Number.isFinite(y0 + y1) || Math.abs(y1 - y0) > length * 0.08)
    refuse(input, "terrain", "A level passage cannot meet the public approach grade", belt, at);
  const key = id(input, belt, "gate", arc[0], arc[1]),
    pivot = { ...at, y: y0 };
  const spec: EnclosureSpec = {
    kind: "gatehouse",
    width,
    span: belt === "outer" ? 16 : 19.5,
    length,
    height: belt === "outer" ? 6.1 : 9.25,
    rise: y1 - y0,
    passWidth: input.road.width + 0.35,
    passHeight: belt === "outer" ? 4.66 : 5.2,
    crown: belt === "outer" ? -0.41 : 0.22,
    capHeight: belt === "outer" ? 2.05 : 3.25,
    roofRise: belt === "outer" ? 0 : 4.4,
    outer: belt === "outer",
  };
  const piece = build(input, belt, key, pivot, yaw, {
    ...spec,
    foundation: foundation(input, belt, pivot, yaw, spec),
  });
  const a = port(input, piece, "street.outer"),
    b = port(input, piece, "street.inner");
  const along = (s: number) => interpolate(leg.a, leg.b, (s - leg.start) / (leg.end - leg.start));
  const interval = [chainage - length / 2, chainage + length / 2] as const;
  if (
    distance(a.center, along(interval[0])) > 1e-5 ||
    distance(b.center, along(interval[1])) > 1e-5 ||
    a.width < input.road.width ||
    b.width < input.road.width ||
    Number(a.clearHeight) < 2.12 ||
    Number(b.clearHeight) < 2.12
  )
    refuse(
      input,
      "clearance",
      "Native portal does not cover the original surveyed street",
      belt,
      at,
    );
  const crossing: Crossing = { id: key, belt, a, b, interval };
  return {
    crossing,
    node: {
      piece,
      arrival: port(input, piece, "walk.west"),
      departure: port(input, piece, "walk.east"),
    },
  };
}
function wall(
  input: FortifiedInput,
  belt: Belt,
  arc: readonly [XZ, XZ],
  a: WorldPort,
  b: WorldPort,
  index: number,
) {
  const d = distance(a.center, b.center),
    yaw = heading(a.center, b.center);
  if (d < 5)
    refuse(
      input,
      "clearance",
      "Foundations or hub necks consume the whole curtain",
      belt,
      a.center,
    );
  const n = Math.ceil(d / 46);
  const pieces: FortifiedPiece[] = [];
  let remaining = a;
  for (let j = 0; j < n; j++) {
    const u = j / n,
      v = (j + 1) / n,
      low = interpolate(a.center, b.center, u),
      high = interpolate(a.center, b.center, v);
    const A = measure(input, belt, low),
      B = measure(input, belt, high);
    const original = (r: number) => a.center.y + (b.center.y - a.center.y) * r;
    const Y =
      j === 0 ? a.center.y : original(u) * 0.55 + (A + (belt === "outer" ? 6.1 : 9.25)) * 0.45;
    const Z =
      j === n - 1 ? b.center.y : original(v) * 0.55 + (B + (belt === "outer" ? 6.1 : 9.25)) * 0.45;
    const key = id(input, belt, "wall", arc[0], arc[1], index, j);
    const at = { ...centre(low, high), y: A };
    if (Math.abs(Z - Y) > (d / n) * 0.125 + 1e-6 || Math.abs(B - A) > (d / n) * 0.25)
      refuse(input, "terrain", "Walk slope or curtain footing is beyond stock bounds", belt, at);
    const p = build(input, belt, key, at, yaw, {
      kind: "wall",
      length: d / n,
      width,
      height: Y - A,
      rise: Z - Y,
      groundRise: B - A,
      foundation: stripFoundation(input, belt, { ...low, y: A }, { ...high, y: B }),
    });
    const front = port(input, p, "walk.a");
    exact(input, belt, remaining, front);
    remaining = port(input, p, "walk.b");
    pieces.push(p);
  }
  exact(input, belt, remaining, b);
  return pieces;
}

/** Reject a second object or the original street if stock footprint really
 * visits it. Axial joins can touch; adjacent bearing boxes may overlap
 * conservatively at a bend. Different arcs cannot borrow that exception. */
function piecesClear(
  input: FortifiedInput,
  pieces: readonly FortifiedPiece[],
  route: readonly RoadLeg[],
  crossing: Crossing,
) {
  for (const p of pieces) {
    if (p.id === crossing.id) continue;
    for (const road of route) {
      const lane = sweep(road.a, road.b, input.road.width * 0.5 + 0.12);
      if (!touches(lane.bounds, p.claim)) continue;
      if (
        p.sites.some(
          (stock) =>
            pointInPolygon(lane.a, stock) ||
            pointInPolygon(lane.b, stock) ||
            edges(stock).some(([a, b]) => crosses(lane, sweep(a, b, 0))),
        )
      )
        refuse(
          input,
          "collision",
          "The unmodified road collides with a curtain or tower outside its gate",
          p.belt,
          p.at,
        );
    }
  }
}
export function fitBelt(
  input: FortifiedInput,
  belt: Belt,
  ring: readonly XZ[],
  s: GateStation,
  route: readonly RoadLeg[],
) {
  const arcs = edges(ring),
    selected = arcs[s.edge];
  if (!selected) refuse(input, "approach", "No gate station on the belt", belt);
  const gatehouse = gate(input, belt, s, selected);
  const nodes = ring.map((p, i) =>
    tower(
      input,
      belt,
      p,
      ring[(i + ring.length - 1) % ring.length] ?? p,
      ring[(i + 1) % ring.length] ?? p,
    ),
  );
  const pieces: FortifiedPiece[] = [];
  for (const [i, arc] of arcs.entries()) {
    const a = nodes[i],
      b = nodes[(i + 1) % nodes.length];
    if (!a || !b) refuse(input, "fit", "Missing a closed contour junction", belt);
    pieces.push(a.piece);
    if (i === s.edge) {
      const n = gatehouse.node;
      pieces.push(
        ...wall(input, belt, arc, a.departure, n.arrival, 0),
        n.piece,
        ...wall(input, belt, arc, n.departure, b.arrival, 1),
      );
    } else pieces.push(...wall(input, belt, arc, a.departure, b.arrival, 0));
  }
  for (const [i, left] of pieces.entries())
    for (let j = i + 2; j < pieces.length; j++) {
      if (i === 0 && j === pieces.length - 1) continue;
      const right = pieces[j];
      if (right && overlaps(left, right))
        refuse(
          input,
          "collision",
          "Non-neighbouring sections overlap within the same belt",
          belt,
          left.at,
        );
    }
  piecesClear(input, pieces, route, gatehouse.crossing);
  return { pieces, crossing: gatehouse.crossing };
}

/** @param a - A structural occupancy candidate. @param b - Another
 * candidate which is not the neighbour on its certified seam.
 * @returns True only if conservative oriented sites actually overlap.
 * Two diagonals with intersecting AABBs are not themselves a collision. */
export function overlaps(a: FortifiedPiece, b: FortifiedPiece) {
  if (!touches(a.claim, b.claim)) return false;
  const contacts = (u: readonly XZ[], v: readonly XZ[]) => {
    for (const [a, b] of [...edges(u), ...edges(v)]) {
      const dx = b.z - a.z,
        dz = a.x - b.x,
        length = Math.hypot(dx, dz);
      if (length < 1e-8) continue;
      const f = (p: XZ) => (p.x * dx + p.z * dz) / length;
      const q = u.map(f),
        r = v.map(f);
      if (Math.max(...q) <= Math.min(...r) + 1e-6 || Math.max(...r) <= Math.min(...q) + 1e-6)
        return false;
    }
    return true;
  };
  return a.sites.some((u) => b.sites.some((v) => contacts(u, v)));
}
