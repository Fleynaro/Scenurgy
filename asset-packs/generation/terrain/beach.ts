import type {
  Area,
  Bounds,
  Context,
  Instance,
  Issue,
  Page,
  PageInput,
  Values,
  XZ,
} from "../contracts";
import { dice, inBounds, owner } from "../core/index";
import { expand, pointBounds, spatialIndex, touches } from "../core/spatial";
import { developed, promenade } from "./promenade";
import { noise, outside, type LandSurface } from "./fields";
import { placement, reaches } from "./vegetation";

/** Front always points seaward. A site can own a small group of paired
 * recliners or a survey mast but never a row wrapping round a promontory. */
interface Site {
  readonly id: string;
  readonly p: XZ;
  readonly yaw: number;
  readonly radius: number;
  readonly rank: number;
  readonly context: Context;
  readonly seed: number;
  readonly classId: "tree" | "beach";
  readonly params: Values;
}

/** @param h - Small integer variation cohort.
 * @returns A windswept, high-crowned fan nursery, grown by the shared tree
 * provider. Explicit pins keep needle sprays out of a feather crown. */
function palm(h: number): Values {
  return {
    height: 8.1 + h * 0.8,
    radius: 2.8 + h * 0.1,
    crownBase: 0.87,
    peak: 0.27,
    upper: 0.8,
    lower: 0.1,
    leader: 0.94,
    trunkRadius: 0.21,
    taper: 0.2,
    lean: 0.07,
    bend: 0.26,
    fluting: 0.1,
    barkBands: 0.89,
    barkGrain: 0.25,
    tiers: 6,
    whorl: 3,
    branchDensity: 0.94,
    turn: 137,
    limbRadius: 0.21,
    crooked: 0.05,
    arch: 0.82,
    lift: 0.81,
    droop: 0.8,
    forks: 0,
    twigs: 0,
    leafDensity: 1,
    cluster: 0.67,
    pinnate: 1,
    leafPoint: 1,
    leafWidth: 0.15,
    lobes: 0,
    needle: 0,
    pendant: 0,
    rootCount: 4,
    rootExposure: 0.16,
    rootReach: 1.9,
    foliage: 0x24663b,
    flush: 0x8ab044,
    depth: 0.93,
    windsweep: 0.05,
  };
}

const fabrics = [0xde4434, 0x218fb0, 0xf89728, 0x32a696, 0x4374b9, 0xdc5a83];

/** @param input - Local survey. @param field - Signed coast, not river banks.
 * @param towns - Urban rings. @param i - Global east cell. @param j - North.
 * @returns A warm-climate shade candidate. Two belts grow at different
 * frequencies. A broad windbreak leaves the frontage of some bays open. */
function grove(
  input: PageInput,
  field: LandSurface,
  towns: readonly Area[],
  i: number,
  j: number,
): Site | undefined {
  const id = JSON.stringify(["shore", "grove", i, j]),
    roll = (suffix: string) => dice(input.map.seed, id + suffix);
  const p = {
    x: 7 * (i + 0.15 + 0.7 * roll(":x")),
    z: 7 * (j + 0.15 + 0.7 * roll(":z")),
  };
  const d = field.seaDistance(p);
  if (d < 25.8 || d > 39) return;
  const climate = input.contextAt(p);
  if ((climate.warmth ?? 0.5) < 0.65 || !developed(p, climate, towns)) return;
  const jetty = noise(input.map.seed ^ 672, p.x, p.z, 27);
  const belt = d < 32 ? 0.76 + 0.35 * jetty : 0.36 - 0.39 * jetty;
  const density = climate.density ?? 0.63,
    detail = climate.urbanDetail ?? 1;
  if (
    roll(":offer") >=
    detail *
      Math.max(0, 1 - 2 * (climate.snow ?? 0)) *
      belt *
      (0.66 + 0.67 * density)
  )
    return;
  const mask = field.landscape.survey(p);
  if (mask.forest <= 0 || mask.fresh < d + 12 || mask.road < 8) return;
  const dx =
    field.seaDistance({ ...p, x: p.x + 1 }) -
    field.seaDistance({ ...p, x: p.x - 1 });
  const dz =
    field.seaDistance({ ...p, z: p.z + 1 }) -
    field.seaDistance({ ...p, z: p.z - 1 });
  if (Math.hypot(dx, dz) < 1.8) return;
  const h = Math.floor(roll(":form") * 5);
  return {
    id,
    p,
    context: climate,
    seed: 1 + Math.floor(dice(input.map.seed, "grove:" + String(h)) * 999999),
    rank: roll(":rank"),
    radius: 3.12,
    yaw: Math.atan2(-dx, -dz) + 1.25 * (roll(":lean") - 0.5),
    classId: "tree",
    params: palm(h),
  };
}

type Activity = "sun" | "pair" | "watch" | "hire" | "boards" | "play";
type Position = readonly [Activity, number, number, number];
/** Functional, mirrorable *courts* on the strand. Local coordinates are
 * [stock, alongshore metres, metres uphill, bearing relative to water].
 * The opposite ends need not line up. Preserve a clear sight corridor in
 * front of the raised post, a landing at each hire counter, and an empty
 * playing rectangle on both sides of a net. One in five bays is quiet. */
const plans: readonly (readonly Position[])[] = [
  // Arc of family seats around a direct route from the lookout.
  [
    ["watch", 0, 10.85, 0],
    ["sun", -5.75, 9.85, 0.36],
    ["pair", -9, 15, 0.14],
    ["sun", -13.3, 10.8, -0.26],
    ["sun", -17.4, 13.2, -0.54],
    ["sun", 5.15, 14.6, -0.09],
    ["pair", 10, 9.8, -0.18],
    ["sun", 12.7, 14.8, 0.56],
    ["sun", 16.9, 12.7, -0.14],
  ],
  // Two short hire rows only here. Beach gear sits up by the walk.
  [
    ["hire", -4.25, 15.85, 0.04],
    ["boards", 0.85, 16.15, 0.17],
    ["boards", -9.35, 15.35, -0.41],
    ["pair", -15.35, 13.25, -0.4],
    ["sun", -9.85, 9.6, -0.3],
    ["sun", 0.25, 10.4, 0.18],
    ["pair", 6, 15, 0.05],
    ["pair", 13.9, 15, 0.05],
    ["pair", 9.6, 9.4, 0.06],
    ["sun", 16.5, 9.65, -0.32],
  ],
  // Regulation orientation: cross-shore net, room to play alongshore.
  [
    ["play", 0, 12.7, Math.PI * 0.5],
    ["sun", -11, 15, 0.59],
    ["sun", -10.5, 10.35, 1.05],
    ["pair", -16.55, 12.65, 0.19],
    ["sun", 10.8, 9.5, -0.93],
    ["sun", 11.8, 14.5, -0.85],
    ["boards", 16.75, 15.95, -0.5],
    ["sun", 16, 9.2, 0.38],
  ],
  // Two islands, not one rental strip, with a clear middle crossing.
  [
    ["sun", -16.7, 11.5, 0.45],
    ["pair", -11, 14.35, 0.29],
    ["sun", -9.7, 9.15, 0.38],
    ["sun", -5.8, 12.15, -0.72],
    ["sun", 3.45, 15.4, 0.77],
    ["pair", 7.65, 10.5, -0.27],
    ["sun", 10, 15.7, 0.48],
    ["pair", 15.55, 13, -0.49],
  ],
  [
    ["sun", -7.5, 11.6, 0.46],
    ["sun", -3, 14.2, -0.35],
    ["sun", 13, 10.3, -0.1],
  ],
];
const reserve: Record<Activity, number> = {
  sun: 1.91,
  pair: 3.52,
  watch: 3.26,
  boards: 2.02,
  hire: 2.54,
  play: 7.9,
};

/** @param input - World seed, area overrides and required claims.
 * @param field - True signed distance after reclamation, even on a bend.
 * @param towns - Literal urban/settlement rings. @param into - Bounded candidates.
 * Schedule by polygon arclength, not chunk or cardinal direction. Skip whole
 * remote reaches in O(1), then reject segments buried by an overlapping city,
 * freshwater, or explicit reservation. Only real wet/dry edges qualify. */
function strand(
  input: PageInput,
  field: LandSurface,
  towns: readonly Area[],
  into: Site[],
) {
  const { bounds, map } = input,
    c = {
      x: (bounds.min.x + bounds.max.x) / 2,
      z: (bounds.min.z + bounds.max.z) / 2,
    };
  const reach = Math.hypot(bounds.max.x - c.x, bounds.max.z - c.z) + 82;
  for (const source of map.features) {
    if (
      source.kind !== "area" ||
      (source.role !== "sea" && !towns.includes(source))
    )
      continue;
    let station = 0;
    const offset = Math.floor(
      dice(map.seed, source.id + ":beach") * plans.length,
    );
    for (const [index, a] of source.points.entries()) {
      const b = source.points[(index + 1) % source.points.length];
      if (!b) continue;
      const dx = b.x - a.x,
        dz = b.z - a.z,
        length = Math.hypot(dx, dz);
      if (length < 28) continue;
      const count = Math.max(1, Math.round(length / 47)),
        pitch = length / count;
      const u = dx / length,
        v = dz / length;
      const nearU = (c.x - a.x) * u + (c.z - a.z) * v;
      const first = Math.max(0, Math.floor((nearU - reach) / pitch)),
        last = Math.min(count, Math.ceil((nearU + reach) / pitch));
      station += count;
      if (Math.abs((c.x - a.x) * v - (c.z - a.z) * u) > reach) continue;
      for (let k = first; k < last; k++) {
        input.signal?.throwIfAborted();
        const hub = JSON.stringify(["strand", source.id, index, k]);
        const roll = (s: string) => dice(map.seed, hub + s);
        const t = (k + 0.46 + 0.08 * roll(":along")) * pitch;
        const x = a.x + t * u,
          z = a.z + t * v;
        if (Math.abs(field.seaDistance({ x, z })) > 0.07) continue;
        const factor =
          field.seaDistance({ x: x - v * 3, z: z + u * 3 }) > 0 ? 1 : -1;
        const nx = -v * factor,
          nz = u * factor;
        const plan = (station - count + k + offset) % plans.length;
        const wing = roll(":mirror") < 0.5 ? -1 : 1;
        const breadth = Math.min(1.15, pitch / 43);
        const course = plans[plan] ?? [];
        for (const [number, [activity, s, depth, turn]] of course.entries()) {
          const id = JSON.stringify([
            "shore",
            source.id,
            index,
            k,
            plan,
            number,
          ]);
          const side = wing * s * breadth;
          const d = depth + 0.68 * (roll(":bank" + String(number)) - 0.5);
          const p = { x: x + u * side + nx * d, z: z + v * side + nz * d };
          if (
            outside(p, bounds) > 54 ||
            Math.abs(field.seaDistance(p) - d) > 0.38
          )
            continue;
          const context = input.contextAt(p),
            detail = context.urbanDetail ?? 1,
            density = context.density ?? 0.63;
          const landmark =
            activity === "play" || activity === "hire" || activity === "watch";
          const season = Math.max(
            0,
            1 - (context.snow ?? 0) * (activity === "watch" ? 1 : 2.25),
          );
          if (
            !developed(p, context, towns) ||
            dice(map.seed, id + ":offer") >=
              season * detail * (landmark ? 1 : 0.6 + 0.63 * density)
          )
            continue;
          const mask = field.landscape.survey(p);
          if (mask.road < 8 || mask.fresh < d + 12 || mask.forest <= 0)
            continue;
          const yaw = Math.atan2(-nx, -nz) + turn * wing;
          const court = activity === "play";
          const h = Math.floor(
            (roll(":palette") * 4 + 2 * dice(map.seed, id + ":tint")) % 6,
          );
          const seed =
            1 + Math.floor(dice(map.seed, "beach:" + String(h)) * 999999);
          const pair = activity === "pair",
            sun = pair || activity === "sun";
          const params: Values = {
            watch: activity === "watch",
            net: court,
            hire: activity === "hire",
            boards: activity === "boards" ? 3 + (h % 3) : 0,
            shades: sun ? (pair ? 2 : 1) : 0,
            radius: 1.25 + 0.05 * h,
            clearance: 1.9 + 0.05 * (h % 3),
            pitch: 0.46 + 0.02 * h,
            pairs: 4 + (h % 3),
            striped: h !== 3,
            chairs: h === 4 ? 1 : 2,
            paint: fabrics[h] ?? 0xcc463a,
            span: 7.2,
            deck: 1.68 + h * 0.12,
            gap: 0.8,
            flag: true,
          };
          into.push({
            id,
            p,
            yaw,
            radius: reserve[activity],
            rank:
              (landmark ? 4 : activity === "boards" ? 3 : pair ? 2 : 1) +
              dice(map.seed, id + ":rank"),
            context,
            seed,
            classId: "beach",
            params,
          });
        }
      }
    }
  }
}

/** @param map - Authored land only. @returns The civic coast's source domains. */
function sourceTowns(map: PageInput["map"]) {
  return map.features.filter(
    (f): f is Area =>
      f.kind === "area" &&
      (f.role === "city" || f.role === "settlement") &&
      !f.id.startsWith("~auto:") &&
      (f.context?.density ?? map.context?.density) !== 0,
  );
}

/** @param input - Absolute page plus blockers. @param field - Shared landscape.
 * @param palmsOnly - Horizon only needs the shade canopy. It cannot be
 * crowded out by a sand station: the two belts never meet.
 * @param towns - Explicitly developed shores. @param blockers - Native exclusions.
 * @returns The same station identities in distant and native views. */
export function* shoreSites(
  input: PageInput,
  field: LandSurface,
  palmsOnly = true,
  towns = sourceTowns(input.map),
  blockers: (b: Bounds) => readonly string[] = spatialIndex(
    input.reservations.map((r) => ({ bounds: r.bounds, value: r.id })),
  ),
) {
  if (!field.landscape.marine || !towns.length) return;
  const { bounds, signal, crop } = input;
  const sites: Site[] = [];
  const halo = expand(bounds, 24);
  const step = 7;
  for (let j = Math.floor(halo.min.z / step); j * step < halo.max.z; j++) {
    signal?.throwIfAborted();
    for (let i = Math.floor(halo.min.x / step); i * step < halo.max.x; i++) {
      const site = grove(input, field, towns, i, j);
      if (site) sites.push(site);
    }
  }
  if (!palmsOnly) strand(input, field, towns, sites);
  const neighbourhood = spatialIndex(
    sites.map((s) => ({
      bounds: expand(pointBounds(s.p), s.radius),
      value: s,
    })),
  );

  for (const s of sites) {
    const { id, p, radius, yaw, classId, params } = s;
    if (
      (palmsOnly && !inBounds(bounds, p)) ||
      outside(p, bounds) > 8 ||
      (crop && (!inBounds(bounds, p) || outside(p, crop) > 8))
    )
      continue;
    const lot = expand(pointBounds(p), radius);
    if (
      blockers(lot).length ||
      field.works.some((w) => outside(p, w.bounds) < radius)
    )
      continue;
    if (
      neighbourhood(params.watch ? expand(pointBounds(p), 43) : lot).some(
        (o) =>
          o.classId === s.classId &&
          (o.rank > s.rank || (o.rank === s.rank && o.id < id)) &&
          Math.hypot(o.p.x - p.x, o.p.z - p.z) <
            (params.watch && o.params.watch ? 43 : radius + o.radius),
      )
    )
      continue;
    const elevation = field.groundAt(p);
    if (
      classId === "beach" &&
      (Math.abs(elevation - 1) > 0.14 ||
        [
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ].some(([a, b]) => {
          const x = Number(a) * (params.net ? 3.67 : radius * 0.93),
            z = Number(b) * (params.watch ? 2.52 : 1);
          return (
            Math.abs(
              field.groundAt({
                x: p.x + Math.cos(yaw) * x + Math.sin(yaw) * z,
                z: p.z - Math.sin(yaw) * x + Math.cos(yaw) * z,
              }) - elevation,
            ) > 0.15
          );
        }))
    )
      continue;
    yield s;
  }
}

/** @param input - Page owner, local blockers and native resolver.
 * @param field - Canonical soil and water triangles.
 * @returns Optional beach-side structures with their true overhangs. The
 * bounded neighbour rank is independent of resolution, page order and
 * rejected provider attempts. Never issue stock on a freshwater bank. */
export async function furnishBeach(input: PageInput, field: LandSurface) {
  const instances: Instance[] = [],
    issues: Issue[] = [],
    dependencies = new Map<string, Page>();
  const result = () => ({
    instances,
    issues,
    dependencies: [...dependencies.values()],
  });
  if (!field.landscape.marine) return result();
  const { bounds, map, signal, crop } = input;
  const towns = sourceTowns(map);
  if (!towns.length) return result();
  const blockers = spatialIndex(
    input.reservations.map((r) => ({ bounds: r.bounds, value: r.id })),
  );
  if (!crop) {
    const path = promenade(input, field, towns, blockers);
    if (path) instances.push(path);
  }

  const broken = new Set<string>();
  for (const { id, p, context, yaw, classId, seed, params } of shoreSites(
    input,
    field,
    false,
    towns,
    blockers,
  )) {
    if (broken.has(classId)) continue;
    const elevation = field.groundAt(p);
    const built = await input.resolve({
      id,
      classId,
      seed,
      params,
      context,
      lod: input.lod,
      ...(signal ? { signal } : {}),
    });
    if (built.issue) {
      if (
        built.issue.code !== "unsupported" ||
        !built.issue.message.startsWith("No provider for ")
      )
        issues.push(built.issue);
      broken.add(classId);
      continue;
    }
    const asset = built.asset,
      pose = placement(
        classId === "beach" && !asset.anchor
          ? { ...asset, anchor: { x: 0, y: 0, z: 0 } }
          : asset,
        p,
        elevation,
        yaw,
      );
    if (blockers(pose.bounds).length) continue;
    if (!inBounds(bounds, p)) {
      if (
        touches(bounds, pose.bounds) &&
        reaches(asset, pose.at, yaw, bounds)
      ) {
        const home = owner(p);
        dependencies.set(JSON.stringify([home.x, home.z]), home);
      }
      continue;
    }
    instances.push({
      id,
      classId,
      providerId: asset.providerId,
      at: pose.at,
      yaw,
      meshes: asset.meshes,
      params: asset.params,
      context,
    });
  }
  return result();
}
