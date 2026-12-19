import type {
  Instance,
  Line,
  PageInput,
  Parts,
  Surface,
  XZ,
} from "../contracts";
import {
  boundsOf,
  dice,
  inBounds,
  pointInPolygon,
  segmentDistance,
} from "../core";
import { expand, touches } from "../core/spatial";
import { placement } from "../terrain/vegetation";
import { distance, heading, interpolate, offset, relative } from "./metric";
import { accessCourses, type AccessCurve } from "./quay-access-paving";
import {
  coversVeto,
  gravel,
  inspect,
  islands,
  profile,
  roadLip,
  routeWidth,
  sectionRows,
  surfaceContact,
} from "./grove-pocket";

/** The canonical paved section keeps the centreline, both surveyed edges and local up. */
type Course = ReturnType<typeof accessCourses>[number];
type Island = ReturnType<typeof islands> extends Generator<infer T> ? T : never;
/** An authored leg oriented toward its shared public land, all dimensions in metres. */
type Bank = { a: XZ; b: XZ; street: Line; yaw: number; hand: number };
/** Trial mouth with independent inward normals into green and into the existing walk. */
type Gate = { at: XZ; inward: XZ; intoWalk: XZ; frame: Bank };
type Destination =
  | { kind: "seat"; shade: Instance }
  | { kind: "through"; gate: Gate; detour: number };

export const groveDestinationLayout = "grove-destination";
/** 1.82 m clear passing width; all width is measured from the physical surface. */
const half = 0.91;
/** 32 strips keep curvature and contact within a small one-draw stock packet. */
const sections = 32;

const move = (p: XZ, d: XZ, n: number): XZ => ({
  x: p.x + d.x * n,
  z: p.z + d.z * n,
});
/** Metres of extra width on either side; selected only if real fitted stock occupies it. */
type RestShape = {
  left: number;
  right: number;
  shift: number;
  long?: -1 | 1;
  separate?: true;
  rich?: true;
};
const compact: RestShape = { left: 0, right: 0, shift: 0 };

/** Curved expansions follow the same continuous path sections (no park slab).
 * The asymmetric 3–6 metre deep mid-bay gives companion seats their own
 * shoulder, separate from the terminal rest. */
function groveBay(rows: readonly Course[], shape: RestShape) {
  const tip = rows.at(-1)!;
  return rows.map((q) => {
    const back = distance(tip, q);
    const swell = 0.9 * Math.max(0, 1 - ((back - 1.52) / 2.03) ** 2);
    const leftMid = shape.separate
      ? 8.7 + shape.shift
      : 4.0 + shape.shift + (shape.long === -1 ? 1.6 : 0);
    const rightMid = shape.separate
      ? 8.7 - shape.shift
      : 4.4 - shape.shift + (shape.long === 1 ? 1.6 : 0);
    const left =
      shape.left *
      Math.max(
        0,
        1 -
          ((back - leftMid) /
            (shape.separate ? 3.1 : shape.long === -1 ? 4.8 : 3.4)) **
            2,
      );
    const right =
      shape.right *
      Math.max(
        0,
        1 -
          ((back - rightMid) /
            (shape.separate ? 3.1 : shape.long === 1 ? 4.8 : 3.4)) **
            2,
      );
    return {
      ...q,
      left: move(q.left, q.side, -Math.max(left, swell)),
      right: move(q.right, q.side, Math.max(right, swell)),
    };
  });
}

/** Seed ranks a mirrored pair of asymmetric plans, never an unconditional
 * count. An occupied apron is made only when an extra seat actually fits. */
function offeredRestShapes(seed: number, key: string): readonly RestShape[] {
  const hand = dice(seed, key + ":rest-hand") > 0.5;
  const shift = (dice(seed, key + ":rest-shift") - 0.5) * 1.1;
  const left = { left: 1.63, right: 0, shift },
    right = { left: 0, right: 1.65, shift: -shift };
  const longL = { left: 1.77, right: 0, shift, long: -1 as const },
    longR = { left: 0, right: 1.77, shift: -shift, long: 1 as const };
  return [
    { left: 1.58, right: 1.44, shift },
    ...(hand ? [longL, longR, left, right] : [longR, longL, right, left]),
  ];
}

/** Survey the entire asymmetric footprint rather than a wide radial buffer
 * around its centreline. All geometry remains outside stem clearance. */
function clipsRoots(plant: Instance, footprint: readonly XZ[]) {
  const guard = plant.classId === "tree" ? 1.62 : 0.9;
  return (
    pointInPolygon(plant.at, footprint) ||
    footprint.some(
      (p, i) =>
        segmentDistance(plant.at, p, footprint[(i + 1) % footprint.length]!) <
        guard,
    )
  );
}

/** Stations use the real street centreline only to propose mouths. The
 * native sidewalk triangles must subsequently certify both joins. */
function bank(a: XZ, b: XZ, street: Line, witness: XZ): Bank {
  const yaw = heading(a, b);
  return { a, b, street, yaw, hand: Math.sign(relative(a, yaw, witness).x) };
}

/** @param z - Centreline distance from the start node.
 * @returns The sidewalk candidate 14.5 cm inboard of the nominal outer lip.
 * The 1.38 m reverse probe is a clearance measurement, not a curb width. */
function gate(frame: Bank, z: number): Gate {
  const axis = { x: 0, z: 0 };
  return {
    frame,
    at: offset(
      frame.a,
      frame.yaw,
      frame.hand * (routeWidth(frame.street) / 2 - 0.145),
      z,
    ),
    inward: offset(axis, frame.yaw, frame.hand, 0),
    intoWalk: offset(axis, frame.yaw, -frame.hand * 1.38, 0),
  };
}

/** @returns The named original asphalt/sidewalk occurrence and its surveyed elevation. */
function receiving(g: Gate, row: Course, roads: readonly Instance[]) {
  for (const road of roads) {
    if (road.source !== g.frame.street.id) continue;
    const y = roadLip(road, row, g.intoWalk);
    if (y !== undefined) return { road, y };
  }
  return undefined;
}

/** Signed perpendicular metres from a measured mouth; negative is the vehicle side. */
function signedLip(p: XZ, g: Gate) {
  return (p.x - g.at.x) * g.inward.x + (p.z - g.at.z) * g.inward.z;
}

/** Draw a useful connection only when two independent certified walks
 * shorten the real route around the block. A narrow side kerb fails later
 * even when its authored centreline is suitable. */
function* shortcuts(site: Island, home: Bank, witness: XZ) {
  const length = distance(site.a, site.b);
  const runs = site.poly.slice(1).map((p, i) => distance(p, site.poly[i]!));
  const around = runs.reduce((a, b) => a + b, 0);
  let travelled = 0;
  for (const [i, lengthB] of runs.entries()) {
    const from = site.poly[i]!,
      to = site.poly[i + 1]!,
      start = travelled;
    travelled += lengthB;
    // 26 m leaves junction setbacks at both ends of the leg. The three
    // stations sample its middle rather than inventing a new crossing.
    if (lengthB < 26) continue;
    const opposite = bank(from, to, site.loop, witness);
    for (const t of [0.5, 0.32, 0.68]) {
      const b = gate(opposite, lengthB * t);
      const at = relative(home.a, home.yaw, b.at).z;
      for (const shift of [0, -6, 6, -11, 11]) {
        const z = at + shift;
        if (z < 13 || z > length - 13) continue;
        const a = gate(home, z),
          gap = distance(a.at, b.at);
        const along = start + t * lengthB;
        const detour = Math.min(z + along, length - z + around - along);
        // A detour under 35% + six metres is not a useful new route.
        // The measured curve is checked again below, not just this chord.
        if (gap >= 16 && gap <= 39 && detour > gap * 1.35 + 6)
          yield { a, goal: { kind: "through", gate: b, detour } as const };
      }
    }
  }
}

/** Existing lime crowns nominate their natural shaded ground; a stop is
 * meaningful only well inside the grove and near a second retained tree.
 * Jitter chooses among physically distinct openings, not among map names. */
function shadeClearings(
  site: Island,
  main: Bank,
  trees: readonly Instance[],
  seed: number,
) {
  const points: { at: XZ; shade: Instance; score: number; depth: number }[] =
    [];
  for (const shade of trees) {
    const r = Number(shade.params?.radius ?? 0);
    if (r < 3.2 || Number(shade.params?.height ?? 0) < 8) continue;
    const phase = 2 * Math.PI * dice(seed, shade.id + ":seat-clearing");
    for (let j = 0; j < 12; ++j) {
      const angle = phase + (j * Math.PI) / 6;
      const at = offset(shade.at, angle, r * 0.93, 0);
      const fixed = relative(main.a, main.yaw, at),
        depth = fixed.x * main.hand - routeWidth(main.street) / 2;
      // Stops need 11–32 m of genuine depth behind the street, not a
      // bench on the drive apron. Keep its usable envelope off the edge.
      if (
        depth < 11 ||
        depth > 48 ||
        fixed.z < 15 ||
        fixed.z > distance(main.a, main.b) - 15 ||
        !pointInPolygon(at, site.poly)
      )
        continue;
      const diverse = trees.filter(
        (t) => t.id !== shade.id && distance(at, t.at) < 10,
      );
      if (!diverse.length || diverse.some((t) => distance(at, t.at) < 3.02))
        continue;
      const edge = Math.min(
        ...site.poly.map((p, i) =>
          segmentDistance(at, p, site.poly[(i + 1) % site.poly.length]!),
        ),
      );
      if (edge <= 7.5) continue;
      points.push({
        at,
        shade,
        depth,
        score:
          Math.min(3, diverse.length) * 1.45 -
          Math.abs(depth - 20) * 0.2 +
          dice(seed, shade.id + ":opening:" + j) * 0.52,
      });
    }
  }
  return points;
}

/** A compact Bézier leaves the curb square and relaxes toward a clear rest bay.
 * @param bend - Alternative terminal tangent, in radians; avoids trunks, not streets.
 * @returns The four absolute cubic control points in metre coordinates. */
function benchMouth(start: Gate, end: XZ, bend: number) {
  const along = Math.atan2(end.x - start.at.x, end.z - start.at.z),
    span = distance(start.at, end);
  return [
    start.at,
    move(start.at, start.inward, span * 0.3),
    offset(end, along + bend, 0, -span * 0.25),
    end,
  ] as const;
}

/** Existing perennial stock is reserved independently of the proposed route. */
function woody(terrain: Parts) {
  return terrain.instances.filter((i) =>
    ["tree", "shrub", "boulder", "rock"].includes(i.classId),
  );
}

/** Grass in the old projection is clipped at actual blade vertices. Far
 * clumps stay a little farther back so their sparse silhouette cannot hide
 * the walking lip or intersect the usable space in front of a bench. */
function clipsHerbs(
  terrain: Parts,
  quads: readonly XZ[][],
  out: ReturnType<typeof boundsOf>,
  seats: readonly Instance[],
) {
  const far = terrain.instances.some(i => i.params?.groveFarRadius !== undefined);
  const resting = far ? seats.map(seat => {
    let extent = 0;
    for (const mesh of seat.meshes) for (let j = 0; j < mesh.positions.length; j += 3)
      extent = Math.max(extent, Math.hypot(mesh.positions[j]!, mesh.positions[j + 2]!));
    return { at: seat.at, extent: extent + 0.55 };
  }) : [];
  return new Set(terrain.instances.filter((i) => {
    if (i.classId !== "grass") return false;
    const farRadius = Number(i.params?.groveFarRadius ?? 0);
    if (farRadius > 0) {
      const radius = farRadius + 0.22;
      return resting.some(r => distance(i.at, r.at) < farRadius + r.extent) ||
        (touches(expand({ min: i.at, max: i.at }, radius), out) &&
          quads.some(q => pointInPolygon(i.at, q) ||
            q.some((p, j) => segmentDistance(i.at, p, q[(j + 1) % q.length]!) < radius)));
    }
    return touches(expand({ min: i.at, max: i.at }, 1.6), out) &&
      i.meshes.some(m => {
        for (let j = 0; j < m.positions.length; j += 3)
          if (quads.some(q => pointInPolygon(
            offset(i.at, i.yaw, m.positions[j]!, m.positions[j + 2]!), q,
          ))) return true;
        return false;
      });
  }).map(i => i.id));
}

/** @param trees - Retained living crown inventory, never fabricated planting.
 * @returns A measured stock subset. Extra benches are lateral to the 1.82 m
 * clear corridor and face the path; none occupy an unsupported green patch.
 * A single synchronous provider result backs all placements for shared mesh
 * storage. Bench-to-bench and path-edge contact use the actual envelopes. */
async function restStock(
  input: PageInput,
  key: string,
  rows: readonly Course[],
  ground: number,
  shade: Instance,
  trees: readonly Instance[],
  shape: RestShape,
) {
  const q = rows.at(-2)!,
    old = rows.at(-5)!,
    context = input.contextAt(q);
  if (distance(q, shade.at) > Number(shade.params?.radius ?? 0) * 0.97) return;
  const stock = await input.resolve({
    id: key,
    classId: "bench",
    seed: input.map.seed,
    lod: input.lod,
    context,
    streetside: "square",
    params: { places: 3, shell: "wood", width: 0.54, gap: 0, armEnds: false },
    maxWidth: 2.5,
    maxDepth: 0.9,
    ...(input.signal && { signal: input.signal }),
  });
  if (stock.issue) return;
  const a = stock.asset;
  if (
    a.classId !== "bench" ||
    a.meshes.every((m) => !m.indices.length) ||
    a.max.x - a.min.x > 2.5 ||
    a.max.z - a.min.z > 0.95
  )
    return;
  const back = rows.slice(-21),
    paved = [...back.map((r) => r.left), ...back.map((r) => r.right).reverse()];
  const installed: { item: Instance; shade: string; center: XZ }[] = [];
  const offer = (
    pos: XZ,
    yaw: number,
    id: string,
    crown: Instance,
    corridor?: { row: Course; yaw: number; hand: number },
  ) => {
    if (
      distance(pos, crown.at) > Number(crown.params?.radius ?? 0) * 0.97 ||
      installed.some((old) => distance(old.center, pos) < 2.8)
    )
      return;
    const bearing = placement(a, pos, ground + 0.07, yaw);
    const feet = [a.min.x, a.max.x].flatMap((x) =>
      [a.min.z, a.max.z].map((z) => offset(bearing.at, yaw, x, z)),
    );
    if (
      !pointInPolygon(pos, paved) ||
      feet.some(
        (p) => !pointInPolygon(p, paved) || !inspect(input.contextAt(p)),
      )
    )
      return;
    if (
      corridor &&
      feet.some(
        (p) =>
          relative(corridor.row, corridor.yaw, p).x * corridor.hand <
          half + 0.12,
      )
    )
      return;
    const context = input.contextAt(pos);
    const item = {
      id,
      classId: a.classId,
      providerId: a.providerId,
      at: bearing.at,
      yaw,
      meshes: a.meshes,
      params: a.params,
      context,
    } satisfies Instance;
    installed.push({ item, shade: crown.id, center: pos });
    return item;
  };
  if (!offer(q, heading(q, old), key + ":rest", shade)) return;
  // Try the longest usable shoulder opening first; a mate occupies a
  // side stance with an orientation off the terminal-facing axis.
  const tip = rows.at(-1)!;
  for (const hand of [-1, 1]) {
    if ((hand < 0 ? shape.left : shape.right) < 1.35) continue;
    // These stations are visible destinations, not evenly spaced points.
    // Long shaded edges may carry two differently angled companions.
    const capacity = shape.long === hand ? 2 : 1;
    const stations = rows
      .filter((r) => {
        const back = distance(tip, r);
        return shape.separate
          ? back >= 6.8 && back <= 10.8
          : back >= 2.85 && back <= (capacity === 2 ? 9.4 : 6.5);
      })
      .map((r) => ({
        r,
        back: distance(tip, r),
        rank: dice(
          input.map.seed,
          key + ":" + hand + ":" + Math.round(distance(tip, r) * 4),
        ),
      }))
      .sort(
        (a, b) =>
          Math.abs(a.back - (shape.separate ? 8.6 : 4.2)) -
          Math.abs(b.back - (shape.separate ? 8.6 : 4.2)) +
          (a.rank - b.rank) * 1.45,
      );
    let fitted = 0;
    for (const station of stations) {
      const row = station.r;
      const front = Math.atan2(-row.side.z, row.side.x);
      const inward = Math.atan2(-row.side.x * hand, -row.side.z * hand);
      const width = distance(row, hand < 0 ? row.left : row.right);
      for (const separation of [1.55, 1.72, 1.86]) {
        if (width < separation + 0.36) continue;
        const pos = move(row, row.side, separation * hand);
        const crown = trees.find(
          (t) =>
            (!shape.separate || t.id !== shade.id) &&
            distance(pos, t.at) <= Number(t.params?.radius ?? 0) * 0.97 &&
            Number(t.params?.radius ?? 0) >= 3.2 &&
            Number(t.params?.height ?? 0) >= 8,
        );
        const angle =
          (0.15 +
            0.2 *
              dice(input.map.seed, key + ":rotate:" + hand + ":" + fitted)) *
          (fitted ? 1 : -1);
        if (
          crown &&
          (!shape.separate || distance(pos, q) >= 6.2) &&
          offer(
            pos,
            inward + angle * hand,
            key + ":" + (hand < 0 ? "left" : "right") + ":" + fitted,
            crown,
            { row, yaw: front, hand },
          )
        ) {
          ++fitted;
          break;
        }
      }
      if (fitted === capacity) break;
    }
  }
  return installed;
}

type ParkBay = {
  index: number;
  edge: -1 | 1;
  land: number;
  radius: number;
  point: XZ;
  shade: Instance;
  facing: number;
  width?: number;
  room?: number;
  plateau?: number;
};
/** @param rows - Arc-sampled route. Returns true physical metre stations, not t. */
function measures(rows: readonly Course[]) {
  const d = [0];
  for (let i = 1; i < rows.length; i++)
    d.push(d[i - 1]! + distance(rows[i - 1]!, rows[i]!));
  return d;
}

/** Complete the entry grade before the occupied bays. Using metres of
 * walked length (not normalized cubic t) keeps a forty-metre park link
 * from spreading the curb taper under the first bench. A 6.6 m run
 * allows a smoothed 20 cm drop with maximum centre grade below 5%.
 * The same native strip slope gate still verifies its two actual edges. */
function roomGrade(rows: readonly Course[], lip: number, earth: number) {
  const d = measures(rows);
  return rows.map((r, i) => {
    const t = Math.min(1, d[i]! / 6.6),
      blend = t * t * (3 - 2 * t);
    return { ...r, y: lip + (earth + 0.07 - lip) * blend };
  });
}
/** Each occupied pocket widens only the shoulder needed by its actual
 * seat-and-stand clearance. Isolated shoulders leave green between them. */
function joinBays(
  rows: readonly Course[],
  d: readonly number[],
  bays: readonly ParkBay[],
) {
  return rows.map((q, i) => {
    let left = distance(q, q.left),
      right = distance(q, q.right);
    for (const b of bays) {
      const shoulder = Math.max(
        0,
        Math.abs(d[i]! - (b.room ?? b.land)) - (b.plateau ?? 0),
      );
      const fraction = Math.max(0, 1 - (shoulder / b.radius) ** 2);
      if (b.edge < 0)
        left = Math.max(left, half + (b.width ?? 1.54) * fraction);
      else right = Math.max(right, half + 1.54 * fraction);
    }
    return {
      ...q,
      left: move(q, q.side, -left),
      right: move(q, q.side, right),
    };
  });
}

/** Resolve one real native wood stock; reserve several existing shaded side
 * clearings without relocating a single tree. The test for every offered
 * shoulder is the same survey as the main route; per-seat tents/fillets
 * do not stack, conceal roads or leave dead paving. */
async function largerGrove(
  input: PageInput,
  key: string,
  raw: readonly Course[],
  earth: number,
  townShade: Instance,
  trees: readonly Instance[],
  admitted: (rows: readonly Course[]) => boolean,
) {
  const d = measures(raw),
    tip = raw.at(-2)!,
    prior = raw.at(-5)!;
  let terminal = groveBay(raw, compact);
  if (
    distance(tip, townShade.at) >
      Number(townShade.params?.radius ?? 0) * 0.97 ||
    !admitted(terminal)
  )
    return;
  const focus = input.contextAt(tip);
  const stock = await input.resolve({
    id: key,
    classId: "bench",
    seed: input.map.seed,
    lod: input.lod,
    context: focus,
    streetside: "square",
    params: { places: 3, shell: "wood", width: 0.54, gap: 0, armEnds: false },
    maxWidth: 2.5,
    maxDepth: 0.9,
    ...(input.signal && { signal: input.signal }),
  });
  if (stock.issue) return;
  const asset = stock.asset;
  if (asset.classId !== "bench" || asset.meshes.every((m) => !m.indices.length))
    return;
  const geometry = (pos: XZ, yaw: number) => {
    const fitted = placement(asset, pos, earth + 0.07, yaw);
    const feet = [asset.min.x, asset.max.x].flatMap((x) =>
      [asset.min.z, asset.max.z].map((z) => offset(fitted.at, yaw, x, z)),
    );
    return { fitted, feet };
  };
  const shape = (rows: readonly Course[]) => [
    ...rows.map((r) => r.left),
    ...rows.map((r) => r.right).reverse(),
  ];
  const backed = (feet: readonly XZ[], rows: readonly Course[]) => {
    const outline = shape(rows);
    return feet.every(
      (p) => pointInPolygon(p, outline) && inspect(input.contextAt(p)),
    );
  };

  type FinalRest = { point: XZ; angle: number; crown: Instance };

  let endSeats: FinalRest[] = [
    { point: tip, angle: heading(tip, prior), crown: townShade },
  ];
  const atTip = geometry(tip, heading(tip, prior));
  if (!backed(atTip.feet, terminal)) return;
  const crowns = trees.filter(
    (t) =>
      Number(t.params?.height ?? 0) >= 8 &&
      Number(t.params?.radius ?? 0) >= 3.2,
  );
  const shaded = (p: XZ) =>
    crowns.find(
      (t) => distance(p, t.at) < Number(t.params?.radius ?? 0) * 0.98,
    );
  /** Project each actual seating foot to the nearest swept centreline station,
   * not a guessed square footprint. This bounds the needed rest-bay paving. */
  const projected = (p: XZ) => {
    let chosen = { station: 0, lat: 0, dist: Infinity };
    for (let i = 1; i < raw.length; i++) {
      const a = raw[i - 1]!,
        b = raw[i]!,
        dx = b.x - a.x,
        dz = b.z - a.z,
        span = d[i]! - d[i - 1]!;
      if (span < 0.01) continue;
      const t = Math.max(
        0,
        Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (span * span)),
      );
      const probe = interpolate(a, b, t),
        dist = distance(probe, p);
      if (dist >= chosen.dist) continue;
      chosen = {
        station: d[i - 1]! + span * t,
        lat: ((p.x - probe.x) * dz - (p.z - probe.z) * dx) / span,
        dist,
      };
    }
    return chosen;
  };
  function compactCourt(sets: readonly (readonly XZ[])[]) {
    const fits = sets.map((s) => {
      const projections = s.map(projected);
      return {
        lo: Math.min(...projections.map((q) => q.station)) - 0.27,
        hi: Math.max(...projections.map((q) => q.station)) + 0.27,
        width: Math.max(...projections.map((q) => Math.abs(q.lat))) + 0.13,
        hand: Math.sign(projections[0]!.lat),
      };
    });
    const concreteEnd = Math.max(...fits.map((q) => q.hi)) + 0.81;
    const rows = raw.map((v, i) => {
      let left = half,
        right = half;
      const land = d[i]!;
      for (const f of fits) {
        const slack = Math.max(0, f.lo - land, land - f.hi);
        const w =
          half + (f.width - half) * Math.max(0, 1 - (slack / 1.25) ** 2);
        if (f.hand < 0) left = Math.max(left, w);
        else right = Math.max(right, w);
      }
      return {
        ...v,
        left: move(v, v.side, -left),
        right: move(v, v.side, right),
      };
    });
    const end = rows.findIndex((_v, i) => d[i]! > concreteEnd);
    return end < 0 ? rows : rows.slice(0, Math.max(end + 1, 10));
  }
  // At the far end look for an inward-facing pair. Seats occupy only the
  // prevailing crown-sheltered width they themselves need; the rest of
  // the existing forest edge remains where the native vegetation puts it.
  for (const j of [4, 5, 6, 7, 8, 9, 10, 11]) {
    const r = raw.at(-j)!;
    const floorYaw = Math.atan2(-r.side.z, r.side.x),
      forward = { x: -r.side.z, z: r.side.x };
    for (const gap of [1.37, 1.47, 1.56])
      for (const skew of [0.26, 0, -0.26]) {
        const x = move(move(r, r.side, -gap), forward, -skew),
          z = move(move(r, r.side, gap), forward, skew);
        const treesX = shaded(x),
          treesZ = shaded(z);
        if (!treesX || !treesZ) continue;
        const faces = [
          { point: x, angle: heading(x, z) + 0.1, crown: treesX },
          { point: z, angle: heading(z, x) - 0.14, crown: treesZ },
        ];
        const feet = faces.map((f) => geometry(f.point, f.angle).feet);
        if (
          feet[0]!.some((p) => relative(r, floorYaw, p).x > -0.94) ||
          feet[1]!.some((p) => relative(r, floorYaw, p).x < 0.94)
        )
          continue;
        const roundRoom = compactCourt(feet);
        if (!feet.every((f) => backed(f, roundRoom))) continue;
        const turning = Array.from({ length: 8 }, (_, i) =>
          offset(r, i * Math.PI * 0.25, 0, 0.84),
        );
        if (!backed(turning, roundRoom) || !admitted(roundRoom)) continue;
        endSeats = faces;
        terminal = roundRoom;
        break;
      }
    if (endSeats.length === 2) break;
  }
  const place = (id: string, c: XZ, yaw: number): Instance => ({
    id,
    classId: asset.classId,
    providerId: asset.providerId,
    at: geometry(c, yaw).fitted.at,
    yaw,
    meshes: asset.meshes,
    params: asset.params,
    context: input.contextAt(c),
  });
  const choices: ParkBay[] = [];
  const leaf = trees.filter(
    (t) =>
      Number(t.params?.radius ?? 0) >= 3.2 &&
      Number(t.params?.height ?? 0) >= 8,
  );
  for (const [i, r] of raw.entries()) {
    const land = d[i]!;
    if (land < 10 || land > d[terminal.length - 1]! - 4.3) continue;
    for (const edge of [-1, 1] as const)
      for (const offsetAmt of [1.45, 1.61, 1.8]) {
        const point = move(r, r.side, edge * offsetAmt);
        if (endSeats.some((x) => distance(x.point, point) < 2.83)) continue;
        const shade = leaf.find(
          (t) => distance(point, t.at) < Number(t.params?.radius) * 0.98,
        );
        if (!shade) continue;
        const interior = Math.atan2(-r.side.x * edge, -r.side.z * edge);
        const forward = Math.atan2(-r.side.z, r.side.x);
        const sideTilt =
          dice(
            input.map.seed,
            key + ":" + shade.id + ":facing:" + Math.floor(land / 2),
          ) > 0.5
            ? 1
            : -1;
        for (const flare of [0.35 * sideTilt, -0.32 * sideTilt, 0.1]) {
          const facing = interior + flare;
          const { feet } = geometry(point, facing);
          if (feet.some((p) => relative(r, forward, p).x * edge < half + 0.09))
            continue;
          choices.push({
            index: i,
            edge,
            land,
            point,
            shade,
            facing,
            radius: 2.0,
          });
        }
      }
  }

  const distinct = choices.filter(
    (c, i, a) =>
      i === a.findIndex((p) => p.index === c.index && p.edge === c.edge),
  );
  type Court = {
    members: readonly [ParkBay, ParkBay];
    centre: XZ;
    metre: number;
    rank: number;
  };
  const groups: Court[] = [];
  const forwardAt = (r: Course) => Math.atan2(-r.side.z, r.side.x);
  const canopy = (p: XZ) =>
    leaf.find((t) => distance(p, t.at) <= Number(t.params?.radius ?? 0) * 0.98);
  // A social shoulder opens a turning space more than one seat depth
  // wide. The two real benches are stationed along the local tangent but
  // face back into each other. The clear trail continues beside them.
  for (const [index, r] of raw.entries()) {
    const land = d[index]!;
    if (land < 12 || land > d[terminal.length - 1]! - 6.75) continue;
    const direction = { x: -r.side.z, z: r.side.x };
    const forward = forwardAt(r);
    for (const edge of [-1, 1] as const)
      for (const lateral of [1.96, 2.16, 2.36]) {
        const mid = move(r, r.side, edge * lateral);
        const points = [
          move(mid, direction, -1.44),
          move(move(mid, direction, 1.44), r.side, edge * 0.18),
        ] as const;
        const a = canopy(points[0]),
          b = canopy(points[1]);
        if (
          !a ||
          !b ||
          points.some((p) => endSeats.some((x) => distance(x.point, p) < 2.83))
        )
          continue;
        const symmetry =
          0.33 - 0.21 * dice(input.map.seed, key + ":turn:" + Math.round(land));
        const members = [
          {
            index,
            edge,
            room: land,
            land: land - 1.44,
            point: points[0],
            facing: heading(points[0], points[1]) + symmetry * edge,
            shade: a,
            radius: 1.82,
            plateau: 1.55,
            width: lateral + 0.93 - half,
          },
          {
            index,
            edge,
            room: land,
            land: land + 1.44,
            point: points[1],
            facing: heading(points[1], points[0]) - symmetry * edge * 0.62,
            shade: b,
            radius: 1.82,
            plateau: 1.55,
            width: lateral + 0.93 - half,
          },
        ] as const;
        const feet = members.map((m) => geometry(m.point, m.facing).feet);
        if (
          feet.some((c) =>
            c.some((p) => relative(r, forward, p).x * edge < half + 0.09),
          )
        )
          continue;
        const proposed = joinBays(terminal, d, members);
        if (!feet.every((c) => backed(c, proposed)) || !admitted(proposed))
          continue;
        const turn = Array.from({ length: 8 }, (_, i) =>
          offset(mid, i * Math.PI * 0.25, 0, 0.81),
        );
        if (!backed(turn, proposed)) continue;
        groups.push({
          members,
          centre: mid,
          metre: land,
          rank:
            Number(a.params?.radius) +
            Number(b.params?.radius) -
            distance(a.at, points[0]) -
            distance(b.at, points[1]) +
            dice(input.map.seed, key + ":room:" + Math.round(land)),
        });
        break;
      }
  }
  const quality = (b: ParkBay) =>
    Number(b.shade.params?.radius) -
    distance(b.shade.at, b.point) +
    dice(input.map.seed, key + ":" + b.edge + ":" + Math.round(b.land)) * 1.6;
  const alternatives = [...groups].sort((a, b) => b.rank - a.rank);
  const groupsFirst: (Court | undefined)[] = alternatives.slice(0, 4);
  groupsFirst.push(undefined);
  let best: ParkBay[] = [];
  let groupCount = 0;
  for (const firstGroup of groupsFirst) {
    const found = firstGroup ? [...firstGroup.members] : [];
    let gathering = firstGroup ? 1 : 0;
    if (firstGroup)
      for (const further of alternatives) {
        if (
          further === firstGroup ||
          Math.abs(further.metre - firstGroup.metre) < 7.6 ||
          further.members.some((b) =>
            found.some((prev) => distance(prev.point, b.point) < 2.82),
          )
        )
          continue;
        if (!admitted(joinBays(terminal, d, [...found, ...further.members])))
          continue;
        found.push(...further.members);
        ++gathering;
        break;
      }
    const ordered = [...distinct].sort((a, b) => quality(b) - quality(a));
    for (const b of ordered) {
      if (
        found.some(
          (prev) =>
            distance(prev.point, b.point) < 2.85 ||
            (prev.edge === b.edge && Math.abs(prev.land - b.land) < 3.05),
        )
      )
        continue;
      const proposed = joinBays(terminal, d, [...found, b]);
      if (
        !backed(geometry(b.point, b.facing).feet, proposed) ||
        !admitted(proposed)
      )
        continue;
      found.push(b);
      if (found.length >= 6 - endSeats.length) break;
    }
    if (found.length + endSeats.length < 5) continue;
    if (
      gathering > groupCount ||
      (gathering === groupCount && found.length > best.length)
    ) {
      best = found;
      groupCount = gathering;
    }
    if (
      best.length + endSeats.length >= 6 &&
      groupCount + endSeats.length - 1 >= 2
    )
      break;
  }
  if (best.length + endSeats.length < 5) return;
  // Where two neighbouring shadows can host a small conversation room,
  // deliberately face a pair across it. Radial park seating is optional:
  // decline rather than turn a bench across the clear path or into a trunk.
  let social = groupCount > 0 || endSeats.length === 2;
  for (let i = 0; i < best.length && !social; i++)
    for (let j = i + 1; j < best.length && !social; j++) {
      const first = best[i]!,
        second = best[j]!;
      const together = distance(first.point, second.point);
      if (first.edge !== second.edge || together > 4.95 || together < 2.85)
        continue;
      for (const outward of [0, 0.16, 0.29]) {
        const q = move(
            first.point,
            raw[first.index]!.side,
            first.edge * outward,
          ),
          p = move(
            second.point,
            raw[second.index]!.side,
            second.edge * outward,
          );
        const proposal = [
          {
            ...first,
            point: q,
            facing: heading(q, p) - first.edge * 0.23,
            width: 1.73 + outward,
            radius: 2.2,
          },
          {
            ...second,
            point: p,
            facing: heading(p, q) + second.edge * 0.23,
            width: 1.73 + outward,
            radius: 2.2,
          },
        ] as const;
        const offered = best.map((bay, k) =>
          k === i ? proposal[0] : k === j ? proposal[1] : bay,
        );
        const paved = joinBays(terminal, d, offered);
        const fits = proposal.every((b) => {
          const row = raw[b.index]!,
            m = geometry(b.point, b.facing),
            forward = Math.atan2(-row.side.z, row.side.x);
          return (
            distance(b.point, b.shade.at) <
              Number(b.shade.params?.radius) * 0.99 &&
            m.feet.every(
              (v) => relative(row, forward, v).x * b.edge >= half + 0.09,
            ) &&
            backed(m.feet, paved) &&
            distance(b.point, tip) > 3.05 &&
            offered.every(
              (other) => other === b || distance(b.point, other.point) > 2.82,
            )
          );
        });
        if (!fits || !admitted(paved)) continue;
        best = offered;
        social = true;
        break;
      }
    }
  const fittedRows = joinBays(terminal, d, best);
  const focal = endSeats.map((t, i) =>
    place(key + (i === 0 ? ":rest" : ":rest:companion"), t.point, t.angle),
  );
  const seats = [
    ...focal,
    ...best
      .sort((a, b) => a.land - b.land)
      .map((b, i) => place(key + ":shade:" + i, b.point, b.facing)),
  ];
  const pockets = fittedRows.slice(1).reduce((n, q, i) => {
    const width = distance(q.left, q.right),
      prev = fittedRows[i]!;
    return n + Number(width > 2.25 && distance(prev.left, prev.right) <= 2.25);
  }, 0);
  return pockets >= 2
    ? {
        rows: fittedRows,
        seats,
        pockets,
        social,
        gatherings: groupCount + endSeats.length - 1,
        length: measures(fittedRows).at(-1)!,
        shade: endSeats[0]!.crown.id,
      }
    : undefined;
}

/**
 * @returns A through route between independent real walking banks, or a
 * shorter path to an installed seat at a naturally shaded clearing. With
 * no proven destination no optional walk is offered. The rejected U is
 * not a fallback. Everything is contained in one independently drawn owner.
 */
export async function streetGroveDestination(
  input: PageInput,
  ground: Surface,
  urban: Parts,
  terrain: Parts,
  required: Parts,
) {
  if (
    input.signal?.aborted ||
    !ground.bearing ||
    input.crop ||
    (input.map.context?.region !== "russia" &&
      !input.map.features.some((f) => f.context?.region === "russia"))
  )
    return;
  const roads = urban.instances.filter((i) => i.classId === "road");
  const allTrees = terrain.instances.filter(
    (i) => i.classId === "tree" && i.id.startsWith('["plant",5,'),
  );
  if (allTrees.length < 2) return;
  const roots = woody(terrain);
  const blockers = [
    ...input.reservations,
    ...urban.reservations,
    ...terrain.reservations,
    ...required.reservations,
  ];
  for (const site of islands(input)) {
    const trees = allTrees.filter((i) => pointInPolygon(i.at, site.poly));
    if (trees.length < 2 || input.signal?.aborted) continue;
    const quiet = roads.filter((r) => r.source === site.loop.id);
    if (
      !site.poly
        .slice(1)
        .every((p, i) =>
          quiet.some(
            (r) =>
              surfaceContact(r, interpolate(p, site.poly[i]!, 0.5), false) !==
              undefined,
          ),
        )
    )
      continue;
    const witness = site.poly[Math.floor(site.poly.length / 2)]!;
    const primary = bank(site.a, site.b, site.bank, witness);

    const admit = async (
      a: Gate,
      goal: Destination,
      curve: AccessCurve,
      shape = compact,
    ) => {
      const cuts = shape.rich ? 56 : sections;
      const raw = accessCourses(curve, {
        stations: cuts,
        half,
        minimum: 11,
        maximum: shape.rich ? 60 : 44,
      });
      const first = raw[0],
        last = raw.at(-1),
        mid = raw[cuts / 2];
      const metres = raw
        .slice(1)
        .reduce((n, x, i) => n + distance(raw[i]!, x), 0);
      if (goal.kind === "through" && goal.detour <= metres * 1.35 + 6) return;
      if (!first || !last || !mid) return;
      if (goal.kind === "seat" && shape.separate) {
        const hand = shape.left > 0 ? -1 : 1;
        // A cheap true-canopy witness before surveying all 32 ground strips.
        // Physically separated pockets need another shade tree plus a usable
        // bay 7–10 m behind the end, leaving an ordinary-width middle leg.
        const reachable = raw.some((r) => {
          const span = distance(r, last);
          if (span < 6.8 || span > 10.8) return false;
          const pos = move(r, r.side, 1.7 * hand);
          return trees.some(
            (t) =>
              t.id !== goal.shade.id &&
              Number(t.params?.height ?? 0) >= 8 &&
              Number(t.params?.radius ?? 0) >= 3.2 &&
              distance(t.at, pos) < Number(t.params?.radius ?? 0) + 0.2,
          );
        });
        if (!reachable) return;
      }
      const start = receiving(a, first, roads);
      if (!start) return;
      const destination =
        goal.kind === "through" ? receiving(goal.gate, last, quiet) : undefined;
      if (goal.kind === "through" && !destination) return;
      if (destination?.road.id === start.road.id) return;
      const earth = ground.groundAt(mid);
      if (
        start.y - earth < 0.055 ||
        start.y - earth > 0.27 ||
        (destination && Math.abs(start.y - destination.y) > 0.009)
      )
        return;
      const context = input.contextAt(mid);
      const town = input.map.features.find(
        (f) =>
          f.kind === "area" &&
          (f.role === "city" || f.role === "settlement") &&
          pointInPolygon(mid, f.points),
      );
      if (!inspect(context) || town?.kind !== "area") return;
      const townBoundary = town.points,
        receivingRoad = start.road.id;
      let rows = shape.rich
        ? roomGrade(raw, start.y + 0.0006, earth)
        : profile(
            raw,
            [start.y + 0.0006, (destination?.y ?? earth + 0.07) + 0.0006],
            earth,
          );
      function possible(rows: readonly Course[]) {
        const quads = sectionRows(rows),
          bounds = boundsOf(quads.flat());
        // This patch owns one whole local site. A six-metre boundary inset
        // leaves unrelated apron and neighbouring-owner allocation untouched.
        const owned = expand(bounds, 6);
        if (
          !inBounds(input.bounds, owned.min) ||
          !inBounds(input.bounds, owned.max) ||
          roots.some(
            (i) =>
              touches(expand({ min: i.at, max: i.at }, 1.7), bounds) &&
              quads.some((q) => clipsRoots(i, q)),
          )
        )
          return false;
        if (
          quads.some((q, i) => {
            const s = rows[i]!,
              t = rows[i + 1]!,
              bearing = ground.bearing?.(q);
            // Widening must not fold one edge backward at tight curvature.
            if (
              ([s.left, s.right] as const).some((p, k) => {
                const tip = k === 0 ? t.left : t.right;
                return (
                  (tip.x - p.x) * (t.x - s.x) + (tip.z - p.z) * (t.z - s.z) <= 0
                );
              })
            )
              return true;
            if (
              !bearing ||
              Math.max(
                Math.abs(bearing.min - earth),
                Math.abs(bearing.max - earth),
              ) > 0.009 ||
              Math.abs(s.y - t.y) >
                0.05 *
                  Math.min(distance(s.left, t.left), distance(s.right, t.right))
            )
              return true;
            if (
              q.some(
                (p) =>
                  !pointInPolygon(p, site.poly) ||
                  !pointInPolygon(p, townBoundary) ||
                  !inspect(input.contextAt(p)) ||
                  ground.waterAt(p) !== undefined ||
                  ground.wetDistance(p) <= 0.7 ||
                  signedLip(p, a) < -0.025 ||
                  (goal.kind === "through" && signedLip(p, goal.gate) < -0.025),
              )
            )
              return true;
            const box = boundsOf(q);
            return (
              input.protectedLand?.(q) ||
              input.landUseOverlap?.(q, [
                "industrial",
                "service",
                "residential",
              ]) ||
              coversVeto(input, q) ||
              blockers.some(
                (r) =>
                  r.id !== receivingRoad &&
                  r.id !== destination?.road.id &&
                  touches(r.bounds, box),
              )
            );
          })
        )
          return false;
        return true;
      }
      const key = site.key + ":" + goal.kind;
      if (shape.rich && goal.kind === "seat") {
        const places = await largerGrove(
          input,
          key,
          rows,
          earth,
          goal.shade,
          trees,
          possible,
        );
        if (!places) return;
        const farEnd = places.rows.at(-1)!;
        const crossSections = sectionRows(places.rows);
        const route = gravel(
          key,
          start.road.id,
          site.loop.id,
          places.rows,
          earth,
          context,
          half * 2,
          distance(first, farEnd),
        );
        return {
          walk: {
            ...route,
            params: {
              ...route.params,
              layout: groveDestinationLayout,
              purpose: "seat",
              restShape: "woodland-rooms",
              destination: places.seats[0]!.id,
              shade: places.shade,
              seats: places.seats.length,
              pockets: places.pockets,
              social: places.social,
              gatherings: places.gatherings,
              metres: places.length,
            },
          },
          seats: places.seats,
          tufts: clipsHerbs(
            terrain,
            crossSections,
            boundsOf(crossSections.flat()),
            places.seats,
          ),
        };
      }
      if (goal.kind === "seat") rows = groveBay(rows, shape);
      if (!possible(rows)) return;
      const quads = sectionRows(rows),
        bounds = boundsOf(quads.flat());
      const rests =
        goal.kind === "seat"
          ? await restStock(input, key, rows, earth, goal.shade, trees, shape)
          : undefined;
      // A wider lobe without an installed purpose is rejected, not kept
      // as surplus paving. The opposite one-sided offer gets its own survey.
      const offered =
        1 +
        Number(shape.left > 0) +
        Number(shape.right > 0) +
        Number(!!shape.long);
      if (
        input.signal?.aborted ||
        (goal.kind === "seat" && rests?.length !== offered)
      )
        return;
      const target = rests?.[0]?.item.id ?? destination?.road.id;
      if (!target) return;
      const path = gravel(
        key,
        start.road.id,
        site.loop.id,
        rows,
        earth,
        context,
        half * 2,
        distance(first, last),
      );
      const walk = {
        ...path,
        params: {
          ...path.params,
          layout: groveDestinationLayout,
          purpose: goal.kind,
          destination: target,
          ...(goal.kind === "seat" && {
            shade: goal.shade.id,
            seats: rests?.length ?? 0,
            restShape: shape.separate
              ? "sibling-pockets"
              : shape.long
                ? "glade"
                : shape.left && shape.right
                  ? "clearing"
                  : shape.left || shape.right
                    ? "shoulder"
                    : "compact",
          }),
          metres,
        },
      };
      return {
        walk,
        seats: rests?.map((r) => r.item) ?? [],
        tufts: clipsHerbs(terrain, quads, bounds, rests?.map(r => r.item) ?? []),
      };
    };

    // Only a demonstrably useful two-street shortcut can outrank a quiet
    // seating stop. There is no same-side U even when both choices fail.
    if (routeWidth(site.loop) >= 9.8)
      for (const path of shortcuts(site, primary, witness)) {
        const b = path.goal.gate,
          gap = distance(path.a.at, b.at);
        const curve = [
          path.a.at,
          move(path.a.at, path.a.inward, gap * 0.3),
          move(b.at, b.inward, gap * 0.31),
          b.at,
        ] as const;
        const result = await admit(path.a, path.goal, curve);
        if (result) return result;
      }

    const openings = shadeClearings(site, primary, trees, input.map.seed);
    // Large retained groups can carry a richer walking plan; towns with
    // sparse trees and constrained ground keep the compact programme.
    if (trees.filter((t) => Number(t.params?.radius ?? 0) >= 3.2).length >= 6) {
      const longEnds = openings
        .filter((h) => h.depth >= 28)
        .sort((a, b) => b.score + 0.32 * b.depth - (a.score + 0.32 * a.depth))
        .slice(0, 24);
      let informal: Awaited<ReturnType<typeof admit>>;
      for (const tip of longEnds) {
        const from = relative(primary.a, primary.yaw, tip.at).z,
          length = distance(primary.a, primary.b);
        for (const shift of [0, 5, -5, 11, -11, 17, -17]) {
          if (from + shift < 13 || from + shift > length - 13) continue;
          const a = gate(primary, from + shift),
            goal = { kind: "seat", shade: tip.shade } as const;
          for (const bend of [0, 0.35, -0.35, 0.62, -0.62]) {
            const result = await admit(a, goal, benchMouth(a, tip.at, bend), {
              ...compact,
              rich: true,
            });
            const meta = result?.walk.params;
            if (meta && "gatherings" in meta && Number(meta.gatherings) > 0)
              return result;
            informal ??= result;
          }
        }
      }
      if (informal) return informal;
    }
    const rated = openings.sort((a, b) => b.score - a.score);
    const room = rated
      .filter((h) => h.depth > 19 && h.depth <= 37)
      .sort((a, b) => b.score + 0.21 * b.depth - (a.score + 0.21 * a.depth))
      .slice(0, 18);
    for (const hint of room) {
      const from = relative(primary.a, primary.yaw, hint.at).z,
        length = distance(primary.a, primary.b);
      const hands =
        dice(input.map.seed, site.key + ":separate") > 0.5 ? [-1, 1] : [1, -1];
      for (const shift of [0, 5, -5, 10, -10]) {
        if (from + shift < 13 || from + shift > length - 13) continue;
        const a = gate(primary, from + shift),
          goal = { kind: "seat", shade: hint.shade } as const;
        for (const lean of [0, 0.3, -0.3])
          for (const hand of hands) {
            const shape = {
              left: hand < 0 ? 1.72 : 0,
              right: hand > 0 ? 1.72 : 0,
              shift: 0,
              separate: true,
            } as const;
            const choice = await admit(
              a,
              goal,
              benchMouth(a, hint.at, lean),
              shape,
            );
            if (choice) return choice;
          }
      }
    }
    let compactFit: Awaited<ReturnType<typeof admit>>;

    let doubleFit: Awaited<ReturnType<typeof admit>>;
    const restShapes = offeredRestShapes(input.map.seed, site.key);
    for (const [i, hint] of rated
      .filter((h) => h.depth <= 32)
      .slice(0, 20)
      .entries()) {
      const from = relative(primary.a, primary.yaw, hint.at).z,
        length = distance(primary.a, primary.b);
      for (const shift of [0, 4, -4, 8, -8, 13, -13]) {
        if (from + shift < 13 || from + shift > length - 13) continue;
        const a = gate(primary, from + shift),
          goal = { kind: "seat", shade: hint.shade } as const;
        for (const lean of [0, 0.3, -0.3]) {
          const curve = benchMouth(a, hint.at, lean);
          if (i < 10 && (!doubleFit || i < 4))
            for (const shape of restShapes) {
              if (doubleFit && !shape.long && (!shape.left || !shape.right))
                continue;
              const expanded = await admit(a, goal, curve, shape);
              if (expanded?.seats.length === 3) return expanded;
              if (expanded && !doubleFit) doubleFit = expanded;
            }
          if (doubleFit && i >= 4) return doubleFit;
          if (!compactFit) compactFit = await admit(a, goal, curve);
          if (compactFit && i >= 9) return compactFit;
        }
      }
    }
    if (doubleFit || compactFit) return doubleFit ?? compactFit;
  }
  return undefined;
}
