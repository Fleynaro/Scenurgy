import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Area, Bounds, Context, Instance, PageInput, Reservation, XZ } from "../contracts";
import { boundsOf, dice, PAGE_SIZE } from "../core/index";
import { polygonsOverlap } from "../core/prepare";
import { foliageMap } from "../core/foliage";
import { expand, featureWidth, pointBounds, spatialIndex, touches } from "../core/spatial";
import type { Approach } from "./access";
import { groveFootprint, groveGrassSeat } from "./grove-ground";
import { surveyBearing } from "./bearing";
import { fade, noise, outside, type LandSurface } from "./fields";
import { edgeCover, exposed, island, groveCover, mownMargin } from "./meadow";
import { serviceFringe } from "./service-fringe";
import { townEdgeGrowth } from "./town-edge-growth";
import { districtStock, districtSward, type SwardStock } from "./district-sward";
import { openMeadow, openMeadowContext } from "./open-meadow";

// 28/128 cells per metre on the signed world lattice. The largest bush
// always stays inside the owner: border jitter + reach < half-pitch.
// Inside, drift can exceed a metre; avoid a telltale grid of identical shrubs.
// Neither neighbouring page nor load order determines a plant's silhouette.
// Small, independent neighborhoods bound distant group count without
// filling all intervening ground or changing the Near/Mid scatter.
const farCell = 4, farPerCell = 3, minFarRoots = 5;
const cells = 28,
  stride = PAGE_SIZE / cells,
  reach = 2.04;
type Shade = readonly [number, number, number];
type StockForm = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
const cutMeadow = 4, stubble = 5, tussock = 6, rush = 7, rankSward = 8;

export type GroveCrown = Readonly<{ at: XZ; radius: number; trunk: number }>;

function woodland(crowns: readonly GroveCrown[]) {
  const index = spatialIndex(crowns
    .filter(c => c.radius > 1.5 && c.trunk > 0)
    .map(value => ({ bounds: expand(pointBounds(value.at), value.radius + 8.5), value })));
  return (p: XZ) => {
    const nearby = index(pointBounds(p));
    let close = false, stand = 0;
    for (const c of nearby) {
      const gap = Math.hypot(c.at.x - p.x, c.at.z - p.z);
      // A single ornamental tree does not create a woodland floor. Stay
      // outside trunk collars and fill irregular groups at crown edges.
      if (gap < c.trunk + 1.45) return false;
      if (gap <= c.radius + 4.1) close = true;
      if (gap <= c.radius + 8.5) stand++;
    }
    return close && stand >= 2;
  };
}

const farGroveContext = (c: Context) =>
  c.region === "russia" && (!c.era || c.era === "modern") &&
  c.landUse !== "industrial" && c.landUse !== "service" &&
  c.plantCover !== 0 && c.urbanDetail !== 0 && c.parkPaths === undefined &&
  (c.industry ?? 0) < 0.45 && (c.winter ?? 0) < 0.38 && (c.snow ?? 0) < 0.36 &&
  !((c.warmth ?? 0.5) >= 0.78 && (c.wetness ?? 0.42) < 0.18);

/** @param input - Owner projection. @returns At most eight forms across five
 * slopes per regional stock. The same mesh object (not just identical arrays) is
 * required by the Babylon resident's thin-instance grouping. Slopes are
 * local +Z, so a yaw into the fall line also rotates the whole bed. */
function nursery(input: PageInput) {
  const stock = new Map<number, readonly GalleryMesh[]>();
  let swatch: ReturnType<typeof foliageMap> | undefined;
  let spring: ReturnType<typeof foliageMap> | undefined;
  const near = input.lod === 0, far = input.lod === 2;
  return (kind: StockForm, slope: number, sprigs: boolean) => {
    const key = (sprigs ? 1000 : 0) + kind * 100 + Math.round(100 * slope);
    const saved = stock.get(key);
    if (saved) return saved;
    // A managed meadow shares the low-grass seed, reach and buried root
    // plane. Keep a subset of the radial fans and shorten the actual
    // tip geometry rather than using a different atlas or shrinking the seat.
    const cut = kind === cutMeadow;
    const dry = kind === stubble || kind === tussock;
    const damp = kind === rush;
    const rank = kind === rankSward;
    const form = cut || dry || damp || rank ? 0 : kind;
    let state = 9237 + (dry || damp || rank ? kind : form) * 1117;
    const roll = () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const pos: number[] = [],
      normals: number[] = [],
      tint: number[] = [],
      uv: number[] = [],
      ix: number[] = [];
    const paint = (x: number, z: number, y: number, c: Shade, k: number, u: number, v: number) => {
      pos.push(x, y + z * slope, z);
      const n = 1 / Math.hypot(1, slope);
      normals.push(0, n, -slope * n);
      tint.push(c[0] * k, c[1] * k, c[2] * k, 1);
      uv.push(u, v);
    };
    // A physical clump, not a camera-facing billboard. Independent lateral
    // fans are aligned along the contour around the woody core. Opposite
    // triangles share an upward normal, so a cutout never shades black.
    const fan = (
      x: number,
      z: number,
      angle: number,
      radius: number,
      h: number,
      colour: Shade,
      tile: number,
      shoot?: { dx: number; dz: number; twist: number },
    ) => {
      const start = pos.length / 3;
      for (const sign of [-1, 1]) {
        const u = tile * 0.25 + (sign < 0 ? 0.002 : 0.248);
        const a = x + Math.cos(angle) * sign * radius,
          b = z + Math.sin(angle) * sign * radius;
        if (shoot) {
          // Split a narrow stem into a twisted spray. The root shares
          // its terrain grade with the smaller blades around it. Offsets
          // at the tip give the two faces different axes in 3D, even when
          // looking straight along the axis of the original stalk.
          const tip = angle + shoot.twist;
          paint(x + 0.43 * (a - x), z + 0.43 * (b - z), -0.066, colour, 0.50, u, 0.996);
          paint(x + shoot.dx + Math.cos(tip) * sign * radius,
            z + shoot.dz + Math.sin(tip) * sign * radius, h, colour, 1.18, u, 0.284);
        } else {
          paint(a, b, -0.066, colour, 0.54, u, 0.996);
          paint(a, b, h, colour, 1.15, u, 0.284);
        }
      }
      ix.push(
        start,
        start + 1,
        start + 2,
        start + 2,
        start + 1,
        start + 3,
        start + 2,
        start + 1,
        start,
        start + 3,
        start + 1,
        start + 2,
      );
    };
    // Low sprawling willow, upright dogwood and tawny sedge fill
    // different heights without multiplying the number of materials.
    const low = form === 3;
    const bush = form === 2 || low;
    const grass: Shade = damp ? [0.145, 0.28, 0.075]
      : form === 0 ? [0.23, 0.31, 0.062] : [0.17, 0.28, 0.069];
    const brush: Shade = [0.18, 0.32, 0.115];
    // Mid keeps exactly every third fan, so the managed stock is 96/32
    // triangles and uses the same rooted scatter and reach limit at both LODs.
    // Wet hollows reuse the stock's covered footprint. Trade fans for
    // longer upright blades, not a new patch, alpha sheet or draw.
    const n = rank ? 48 : damp ? 30 : dry ? (kind === stubble ? 15 : 18) : cut ? 24 : bush ? 43 : form === 1 ? 38 : 35;
    for (let i = 0; i < n; i++) {
      const a = roll() * Math.PI * 2,
        r = Math.sqrt(roll());
      const x = 1.48 * r * Math.cos(a),
        z = 1.13 * r * Math.sin(a);
      const height = (low ? 0.12 + roll() * 0.14 : (form === 0 ? 0.2 : 0.28) + roll() * 0.39) * (cut ? 0.57 : 1);
      const size = 0.18 + roll() * 0.14;
      const bearing = roll() * Math.PI,
        tile = roll() < 0.45 ? 0 : 1;
      if (!near && i % (far ? 6 : 3) !== 0) continue;
      if (sprigs && form !== 0) {
        // Exchange part of the old grass-card allowance for sprays.
        // Keep the same scatter sequence and exact indices per plant.
        const keep = bush ? (near ? 31 : 11) : (near ? 24 : 7);
        if (i >= keep * (near ? 1 : 3)) continue;
      }
      if (dry) {
        // A worn, airy skin of low stems leaves several open stone/soil
        // pockets. Scatter is markedly elliptical rather than another
        // uniform round fan; roots share the same resolved ground plane.
        const stem = kind === stubble ? .52 : .72;
        fan(x * .84 + z * .19, z * .57, bearing, size * .76,
          height * stem, [0.32, 0.34, 0.117], tile);
      } else if (rank) {
        // This stand is real upright foliage, not a green ground paint.
        // Narrow fans lean with the seed heads, keeping the complete
        // spread inside the same 2.04 m support square as existing stock.
        fan(x * .96, z * 1.22, bearing, size * (near ? .80 : 1.21),
          .23 + height * 1.02, [0.20, 0.32, 0.082], tile,
          { dx: .10 + .07 * Math.cos(bearing), dz: .04 + .055 * Math.sin(bearing), twist: .35 });
      } else if (damp) {
        fan(x * 0.83, z * 0.91, bearing, size * (near ? 0.87 : 1.24),
          height * 1.24, grass, tile);
      } else fan(x, z, bearing, size * (near ? 1 : 1.46), height, grass, tile);
    }
    if (rank) {
      // Panicles cross the ordinary broad blade directions. Mid takes a
      // deterministic subset from the exact same poses as the close view.
      for (let j = 0; j < 12; j++) {
        const x = (roll() - .5) * 1.92, z = (roll() - .5) * 1.49;
        const a = roll() * Math.PI, h = .68 + .27 * roll();
        if (!near && j % (far ? 6 : 3)) continue;
        fan(x, z, a, .089, h, [0.32, 0.36, 0.126], 2,
          { dx: .18, dz: .07, twist: .37 });
      }
    } else if (kind === tussock) {
      // Leaning, narrow seed heads cluster to one side. They use the same
      // swatch and shared slope template as the low grass at their feet.
      const heads = near ? 9 : far ? 2 : 3;
      for (let i = 0; i < heads; i++) {
        const x = -.47 + roll() * .93, z = -.39 + roll() * .59;
        const angle = 0.9 + roll() * .66, h = .51 + roll() * .19;
        fan(x, z, angle, .084 + roll() * .09, h, [0.36, 0.36, 0.142], 2,
          { dx: .14 + roll() * .19, dz: -.12 + roll() * .19, twist: .36 + roll() * .22 });
      }
    } else if (sprigs && form !== 0) {
      // Mid uses a prefix of the same radial stems, not a second pose.
      // Shorter peripheral sprays lean outwards; only the centre sends
      // up tall shoots. No reversed billboard or camera yaw is involved.
      const branches = bush ? (near ? 34 : far ? 8 : 16) : (near ? 18 : far ? 4 : 10);
      for (let j = 0; j < branches; j++) {
        const theta = 2.4 * j + roll() * 0.47;
        const span = Math.sqrt(roll());
        const r = (bush ? 0.58 : 0.43) * span;
        const c = Math.cos(theta), s = Math.sin(theta);
        const spread = 0.09 + (bush ? 0.44 : 0.29) * span;
        const h = (low ? 0.575 : bush ? 1.54 : 1.08) * (1 - 0.37 * span - 0.10 * roll());
        const twist = (j % 2 ? 1 : -1) * (0.31 + roll() * 0.35);
        const radius = (bush ? 0.31 : 0.21) * (0.85 + 0.35 * roll());
        const green: Shade = bush ? [0.19 + 0.11 * roll(), 0.34 + 0.12 * roll(), 0.082] :
          [0.28 + roll() * 0.13, 0.39 + 0.10 * roll(), 0.119];
        fan(r * c, r * s * 0.72, theta + 1.57 + roll() * 1.6 - 0.8, radius, h, green,
          j % 3 === 0 ? 2 : 3, { dx: c * spread, dz: s * spread, twist });
      }
    } else if (bush) {
      for (let j = 0; j < 11; j++) {
        const angle = j * 2.4;
        const x = Math.cos(angle) * 0.79,
          z = Math.sin(angle) * 0.45;
        const height = low ? 0.34 + roll() * 0.24 : 0.62 + roll() * 0.98;
        if (!near && j % (far ? 4 : 2)) continue;
        fan(x, z, angle + Math.PI / 2, 0.65, height, brush, 3);
        fan(x * 0.64, z * 0.64, angle, 0.62, height * 0.87, [0.29, 0.39, 0.104], 2);
      }
    }
    if (!sprigs && kind === 1) {
      for (let j = 0; j < (far ? 2 : 4); j++) {
        const x = roll() - 0.5,
          z = roll() - 0.5;
        fan(x, z, j * 2.24, 0.67, 0.55 + 0.18 * j, [0.39, 0.47, 0.173], 2);
      }
    }
    const sheet = sprigs ? (spring ??= foliageMap([], "sprig")) : (swatch ??= foliageMap([], true));
    const meshes: GalleryMesh[] = [
      {
        part: bush ? "scrub" : "grasses",
        material: "verge",
        color: [1, 1, 1],
        roughness: 0.95,
        positions: new Float32Array(pos),
        normals: new Float32Array(normals),
        colors: new Float32Array(tint),
        indices: new Uint16Array(ix),
        frontFacesOnly: true,
        surfaceMap: { ...sheet, uv: new Float32Array(uv) },
      },
    ];
    stock.set(key, meshes);
    return meshes;
  };
}

/** @param p - World root. @param field - Actual terrain.
 * @param phase - Direction on flat ground. @returns A reusable grade band.
 * Keep short growth on slopes, not extending across ledges or cliffs. */
function orient(p: XZ, field: LandSurface, phase: number) {
  const y = field.groundAt(p);
  const at = (x: number, z: number) => field.groundAt({ x: p.x + x, z: p.z + z }) - y;
  const east = at(1.5, 0),
    west = at(-1.5, 0),
    north = at(0, 1.5),
    south = at(0, -1.5);
  const a = (east - west) / 3,
    b = (north - south) / 3,
    k = Math.hypot(a, b);
  if (
    !Number.isFinite(k) ||
    k > 0.31 ||
    Math.max(Math.abs(east + west), Math.abs(north + south)) > 0.118
  )
    return;
  const slope = Math.round(k / 0.075) * 0.075;
  const yaw = slope ? Math.atan2(a, b) : phase;
  return { yaw, slope, y };
}

// Above this occupancy, an unsealed-looking space may be a service court
// or station apron. Below it, modern Russian detached quarters can
// retain a separate patch of scrub beside the native rural strata.
const gardenDensity = (d?: number) => d !== undefined && d >= 0.32 && d <= 0.53;

/** @param seed - Sketch seed. @param p - Root on the globally signed lattice.
 * @param context - Local occupancy and planting permissions.
 * @param cover - Use plantCover only on overlapping, authored woodland.
 * @returns Bands of taller growth in the residual parts of a suburban
 * block. Leave a continuous, sinuous mown strip through every stand. */
function meadow(seed: number, p: XZ, context: Context, cover: number) {
  if (!gardenDensity(context.density) || context.era === "medieval" || !cover) return 0;
  const path = mownMargin(seed, p);
  const blade = 0.42 + 0.56 * fade(0.58 - noise(seed ^ 3153, p.x, p.z, 19), 1.26);
  return path * blade * (context.urbanDetail ?? 1) * cover;
}

/** @param claims - Immutable page-planner reservations.
 * @returns A conservative narrow phase for decorative meadow plants only.
 * Correlated sweeps can share IDs; duplicates, public land and oversized
 * yards always retain their full broad envelope. */
function besideGardens(claims: readonly Reservation[]) {
  const plots = new Map<string, Reservation["garden"]>();
  for (const { id, garden } of claims) plots.set(id, plots.has(id) ? undefined : garden);
  return (ids: readonly string[], p: XZ, radius: number) =>
    ids.every((id) => {
      const box = plots.get(id);
      if (!box) return false;
      const x = p.x - box.at.x,
        z = p.z - box.at.z;
      const c = Math.cos(box.yaw),
        s = Math.sin(box.yaw);
      const dx = Math.max(0, Math.abs(c * x - s * z) - box.width / 2);
      const dz = Math.max(0, Math.abs(s * x + c * z) - box.depth / 2);
      // Radial, not just one-axis separation: an oblique footprint may
      // point its corner at a clump. Include the sub-mm native fit tolerance.
      return dx * dx + dz * dz > (radius + 0.001) ** 2;
    });
}

/** @param input - Same signed reservations as the native plants.
 * @param field - Rendered elevation survey. @param blockers - All protected
 * parcels and pavements (including neighbours). @param access - Farm roads.
 * @param crowns - Fitted native grove trees; unused in the ordinary close tiers.
 * @returns Decorative ground cover, not collision-bearing objects. Far keeps
 * sparse grounded roots only in genuinely wooded urban pockets. */
export function undergrowth(
  input: PageInput,
  field: LandSurface,
  blockers: (bounds: Bounds) => readonly string[],
  access?: Approach,
  crowns?: readonly GroveCrown[],
): Instance[] {
  const far = input.lod === 2;
  // Crops request only neighboring overhangs. Every ground-cover form
  // fits wholly inside its owner; never rerank a truncated patch.
  if (far && (input.crop || !crowns?.length)) return [];
  const wood = far && crowns ? woodland(crowns) : undefined;
  const mapCover = (d = .63) => d > 0 && d < .68;
  const { map, bounds } = input;
  const margin = expand(bounds, 90);
  if (
    !map.features.some(
      (f) =>
        (f.role === "city" || f.role === "settlement" || f.role === "district") &&
        touches(boundsOf(f.points), margin),
    )
  )
    return [];
  // Avoid probing a dense city page unless an authored district can
  // actually select a suburban cover. Final permission remains per root.
  const gardens =
    gardenDensity(map.context?.density) ||
    map.features.some((f) => gardenDensity(f.context?.density));
  const groves =
    map.context?.region === "russia" || map.features.some((f) => f.context?.region === "russia");
  // A signed distance changes at most one metre per metre. Deep city
  // parcels can reject the whole lattice from just the central probe.
  const center = field.landscape.survey({
    x: bounds.min.x + PAGE_SIZE / 2,
    z: bounds.min.z + PAGE_SIZE / 2,
  });
  if (
    !gardens &&
    !groves &&
    Math.min(center.urban, center.settlement) <= -13 - PAGE_SIZE / Math.SQRT2 &&
    // Soil probes intentionally truncate their road halo at 96 m.
    // A diagonal page can still see a principal street at its far tip.
    !map.features.some(
      (f) =>
        f.kind === "line" &&
        (f.role === "tram" || (f.role === "road" && featureWidth(f) >= 17)) &&
        touches(boundsOf(f.points), expand(bounds, 35 + featureWidth(f) / 2)),
    )
  )
    return [];
  const beside = gardens ? besideGardens(input.reservations) : undefined;
  const wander = (i: number) => (i === 0 || i === cells - 1 ? 0.44 : 3.18);
  const stock = nursery(input);
  const verge = serviceFringe(input);
  const out: Instance[] = [];
  // One ranked list per 4×4 patch. Ranking uses existing legal stock and
  // signed landscape variation, never iteration order or camera height.
  const offers = far ? new Map<number, { score: number; make: () => Instance }[]>() : undefined;
  // Keep explicit parks and no-plant contours as real footprint exclusions
  // even if a narrow strip misses all four corners of a grass envelope.
  // Never infer open-meadow stocking in an otherwise dense map.
  // An authored low-density district may still opt in through local context.
  const openMeadows = !far && groves && (mapCover(map.context?.density) ||
    map.features.some(f => !f.id.startsWith("~auto:") &&
      f.context?.density !== undefined && mapCover(f.context.density)));
  const authoredVeto = far || openMeadows ? spatialIndex(map.features
    .filter((f): f is Area => f.kind === "area" && (
      f.role === "forest" || f.role === "field" || f.role === "lake" || f.role === "sea" ||
      f.context?.plantCover === 0 || f.context?.urbanDetail === 0 || f.context?.density === 0 ||
      f.context?.parkPaths !== undefined))
    .map(f => ({bounds:boundsOf(f.points),value:f}))) : undefined;
  for (let iz = 0; iz < cells; iz++) {
    input.signal?.throwIfAborted();
    for (let ix = 0; ix < cells; ix++) {
      const id = JSON.stringify(["margin", input.page.x * cells + ix, input.page.z * cells + iz]);
      const roll = (k: string) => dice(map.seed, id + k);
      const p = {
        x: bounds.min.x + (ix + 0.5) * stride + (roll("x") - 0.5) * wander(ix),
        z: bounds.min.z + (iz + 0.5) * stride + (roll("z") - 0.5) * wander(iz),
      };
      if (wood && !wood(p)) continue;
      const footprint = expand(pointBounds(p), reach);
      const refs = blockers(footprint);
      if (
        (input.crop && !touches(footprint, input.crop)) ||
        (refs.length && !beside?.(refs, p, reach)) ||
        access?.used(p, reach)
      )
        continue;
      const survey = field.landscape.survey(p);
      const d = Math.min(survey.urban, survey.settlement);
      const interior = d <= -13;
      if (d >= 90 || (interior && survey.road <= 6.5)) continue;
      const lawn =
        interior &&
        gardens &&
        survey.urban <= -13 &&
        survey.major >= 35 &&
        survey.wet > 4 &&
        survey.sea > 35 &&
        survey.field > 6;
      const gap = groves && interior && !refs.length;
      if (!lawn && (refs.length || (!gap && interior && survey.major >= 35))) continue;
      const context = input.contextAt(p);
      const grove =
        gap && !(survey.forest <= 0 && context.plantCover === 0)
          ? groveCover(map.seed, { ...p, ...survey }, context)
          : 0;
      // Far is a subset of approved native roots, not a separate scatter.
      if (far && (!grove || refs.length || !farGroveContext(context))) continue;
      // Broadleaf understorey disappears in deep snow or leaf-off. An
      // explicit winter-zero keeps ordinary growing-season behaviour.
      const weight = grove
        ? grove * fade((context.winter ?? 0) - 0.2, 0.54) * fade((context.snow ?? 0) - 0.38, 0.32)
        : lawn
          ? meadow(map.seed, p, context, survey.forest <= 0 ? (context.plantCover ?? 0.77) : 0.77)
          : (interior ? island : edgeCover)(map.seed, { ...p, ...survey }, context);
      // Nothing on kerbs, approaches, tram stops, existing courtyards or
      // civic lots: their full signed reservations were tested above.
      // In a screened grove low grass and short bushes can approach the
      // edge. Keep tall woody stock well inside the existing 6.04 m limit.
      const crowded = (distance: number) => {
        const hits = blockers(expand(footprint, distance));
        return hits.length > 0 && !(lawn && beside?.(hits, p, reach + distance));
      };
      if (interior && (!weight || crowded(grove ? 0.45 : 1.8))) continue;
      const swale = interior && survey.major < 13;
      const brush = !swale &&
        roll("bush") < (grove ? Math.min(0.82, weight * 1.86) : Math.min(0.68, weight * 1.5));
      const chance = weight ? Math.min(0.96, 1.24 * Math.pow(weight, 0.41)) *
        exposed(map.seed, p, context.snow) : 0;
      const ticket = roll("meadow");
      const legacy = ticket < chance;
      // This is a new allocation of the OLD lattice: dense meadow cores
      // can fill in; worn pockets thin out. Never replace a shrub, a
      // wooded understory, or any maintained site inside the last street.
      let stand = openMeadows && !interior && !refs.length && !brush
        ? openMeadow(map.seed, p, survey, context) : undefined;
      const target = stand ? chance + (stand.fill - chance) * stand.mix : chance;
      if (!legacy && ticket >= target) continue;
      if (field.waterAt(p) !== undefined || field.works.some((w) => outside(p, w.bounds) < reach))
        continue;
      const grade = orient(p, field, roll("wind") * Math.PI * 2);
      if (!grade) continue;
      let y = grade.y;
      const sprigs = context.region === "russia" && (!context.era || context.era === "modern") &&
        !context.winter && !context.snow;
      const dry = sprigs && !refs.length && !lawn && !grove && !swale && survey.road > 8 &&
        survey.wet > 10 && grade.slope <= .225 ? verge?.(p, context, footprint) : undefined;
      if (dry) stand = undefined;
      if (stand) {
        const hull = groveFootprint(p, reach);
        const permitted = grade.slope <= .225 && !input.protectedLand?.(hull) &&
          !input.landUseOverlap?.(hull, ["service", "industrial"]) &&
          !authoredVeto?.(boundsOf(hull)).some(f => polygonsOverlap(f, {
            id: "", kind: "area", role: "context", points: hull,
          })) && hull.every(q => openMeadowContext(input.contextAt(q)) &&
            field.waterAt(q) === undefined && field.wetDistance(q) >= 5);
        // Keep the entire footprint rooted, and fall back to the old
        // planting if a buried edge, embankment, or special use rejects it.
        const seat = permitted ? groveGrassSeat(field, p, hull, grade) : undefined;
        if (seat === undefined) stand = undefined;
        else {
          if (ticket >= target) continue;
          y = seat;
        }
      }
      if (!legacy && !stand) continue;
      if (grove && (survey.relief || far)) {
        const footprint = groveFootprint(p, reach);
        if (context.landUse === "industrial" || context.landUse === "service" ||
            input.landUseOverlap?.(footprint, ["industrial", "service"])) continue;
        // The full canopy patch also respects hard authored boundaries,
        // open water and vegetation zero at the corner of a planted fan.
        if (far && (input.protectedLand?.(footprint) || grade.slope > 0.225 ||
          authoredVeto?.(boundsOf(footprint)).some(f => polygonsOverlap(f, {
            id: "", kind: "area", role: "context", points: footprint,
          })) ||
          footprint.some(q => !farGroveContext(input.contextAt(q)) ||
            field.waterAt(q) !== undefined || field.wetDistance(q) < 3)))
          continue;
        const seat = groveGrassSeat(field, p, footprint, grade);
        // No alternate Far root pose. Additional burial belongs only to
        // the original verified relief path.
        if (seat === undefined || (far && !survey.relief && seat !== y)) continue;
        y = seat;
      }
      // Interior median beds get a separate low stock, not 1.6 m thorn
      // bushes on the sight line. Their outermost grass tips remain
      // below 60 cm. An open inspection route remains beside each plot.
      // The inner swale carries only short grasses. Low shrubs sit
      // farther back, never on the inspection/maintenance side. Keep the
      // same planted parcel and the same inspection gaps on Mid.
      // Taller volunteer shrubs need a full six metres to the nearest
      // corner, porch or path; small gaps receive only low cut foliage.
      const open = (lawn || grove > 0) && !crowded(4);
      let kind: StockForm = interior && !open ? (brush ? 3 : 0) : brush ? 2 : roll("grass") < 0.62 ? 0 : 1;
      // Change form only after the original envelope and seat have passed.
      // No extra roots, no overgrowth on open work ground, and no tall form
      // where the existing four-metre clearance rejected taller stock.
      if (sprigs && !brush && !swale && (lawn || grove) && survey.wet > 14 &&
          context.plantCover !== 0 && (context.industry ?? 0) < 0.45 &&
          context.landUse !== "industrial" && context.landUse !== "service") {
        // Long bands hold patches of one height together; the smaller noise
        // field breaks their edges. Both are sampled in signed world metres,
        // keeping the choice stable across crops, LODs and worker order.
        const patch = noise(map.seed ^ 803, p.x + 0.28 * p.z, p.z, 42) +
          0.34 * noise(map.seed ^ 2777, p.x, p.z, 13);
        if (grove) {
          // A sheltered pocket can keep seed heads. Towards the walk or
          // steeper grade leave the already-approved stock unmodified.
          if (open && survey.road > 9 && grade.slope <= 0.225) kind = patch > 0.04 ? 1 : 0;
        } else if (lawn && (survey.road <= 13 || mownMargin(map.seed, p) < 0.78 || patch < 0.20)) {
          // In managed ground keep a low verge and feathered mown pockets,
          // leaving the original clumps in the more sheltered clearings.
          kind = cutMeadow;
        }
      }
      if (dry) kind = dry === "stubble" ? stubble : tussock;
      // Choose only within the existing full-envelope approval, never on a
      // work verge, an estate reservation, or a protected historic sliver.
      let edge = !stand && !dry && !interior && !refs.length && sprigs && grade.slope <= .225
        ? townEdgeGrowth(map.seed, p, survey, context, brush) : undefined;
      if (edge) {
        const loop = groveFootprint(p, reach);
        if (input.protectedLand?.(loop) || input.landUseOverlap?.(loop, ["service", "industrial"])) edge = undefined;
        // Never move an inherited root to fit different stem geometry.
        // On rolling terrain switch only if the existing fitted plane seats
        // the ENTIRE stock's support square without any extra sink.
        if (edge && grade.slope) {
          if (groveGrassSeat(field, p, loop, grade) !== grade.y) edge = undefined;
        } else if (edge) {
          // A level centre sample is not a flat footprint. This bearing has
          // an exact equal-knot fast path on the common planar verge.
          const bearing = surveyBearing(field, loop);
          if (!bearing || bearing.min < grade.y - .064 || bearing.max > grade.y + .095) edge = undefined;
        }
      }
      if (edge) kind = edge === "cut" ? cutMeadow : edge === "thin" ? stubble : edge === "long" ? 1 : 3;
      // The district profile refines only an old, physically admissible
      // garden root. Retain protected lots, special work verges and
      // authored groves, and never permit taller stock on a constrained
      // apron or at the edge of a signed support plane.
      let sward: SwardStock | undefined;
      if (sprigs && lawn && !grove && !refs.length && !brush && !dry && !edge && !swale) {
        const profile = districtSward(map.seed, { ...p, ...survey }, grade.slope, context);
        const form = districtStock(profile, grade.slope);
        if (form && (form !== "damp" || (open && kind !== cutMeadow))) {
          const hull = groveFootprint(p, reach);
          if (!input.protectedLand?.(hull) && !input.landUseOverlap?.(hull, ["service", "industrial"]) &&
              groveGrassSeat(field, p, hull, grade) === y) {
            sward = form;
            kind = form === "sparse" ? stubble : form === "damp" ? rush : cutMeadow;
          }
        }
      }
      // A small detail permit for the active viewer only. Keep the same
      // habitat and geographic envelope as the authored undergrowth, not
      // an extra scatter pass over every field, path or house. Cropped
      // drive-side lawns and water margins never grant this permit.
      if (stand) kind = stand.form === "worn" ? stubble : stand.form === "short" ? cutMeadow : rankSward;
      const shoots = !dry && !brush && !refs.length && context.region === "russia" &&
        (!context.era || context.era === "modern") && !context.winter && !context.snow &&
        survey.wet > 3 && survey.sea > 5 && survey.field > 3 && survey.road > 3
        ? Math.min(context.urbanDetail ?? 1, context.plantCover ?? 1) : 0;
      const make = (): Instance => ({
        id,
        at: { ...p, y },
        yaw: grade.yaw,
        classId: "grass",
        providerId: "generation:edge-flora",
        meshes: stock(kind, grade.slope, sprigs),
        params: {
          brush,
          ...(far && { groveFarRadius: reach }),
          ...(dry && { dryVerge: dry }),
          ...(stand && { openMeadow: stand.form }),
          ...(edge && { townEdge: edge }),
          ...(sward && { districtSward: sward }),
          ...(shoots > 0 && {shoots}),
          ...(interior && {
            habitat: grove ? "grove" : lawn ? "meadow" : swale ? "swale" : "island",
          }),
        },
      });
      if (!offers) {
        out.push(make());
        continue;
      }
      const tile = Math.floor(ix / farCell) + (cells / farCell) * Math.floor(iz / farCell);
      const book = offers.get(tile) ?? [];
      // Sheltered brushes and open grassy gaps alternate heights without
      // changing positions, adopting a uniform palette or filling all ground.
      const lean = noise(map.seed ^ 137, p.x + 0.19 * p.z, p.z, 22);
      const score = roll("woodland-far") + 0.36 * (brush ? lean : -lean);
      book.push({ score, make });
      book.sort((a, b) => b.score - a.score);
      if (book.length > farPerCell) book.pop();
      offers.set(tile, book);
    }
  }
  // A lonely tuft cannot justify the shared leaf sheet and templates in
  // an otherwise empty Far packet. Require a useful local planted group.
  const batches = offers ? [...offers.values()] : [];
  if (batches.reduce((n, b) => n + b.length, 0) >= minFarRoots)
    for (const book of batches) for (const o of book) out.push(o.make());
  return out;
}
