import type {
  Asset,
  Context,
  Bounds,
  Instance,
  Issue,
  Page,
  PageInput,
  Values,
  XZ,
} from "../contracts";
import { boundsOf, dice, inBounds, owner } from "../core/index";
import { expand, pointBounds, spatialIndex, touches } from "../core/spatial";
import { treeSeasonContext } from "../core/season";
import type { Approach } from "./access";
import { cultivation } from "./cultivation";
import { undergrowth, type GroveCrown } from "./copse";
import { groveFootprint, groveTreeSeat } from "./grove-ground";
import { edgeCover, verges, exposed, groveCover } from "./meadow";
import { cuts, fade, noise, outside, type LandSurface } from "./fields";
import { riverShoulder } from "./river-shoulder";

type Cover = "tree" | "shrub" | "grass" | "rock" | "flower";
type Site = { classId: Cover; seed: number; yaw: number; params?: Values; groundY?: number; accessClearance?: number };
const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** Capacity for canopy overhang, distinct from root-to-water separation.
 * Also bounds the number of outside candidate centres visited for one page. */
const REACH = 20;
const reserve: Record<Cover, number> = {
  tree: 12,
  shrub: 4,
  grass: 3,
  rock: 5,
  flower: 3,
};

// Exposed bedrock is not a random gallery of showcase minerals. Keep one
// pale and one shaded grade per boulder size, varying burial rather than
// sitting identical brightly oxidised lumps on a steep slope. These four
// immutable recipes are shared between all candidates, not per-instance
// material or mesh variations.
const outcrop = [
  {
    width: 0.64,
    depth: 0.47,
    height: 0.38,
    rubble: 5,
    burial: 0.52,
    base: 0x868078,
    shade: 0x564f48,
    seam: 0xb8b3a9,
    patina: 0x75815c,
    rust: 0x695d48,
    oxide: 0.06,
  },
  {
    width: 0.91,
    depth: 0.61,
    height: 0.48,
    rubble: 3,
    burial: 0.61,
    base: 0x777674,
    shade: 0x4c4c4e,
    seam: 0x96978e,
    patina: 0x69725c,
    rust: 0x756451,
    oxide: 0.07,
  },
  {
    width: 1.83,
    depth: 1.44,
    height: 1.05,
    rubble: 4,
    burial: 0.71,
    base: 0x8c847a,
    shade: 0x57524a,
    seam: 0xa59d92,
    patina: 0x757a5a,
    rust: 0x6d6356,
    oxide: 0.09,
  },
  {
    width: 2.28,
    depth: 1.37,
    height: 1.47,
    rubble: 6,
    burial: 0.74,
    base: 0x706f6c,
    shade: 0x4b4c4f,
    seam: 0x9c9a93,
    patina: 0x676f53,
    rust: 0x695f54,
    oxide: 0.05,
  },
] as const;

// Mature linden and young, more slender poplar. Two growth templates
// instead of unique bark atlases for every inter-building gap. The tree
// provider owns crown construction, leaf-off, and the union of all LODs.
const deciduous = {
  lean: 0,
  windsweep: 0,
  rootCount: 0,
  rootExposure: 0,
  needle: 0,
  pinnate: 0,
  branchDensity: 1,
  leafDensity: 1,
  leafWidth: 0.93,
  leafSize: 1.36,
  irregularity: 0.34,
  pendant: 0.09,
  whorl: 3,
  forks: 3,
  autumn: 0,
  infection: 0,
  blossom: 0,
  breakage: 0,
};
const lime = {
  ...deciduous,
  height: 13.5,
  radius: 3.8,
  depth: 0.91,
  trunkRadius: 0.32,
  crownBase: 0.24,
  leader: 0.66,
  upper: 0.47,
  tiers: 8,
  cluster: 1.04,
  foliage: 0x52712e,
  flush: 0xa4b652,
  bark: 0x605747,
};
const poplar = {
  ...deciduous,
  height: 9.3,
  radius: 2.3,
  depth: 0.87,
  trunkRadius: 0.19,
  crownBase: 0.29,
  leader: 0.94,
  upper: 0.78,
  tiers: 7,
  cluster: 1.03,
  foliage: 0x446835,
  flush: 0x99ad64,
  bark: 0x756c60,
};

/** @param p - Soil socket. @param yaw - Instance orientation.
 * @param width - Half-width about the soil socket over all native LODs.
 * @param depth - Corresponding half-depth.
 * @returns Same conservative, symmetric crown on the resident and skyline.
 * Leave a small daylight gap to the next surveyed easement. */
export function groveBounds(p: XZ, yaw: number, width: number, depth: number) {
  const c = Math.abs(Math.cos(yaw)),
    s = Math.abs(Math.sin(yaw));
  const x = width * c + depth * s + 0.2,
    z = width * s + depth * c + 0.2;
  return { min: { x: p.x - x, z: p.z - z }, max: { x: p.x + x, z: p.z + z } };
}

/** Two overlapping *continuous* planting strata, each sampled on a jittered
 * lattice. Density thins the same population instead of resampling it. Wet
 * meadow, open field, understory and alpine rubble are competing sites, not
 * a lookup of named scene recipes. No architecture provider is called here. */
function choose(
  p: XZ,
  seed: number,
  key: string,
  canopy: boolean,
  density: number,
  field: LandSurface,
  context: Context,
): Site | undefined {
  const mask = field.landscape.survey(p);
  if (
    mask.urbanity >= 1 ||
    mask.settlement <= 0 ||
    mask.road <= 2 ||
    mask.wet <= 0 ||
    (mask.wet < 12.5 && (mask.riverfront ?? 0) >= 0.55) ||
    mask.sea < (canopy ? 36 : 29) ||
    field.waterAt(p) !== undefined
  )
    return;
  // A literal meadow or forest can be a no-build reserve. Use only an
  // explicit override: a legacy map's density-zero clearing must remain
  // a clearing. No spill over the contour or into an ordinary city block.
  const woodland = mask.forest <= 0;
  const cover = woodland || mask.field <= 0 ? context.plantCover : undefined;
  const plants = cover ?? density;
  if (!plants && (!density || canopy)) return;
  const y = field.groundAt(p),
    grove = fade(mask.forest, 19),
    fieldEdge = fade(mask.field, 10);
  const moisture = clamp(
    0.46 + 0.42 * noise(seed ^ 119, p.x, p.z, 56) + 0.4 * fade(mask.wet, 26),
  );
  const stand = clamp(
    0.13 +
      0.32 * noise(seed ^ 57, p.x, p.z, 83) +
      0.76 * grove -
      0.67 * fieldEdge * (1 - grove),
  );
  const soil = clamp(0.55 + 0.45 * noise(seed ^ 97, p.x, p.z, 19));
  const probability = canopy
    ? (0.012 +
        stand * (0.58 + 0.25 * soil) +
        0.15 * moisture * fade(mask.wet, 21)) *
      (woodland && cover !== undefined ? fade(y - 54, 37) : fade(y - 39, 17))
    : 0.12 + 0.22 * soil + 0.12 * grove + 0.27 * fieldEdge;
  // A cultivated field is not a random meadow: keep full-grown trees on
  // its hedgerows. Reuse normal canopy cohorts, reservations and distant
  // projection instead of adding one entitlement per parcel or furrow.
  const farm = cultivation(seed, p, mask, context.cultivation);
  // The distant skyline and detailed foliage share this same candidate
  // stream: windbreaks do not pop into existence at a change of LOD.
  const edge =
    canopy && Math.min(mask.urban, mask.settlement) < 90
      ? edgeCover(seed, { ...p, ...mask }, context)
      : 0;
  const rate = farm
    ? probability * (1 - farm.mix) +
      farm.mix * (canopy ? 0.77 * farm.foliage : 0.035 + 0.63 * farm.foliage)
    : probability + 0.35 * edge * (1 - grove) * fade(y - 27, 19);
  // Defer the final gate only where flora and minerals use different
  // rates. Keep the original site addresses, ancestry and LOD decisions.
  const ticket = dice(seed, key + ":occupied");
  const ceiling = canopy ? plants : Math.max(plants, density);
  if (ticket >= (rate * ceiling * (1 - mask.urbanity) ** 2) / 0.63) return;
  const dx =
    field.groundAt({ x: p.x + 1, z: p.z }) -
    field.groundAt({ x: p.x - 1, z: p.z });
  const dz =
    field.groundAt({ x: p.x, z: p.z + 1 }) -
    field.groundAt({ x: p.x, z: p.z - 1 });
  const slope = Math.hypot(dx, dz) / 2;
  if (slope > (canopy ? 0.58 : 1.4)) return;
  const roll = dice(seed, key + ":family");
  const rock = clamp(
    0.04 +
      slope * 0.38 +
      (1 - fade(y - 27, 25)) * 0.48 +
      0.08 * (1 - moisture) +
      (1 - fade(y - 56, 21)) * 0.52,
  );
  const classId: Cover = canopy
    ? "tree"
    : slope > 0.44 || roll < rock
      ? "rock"
      : roll < rock + 0.09
        ? "flower"
        : roll < rock + 0.16 + 0.22 * stand
          ? "shrub"
          : "grass";
  const actual = classId === "rock" ? density : plants;
  if (
    actual < ceiling &&
    ticket >= (rate * actual * (1 - mask.urbanity) ** 2) / 0.63
  )
    return;
  if (
    mask.road < reserve[classId] + 2 ||
    mask.settlement < reserve[classId] ||
    mask.wet < (canopy ? 2.5 : 1)
  )
    return;
  // Clusters share ancestry, not the same yaw. The finite seed palette lets
  // the resolver and renderer share expensive bark atlases between plants.
  const variation = dice(seed, key + ":morphology");
  let cohort = canopy
    ? Math.min(3, Math.floor((0.65 * variation + 0.35 * moisture) * 4))
    : Math.floor(variation * 2);
  let params: Values | undefined;
  if (classId === "rock" && (mask.mountain < 76 || slope > 0.43)) {
    // Eroded material collects in aprons. A joint band exposes more large
    // fragments there, with adjoining stretches left open between bands.
    const seam = noise(seed ^ 1109, p.x + p.z * 0.48, p.z, 39);
    if (dice(seed, key + ":talus") > 0.47 + 0.54 * seam) return;
    const large = variation < 0.22 + 0.26 * seam;
    const pale = noise(seed ^ 1213, p.x, p.z, 109) + 0.37 * (roll - 0.5) > 0;
    cohort = (large ? 2 : 0) + (pale ? 0 : 1);
    params = outcrop[cohort];
  }
  return {
    classId,
    ...(params && { params }),
    yaw: 2 * Math.PI * dice(seed, key + ":azimuth"),
    seed:
      1 +
      Math.floor(
        dice(seed, JSON.stringify(["cover", classId, cohort])) * 999999,
      ),
  };
}

/** Respect the provider's soil socket, including intentionally buried roots.
 * The geometric envelope is for exclusion only, never an implicit pivot. */
export function placement(a: Asset, p: XZ, y: number, yaw: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const anchor = a.anchor ?? {
    x: (a.min.x + a.max.x) / 2,
    y: a.min.y,
    z: (a.min.z + a.max.z) / 2,
  };
  const at = {
    x: p.x - c * anchor.x - s * anchor.z,
    y: y - anchor.y,
    z: p.z + s * anchor.x - c * anchor.z,
  };
  const corners = [a.min.x, a.max.x].flatMap((x) =>
    [a.min.z, a.max.z].map((z) => ({
      x: at.x + c * x + s * z,
      z: at.z - s * x + c * z,
    })),
  );
  return { at, bounds: boundsOf(corners) };
}

/** @returns Whether the stock reaches this page, without mistaking the
 * empty corner of a rotated AABB for foliage. A leaf may span a page
 * corner without owning any vertex in it. Try the inexpensive side masks
 * first, then clip actual projected edges. The 20m local radius excludes
 * the remaining containment case (one face enclosing the whole page). */
export function reaches(asset: Asset, at: XZ, yaw: number, page: Bounds) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  for (const mesh of asset.meshes) {
    const v = mesh.positions;
    const projected = (j: number) => {
      const x = Number(v[j]),
        z = Number(v[j + 2]);
      return { x: at.x + c * x + s * z, z: at.z - s * x + c * z };
    };
    let common = 15;
    for (let j = 0; j < v.length; j += 3) {
      const { x, z } = projected(j);
      const sides =
        (x < page.min.x ? 1 : x >= page.max.x ? 2 : 0) |
        (z < page.min.z ? 4 : z >= page.max.z ? 8 : 0);
      if (!sides) return true;
      common &= sides;
    }
    if (common) continue;
    const ix = mesh.indices;
    for (let j = 0; j < ix.length; j += 3) {
      const a = projected(3 * Number(ix[j])),
        b = projected(3 * Number(ix[j + 1])),
        d = projected(3 * Number(ix[j + 2]));
      if (cuts(a, b, page) || cuts(b, d, page) || cuts(d, a, page)) return true;
    }
  }
  return false;
}

/** @param input - Local overrides and claims. @param field - Physical bank.
 * @param p - Existing six-metre understory cell. @param key - Its stable ID.
 * @param density - Inherited concentration. @param blockers - Leased lots.
 * @returns A small tapering swath of wind-combed grass. Only use real gaps
 * between parcels; a well-dressed garden already owns all its planting.
 * The bush, when present, is the rear anchor of the clump, not an extra tree. */
function* volunteer(
  input: PageInput,
  field: LandSurface,
  p: XZ,
  key: string,
  density: number,
  blockers: (bounds: Bounds) => readonly string[],
) {
  const { map } = input,
    roll = (lane: string) => dice(map.seed, key + lane);
  // Even a vacant page has a finite nursery. Most cells can be rejected
  // before evaluating the edge habitat or sampling its 2–5 plant centres.
  if (roll(":tufts") > 0.31 * density + 0.12) return;
  const soil = field.landscape.survey(p);
  const chance = verges(
    map.seed,
    { ...p, ...soil },
    input.contextAt(p),
    "volunteer",
  );
  if (!chance || roll(":cover") >= chance) return;
  const count = 2 + Math.floor(roll(":span") * 4),
    heading = roll(":heading") * 2 * Math.PI;
  const dune = soil.sea < 39;
  const bush = roll(":bush") < (dune ? 0.66 : 0.22);
  for (let k = 0; k < count; k++) {
    const id = key + ":tuft:" + String(k),
      phase = heading + 2.4 * k;
    const root = {
      x: p.x + 0.65 * Math.sqrt(k) * Math.sin(phase),
      z: p.z + 0.56 * Math.sqrt(k) * Math.cos(phase),
    };
    if (
      input.crop &&
      (!inBounds(input.bounds, root) || outside(root, input.crop) > 5)
    )
      continue;
    const context = input.contextAt(root);
    if (
      context.density === 0 ||
      context.urbanDetail === 0 ||
      context.era === "medieval"
    )
      continue;
    const treelet = bush && k === 0,
      clearance = treelet ? 1.26 : 0.84;
    if (
      blockers(expand(pointBounds(root), clearance)).length ||
      field.works.some((w) => outside(root, w.bounds) < clearance)
    )
      continue;
    const m = field.landscape.survey(root);
    // Failing the main nursery is not permission to replant a clearing.
    // Read the child's exact position: a tuft can cross an authored edge
    // even if its parent cell lies in an ordinary, permitted verge.
    if (context.plantCover === 0 && (m.forest <= 0 || m.field <= 0)) continue;
    if (
      m.wet < 2 ||
      m.sea < 22.6 ||
      m.road < 3 ||
      Math.min(m.urban, m.settlement) > 5 ||
      field.waterAt(root) !== undefined
    )
      continue;
    if (
      !treelet &&
      dice(map.seed, id + ":cover") >= exposed(map.seed, root, context.snow)
    )
      continue;
    const form = roll(":variant" + String(k)) < 0.5 ? 0 : 1;
    const classId = treelet ? "shrub" : "grass";
    const params: Values = treelet
      ? {
          height: dune ? 0.87 : 0.71,
          radius: form ? 0.91 : 0.72,
          spread: 0.05,
          canes: 8,
          forks: 2,
          leaves: 7,
          width: 0.94,
          flowers: 0,
          berries: 0,
          leaf: dune ? 0x405732 : 0x305836,
          fresh: 0x89a55c,
        }
      : {
          height: dune ? (form ? 0.61 : 0.45) : form ? 0.39 : 0.29,
          radius: dune ? 0.1 : 0.29,
          // Tufts are planted as groups, not botanical specimen meshes.
          // A broader leaf preserves cover with fewer individual blades.
          blades: 34,
          fan: dune ? 1.07 : 0.84,
          width: dune ? 29 : 23,
          culms: form ? 1 : 0,
          grains: 3,
          dry: dune ? 0.4 : 0.11,
          green: dune ? 0x8c943f : 0x5d8335,
          young: dune ? 0xcbba66 : 0x9eb950,
        };
    const site: Site = {
      classId,
      seed:
        1 +
        Math.floor(
          dice(map.seed, JSON.stringify(["tuft", classId, form, dune])) *
            999999,
        ),
      params,
      yaw: phase,
    };
    yield { id, p: root, site, context };
  }
}

/** @param input - Same signed ownership as wilderness stock.
 * @param field - Terrain and land-use masks. @param crowns - Owner only.
 * @param blockers - Indexed building, right-of-way, pavement and yard leases.
 * @returns Denser, irregular internal belts on the residual land. These
 * replace no natural trees: the built core otherwise has no forest roots.
 * Reject leased ground before asking for any local context or geometry. */
function* groveSites(
  input: PageInput,
  field: LandSurface,
  crowns: boolean,
  blockers: (bounds: Bounds) => readonly string[],
) {
  const { map, bounds } = input;
  if (
    map.context?.region !== "russia" &&
    !map.features.some((f) => f.context?.region === "russia")
  )
    return;
  const area = crowns || input.crop ? bounds : expand(bounds, REACH);
  if (
    !map.features.some(
      (f) =>
        f.kind === "area" &&
        (f.role === "city" || f.role === "district") &&
        touches(boundsOf(f.points), area),
    )
  )
    return;
  // Smaller than the 8 m rural pitch. Min stem spacing = 1.80 m at the
  // largest jitter; repeated gaps and aligned rows are not an urban grove.
  const pitch = 5;
  for (let z = Math.floor(area.min.z / pitch); z * pitch < area.max.z; z++) {
    input.signal?.throwIfAborted();
    for (let x = Math.floor(area.min.x / pitch); x * pitch < area.max.x; x++) {
      const id = JSON.stringify(["plant", pitch, x, z]);
      const p = {
        x: pitch * (x + 0.18 + 0.64 * dice(map.seed, id + ":x")),
        z: pitch * (z + 0.18 + 0.64 * dice(map.seed, id + ":z")),
      };
      if (
        !inBounds(area, p) ||
        (input.crop && outside(p, input.crop) > REACH) ||
        blockers(expand(pointBounds(p), 2.6)).length
      )
        continue;
      const context = input.contextAt(p);
      if (context.region !== "russia") continue;
      const mask = field.landscape.survey(p);
      if (mask.forest <= 0 && context.plantCover === 0)
        continue;
      const weight = groveCover(map.seed, { ...p, ...mask }, context, "canopy");
      if (
        !weight ||
        dice(map.seed, id + ":occupied") >= 1.45 * weight ||
        field.waterAt(p) !== undefined
      )
        continue;
      let groundY;
      if (mask.relief) {
        const footprint = groveFootprint(p, 0.8);
        if (context.landUse === "industrial" || context.landUse === "service" ||
            input.landUseOverlap?.(footprint, ["industrial", "service"])) continue;
        groundY = groveTreeSeat(field, p, footprint);
        if (groundY === undefined) continue;
      }
      // Fit the mature cohort only where it has room to spread. Do not
      // move a root or clip branches according to the requested LOD.
      const belt = noise(map.seed ^ 5153, p.x, p.z, 31);
      const young =
        dice(map.seed, id + ":family") < 0.21 + 0.23 * belt ||
        blockers(expand(pointBounds(p), 6.5)).length > 0;
      const turn = dice(map.seed, id + ":azimuth");
      // Rotate by a random quarter-turn with small deviations to avoid
      // unnecessarily losing compact openings to a 45° envelope.
      const site: Site = {
        classId: "tree",
        params: young ? poplar : lime,
        ...(groundY === undefined ? {} : { groundY }),
        yaw:
          (Math.round(turn * 4) * Math.PI) / 2 +
          (turn * 4 - Math.round(turn * 4)) * 0.22,
        seed:
          1 +
          Math.floor(
            dice(map.seed, young ? "grove:poplar" : "grove:lime") * 999999,
          ),
      };
      yield { id, p, site, context };
    }
  }
}

/** @param input - Approved local terrain owner, land uses and exclusions.
 * @param field - Exact rendered water and support surface.
 * @param blockers - Reservations of buildings, paving and pinned objects.
 * @returns Bounded native sedges and brush only in dry parts of the
 * non-walking shoulder between two graded terraces. The page grid never
 * advances a shared random stream, and the same roots serve every LOD. */
function* riverShoulderSites(input:PageInput,field:LandSurface,
  blockers:(bounds:Bounds)=>readonly string[]) {
  const {map,bounds}=input;
  const claims=map.features.flatMap(f=>f.kind==="area" && f.role==="context" &&
    !f.id.startsWith("~auto:") && (f.context?.riverfront??0)>0 ? [boundsOf(f.points)] : [])
    .filter(b=>touches(b,bounds));
  if (!claims.length) return;
  const pitch=2.46;
  for(let z=Math.floor(bounds.min.z/pitch);z*pitch<bounds.max.z;z++){
    input.signal?.throwIfAborted();
    for(let x=Math.floor(bounds.min.x/pitch);x*pitch<bounds.max.x;x++){
      const id=JSON.stringify(["river-shoulder",x,z]);
      const pick=(k:string)=>dice(map.seed,id+":"+k);
      const p={x:pitch*(x+.19+.62*pick("x")),z:pitch*(z+.19+.62*pick("z"))};
      if (!inBounds(bounds,p) || !claims.some(b=>inBounds(b,p)) ||
        (input.crop && outside(p,input.crop)>1.35)) continue;
      const context=input.contextAt(p),m=field.landscape.survey(p);
      if ((m.riverfront??0)<.42 || m.fresh<16.75 || m.fresh>22.55 ||
        m.road<11 || field.waterAt(p)!==undefined) continue;
      const weight=riverShoulder(map.seed,{...p,...m},context);
      if (weight<.135 || pick("place")>weight*2.35) continue;
      const brush=m.fresh>20 && weight>.36 && pick("family")>.41;
      const reach=brush?1.2:.69, dry=groveFootprint(p,reach);
      if (input.landUseOverlap?.(dry,["industrial","service"]) ||
        blockers(expand(pointBounds(p),reach+.23)).length ||
        dry.some(q=>field.wetDistance(q)<16.2||field.wetDistance(q)>23.7||
          field.waterAt(q)!==undefined||riverShoulder(map.seed,{...q,...field.landscape.survey(q)},
            input.contextAt(q))<.055)) continue;
      if (field.works.some(w=>outside(p,w.bounds)<reach+.23)) continue;
      const heights=dry.map(q=>field.groundAt(q));
      const low=Math.min(...heights), high=Math.max(...heights);
      // The dry shoulder may lean slightly; retain the lower collar so
      // the stock never floats over an eroded edge or a fast slope break.
      if (high-low>(brush?.23:.15)) continue;
      const tall=pick("height")>.44;
      const site:Site=brush
        ? {classId:"shrub",params:{height:tall?.96:.63,radius:tall?.80:.64,depth:.79,lean:0,
          canes:9,forks:3,leaves:7,flowers:.03,berries:0,leaf:0x5f7748,fresh:0x82995a},
          seed:tall?877031:523771,yaw:pick("turn")*2*Math.PI,groundY:low+.003,accessClearance:1.2}
        : {classId:"grass",params:{height:tall?.69:.47,radius:tall?.38:.31,
          blades:tall?30:24,fan:1.04,width:25,culms:tall?3:2,grains:3,dry:.28,
          green:0x758848,young:0xabb265},
          seed:tall?474311:601341,yaw:pick("turn")*2*Math.PI,groundY:low+.008};
      yield {id,p,site,context};
    }
  }
}

/** @param input - Shared street and soil reservations.
 * @param field - Canonical terrain. @param crowns - Restrict distant views to owned canopy sites.
 * @param blockers - Index of the materialization-independent exclusions.
 * @returns Seeded candidates, not proof the selected provider will physically fit. */
export function* planting(
  input: PageInput,
  field: LandSurface,
  crowns: boolean,
  blockers = spatialIndex(
    input.reservations.map((r) => ({ bounds: r.bounds, value: r.id })),
  ),
) {
  const { map, bounds, signal } = input;
  yield* groveSites(input, field, crowns, blockers);
  if (!crowns) yield* riverShoulderSites(input,field,blockers);
  const urbanVerge =
    !crowns &&
    map.features.some(
      (f) =>
        f.role === "city" || f.role === "district" || f.role === "settlement",
    );
  for (const canopy of crowns ? [true] : [true, false]) {
    const pitch = canopy ? 8 : 6;
    const margin = canopy ? REACH : 8;
    const area = crowns ? bounds : expand(bounds, margin);
    for (let z = Math.floor(area.min.z / pitch); z * pitch < area.max.z; z++) {
      signal?.throwIfAborted();
      for (
        let x = Math.floor(area.min.x / pitch);
        x * pitch < area.max.x;
        x++
      ) {
        const id = JSON.stringify(["plant", pitch, x, z]);
        const p = {
          x: pitch * (x + 0.08 + 0.84 * dice(map.seed, id + ":x")),
          z: pitch * (z + 0.08 + 0.84 * dice(map.seed, id + ":z")),
        };
        // A cropped response is never followed recursively. Only a root
        // in this owner within the same canopy halo can contribute.
        // A tuft may grow across the owner's edge even when its parent
        // sampling cell is outside. Test individual child roots in volunteer.
        const foreign = input.crop && !inBounds(bounds, p);
        if (
          input.crop &&
          ((canopy && foreign) ||
            (!canopy && outside(p, bounds) > 1.4) ||
            outside(p, input.crop) > margin)
        )
          continue;
        const context = input.contextAt(p);
        const density = context.density ?? 0.63;
        if (!density && !context.plantCover) continue;
        const site = choose(p, map.seed, id, canopy, density, field, context);
        if (!site) {
          if (
            density &&
            urbanVerge &&
            !canopy &&
            (context.urbanDetail ?? 1) > 0
          )
            yield* volunteer(input, field, p, id, density, blockers);
          continue;
        }
        if ((crowns || input.crop) && !inBounds(bounds, p)) continue;
        if (
          (site.classId === "grass" || site.classId === "flower") &&
          dice(map.seed, id + ":snow") >= exposed(map.seed, p, context.snow)
        )
          continue;
        const clearance = reserve[site.classId];
        if (
          blockers(expand(pointBounds(p), clearance)).length ||
          field.works.some((w) => outside(p, w.bounds) < clearance)
        )
          continue;
        yield { id, p, site, context };
      }
    }
  }
}

/** @returns Half-open owned occurrences plus the owner addresses of actual
 * neighbouring overhangs. Neither visibility nor worker order selects seed. */
export async function populate(
  input: PageInput,
  field: LandSurface,
  access?: Approach,
) {
  const { map, bounds, signal } = input;
  const instances: Instance[] = [],
    issues: Issue[] = [],
    dependencies = new Map<string, Page>();
  const groveCrowns: GroveCrown[] | undefined = input.lod === 2 ? [] : undefined;
  const blockers = spatialIndex(
    input.reservations.map((r) => ({ bounds: r.bounds, value: r.id })),
  );
  const broken = new Set<string>();
  const authored = new Set(
    map.features.filter((f) => !f.id.startsWith("~auto:")).map((f) => f.role),
  );
  for (const { id, p, site, context } of planting(
    input,
    field,
    false,
    blockers,
  )) {
    if (
      broken.has(site.classId) ||
      access?.used(p, site.accessClearance ?? (site.classId === "tree" ? 1.2 : .84))
    )
      continue;
    const season =
      site.classId === "tree" ? treeSeasonContext(context) : undefined;
    const result = await input.resolve({
      id,
      classId: site.classId,
      seed: site.seed,
      ...(site.params ? { params: site.params } : {}),
      ...(site.classId === "tree" && site.params ? { reserveLods: true } : {}),
      // Pass only woodland climate and explicit leaf-off. Weather and
      // unrelated district axes must not split the other stock recipes.
      ...(context.warmth === undefined && !season
        ? {}
        : {
            context: {
              ...(context.warmth === undefined
                ? {}
                : { warmth: context.warmth }),
              ...season,
            },
          }),
      lod: input.lod,
      ...(signal ? { signal } : {}),
    });
    if (result.issue) {
      // An isolated replacement catalog need not supply spontaneous
      // meadow cover. Never excuse a missing requested stock or an
      // actually faulty provider as optional decoration.
      const requested =
        (site.classId === "tree" && authored.has("forest")) ||
        (site.classId === "grass" && authored.has("field"));
      if (requested || result.issue.code !== "unsupported")
        issues.push(result.issue);
      broken.add(site.classId);
      continue;
    }
    const asset = result.asset;
    const pose = placement(asset, p, site.groundY ?? field.groundAt(p), site.yaw);
    if (site.classId === "tree" && site.params) {
      const box = groveBounds(
        p,
        site.yaw,
        Math.max(Math.abs(asset.min.x), Math.abs(asset.max.x)),
        Math.max(Math.abs(asset.min.z), Math.abs(asset.max.z)),
      );
      if (
        blockers(box).length ||
        field.works.some((w) => touches(box, w.bounds))
      )
        continue;
    } else if (blockers(pose.bounds).length) continue;
    // The rural nursery, planted yards and single authored pins do not
    // create a native woodland-floor destination.
    if (groveCrowns && site.classId === "tree" && site.params) {
      groveCrowns.push({
        at: p, radius: Number(asset.params?.radius), trunk: asset.bearingRadius ?? 0,
      });
    }
    if (!inBounds(bounds, p)) {
      if (
        touches(bounds, pose.bounds) &&
        reaches(asset, pose.at, site.yaw, bounds)
      ) {
        const home = owner(p);
        dependencies.set(JSON.stringify([home.x, home.z]), home);
      }
      continue;
    }
    instances.push({
      id,
      classId: asset.classId,
      providerId: asset.providerId,
      at: pose.at,
      yaw: site.yaw,
      meshes: asset.meshes,
      params: asset.params,
      context,
    });
  }
  instances.push(...undergrowth(input, field, blockers, access, groveCrowns));
  return { instances, issues, dependencies: [...dependencies.values()] };
}
