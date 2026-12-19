import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { cultivation, tilled } from "./cultivation";
import { edgeCover, verges } from "./meadow";
import { aggregate, aggregateTint } from "./aggregate";
import type { Bounds, ContextAt, Instance, ProjectedMesh, XYZ, XZ } from "../contracts";
import type { Knot, LandSurface } from "./fields";
import { fade, noise, outside, PITCH, STAGE } from "./fields";
import { waterColumn, WATER_MAX } from "./water";
import { snowCover } from "./season";
import { riparianDeposit } from "./riparian-deposit";
import { terracePigment } from "./riverfront";
import { riverShoulder, shoulderColour } from "./river-shoulder";
import { districtSward } from "./district-sward";
import { parkSward } from "./park-sward";
import { meadowInterior, meadowSward, type MeadowCover } from "./authored-meadow";
import type { ParkCover } from "../urban/amusement/ground-pockets";
import { flatHorizonGround, refineFlatHorizon } from "./horizon-ground";

/** Linear pigment, not lighting. Granite follows local steepness, while
 * variegated soil, flood sediment and the high snow line depend on the same
 * stable climate masks as foliage. No view direction or page-local noise. */
export function pigment(
  seed: number,
  p: Knot,
  slope: number,
  contextAt?: ContextAt,
  hasSeasonalSnow = false,
  pitch = PITCH,
  parkCover?: ParkCover,
  meadowCover?: MeadowCover,
): readonly number[] {
  const grain = noise(seed ^ 313, p.x, p.z, 10);
  const zone = noise(seed ^ 91, p.x, p.z, 42);
  const field = fade(p.field, 14),
    woodland = fade(p.forest, 14);
  const bed = fade(p.wet - 1, 5);
  const cliff = 1 - fade(slope - 0.38, 0.67);
  const lawn = 1 - 0.46 * woodland;
  const soil = [
    0.143 + 0.067 * field + 0.039 * zone,
    0.219 + 0.02 * field + 0.025 * zone,
    0.064 + 0.016 * zone,
  ];
  // A contemporary block has mineral hardscape between buildings, not an
  // uninterrupted lawn. Earthier settlement yards and old streets blend
  // independently of the water, frost and vegetation masks.
  const town = Math.max(p.urbanity, fade(p.settlement, 12));
  const edge = Math.min(p.urban, p.settlement);
  const margin = edge > -13 && edge < 90;
  const context =
    town || hasSeasonalSnow || p.field < 0 || margin || p.y > 80
      ? contextAt?.(p)
      : undefined;
  // Eroded upper reaches lose their turf before the first snowfields.
  // The high-altitude cap responds to the regional climate independently
  // from explicit seasonal snow, which can still reach the valley floor.
  const frost = 116 + 46 * (context?.warmth ?? 0.5);
  const alpineSnow = fade(frost - p.y + 9 * zone, 25) * (1 - 0.82 * cliff);
  const bedrock = Math.max(cliff, 0.87 * (1 - fade(p.y - 50 - 7 * zone, 44)));
  // Material only. Never flatten terrain, replace a water surface or
  // allocate a separate tile mesh for a crop or for each planting row.
  const farm = cultivation(seed, p, p, context?.cultivation);
  const harvest = farm ? farm.mix * fade(slope - 0.115, 0.15) : 0;
  // Seasonal coverage applies just as much to unoccupied borders as to a
  // town. Use a stable absolute footprint, with grass showing through a
  // lighter dusting; damp or exposed banks keep less snow than dry land.
  const seasonal = snowCover(
    context?.snow ?? 0,
    0.43 + 0.15 * zone + 0.18 * cliff,
  );
  const dryCover = seasonal * (1 - fade(p.wet, 4)) * (1 - 0.33 * cliff);
  const modern = context?.era === "medieval" ? 0 : 1;
  const urban = p.urbanity * modern;
  const verge = town ? verges(seed, p, context) : 0;
  const hedge = margin ? edgeCover(seed, p, context) * 0.75 : 0;
  const aggregate = [
    0.27 + 0.036 * zone,
    0.258 + 0.033 * zone,
    0.235 + 0.031 * zone,
  ];
  const clay = [
    0.235 + 0.036 * grain,
    0.171 + 0.028 * grain,
    0.101 + 0.017 * grain,
  ];
  const sediment = [0.32, 0.257, 0.165],
    granite = [0.24, 0.226, 0.209],
    ice = [0.76, 0.82, 0.84];
  // Absolute coordinates keep both sides of a page on the same tide mark.
  // Dry quartz is warmer and brighter than saturated strand; both still
  // borrow the terrain's mipmapped sediment grain instead of a decal.
  const sand =
    p.sea < 36 ? fade(p.sea - 23 + 3 * zone, 9) * fade(p.sea - p.wet, 11) : 0;
  const dry = 1 - fade(p.wet - 0.8 + grain, 5.2);
  const quartz = [0.42 + dry * 0.44, 0.31 + dry * 0.42, 0.155 + dry * 0.33];
  // A sheltered channel supports marsh growth above its narrow
  // wet sediment line. Exposed rocky capes keep mineral colour down
  // to the tide line. The same fractions gate complete beach stations.
  const shale = [
    0.163 + 0.037 * zone,
    0.152 + 0.034 * zone,
    0.135 + 0.031 * zone,
  ];
  const reeds = [
    0.101 + 0.034 * zone,
    0.184 + 0.037 * zone,
    0.069 + 0.026 * zone,
  ];
  // Particle size changes quickly at the edge of a beach pocket. Blend
  // all three fractions continuously, but avoid beige-stained green at
  // the entire mouth of a shelter.
  const strand = (p.bankProfile?.rock ?? 0) + (p.bankProfile?.marsh ?? 0);
  const contact = strand > 0 ? (1 - fade(strand - 0.11, 0.58)) / strand : 0;
  const rock = (p.bankProfile?.rock ?? 0) * contact;
  const marsh = (p.bankProfile?.marsh ?? 0) * contact;
  // The scale here is one to three physical terrain cells, not subpixel
  // grain. Mineral seams strike across the tilted rock instead of tracing
  // the authored polygon. They do not encode a light direction or shadow.
  const vein =
    rock > 0
      ? Math.abs(noise(seed ^ 1801, p.x + p.z * 0.45, 1.3 * p.z + 2.5 * p.y, 8))
      : 0;
  const mineral = (0.56 + 0.44 * dry) * (0.64 + 0.94 * vein + 0.24 * grain);
  // Consult the local region only on literal freshwater margins otherwise
  // outside every context-sensitive mask. Do not feed this new lookup to
  // the existing farmland, season, or town pigment on ordinary terrain.
  const deposit = p.literalMargin
    ? riparianDeposit(seed, p, context ?? contextAt?.(p), zone, grain)
    : undefined;
  const riverfront = p.riverfront ? terracePigment(p.fresh, p.riverfront) : undefined;
  const succession = riverfront ? riverShoulder(seed,p,context??contextAt?.(p)) : 0;
  const shoulder = succession > 0 ? shoulderColour(seed,p,succession) : undefined;
  const district = districtSward(seed, p, slope, context);
  const fieldCover = meadowCover?.at(p, context);
  const meadow = fieldCover ? meadowSward(seed, p, slope, context, fieldCover) : undefined;
  const plantedGround = parkCover?.at(p);
  const park = plantedGround && parkSward(seed,p,slope,context,plantedGround);
  return soil.map((base, i) => {
    const topsoil =
      (farm && harvest
        ? base * lawn * (1 - harvest) + tilled(farm, i, pitch) * harvest
        : base * lawn) *
        (1 - town) +
      Number(clay[i]) * (town - urban) +
      Number(aggregate[i]) * urban;
    const sod = [0.116, 0.212, 0.078];
    const planted =
      topsoil * (1 - verge) + Number(sod[i]) * verge * (1 + 0.18 * zone);
    // Connect the threshold of a tended lawn to the coarser scrub in
    // the outskirts, even beyond the last page with individual grasses.
    const marginSoil =
      planted * (1 - hedge) +
      Number([0.085, 0.174, 0.052][i]) * hedge * (1 + 0.24 * zone);
    // This modulates the actual native land backplate, not the existing
    // grass, plot finish or physical solvers. Snow, bank and rock stay last.
    const sward = district
      ? marginSoil + (Number(district.rgb[i]) - marginSoil) * district.blend
      : marginSoil;
    const open = meadow ? sward + (Number(meadow.rgb[i]) - sward) * meadow.mix : sward;
    const tended = park ? open + (Number(park.rgb[i]) - open) * park.mix : open;
    const loam = tended * (1 - bed) + Number(sediment[i]) * bed;
    const stone =
      loam * (1 - bedrock) + Number(granite[i]) * bedrock * (1 + 0.21 * zone);
    const snow = Math.max(alpineSnow, dryCover);
    const terrace = riverfront
      ? stone + (Number(riverfront.rgb[i]) - stone) * riverfront.mix
      : stone;
    const finish = shoulder ? terrace + (Number(shoulder.rgb[i])-terrace)*shoulder.mix : terrace;
    const bankFinish = deposit
      ? finish + (Number(deposit.rgb[i]) - finish) * deposit.weight
      : finish;
    const land = (1 - snow) * bankFinish + snow * Number(ice[i]);
    const beach = Number(quartz[i]) * (1 + 0.04 * zone);
    const bankColour =
      beach * (1 - rock - marsh) +
      rock * Number(shale[i]) * mineral +
      marsh * (Number(sediment[i]) * (1 - dry) * 0.73 + Number(reeds[i]) * dry);
    return (
      (land * (1 - sand * (1 - dryCover)) +
        sand * (1 - dryCover) * bankColour) *
      (1 + (0.15 - 0.03 * sand) * grain)
    );
  });
}

/** Share the complete soil sample at the physical zipper: normals, pigments,
 * and UV phase have to meet, not just heights. The halo is analytic across
 * page borders, so the answer is independent of terrain streaming order. */
export function soilSample(
  surface: LandSurface,
  s: Knot,
  contextAt?: ContextAt,
  pitch = PITCH,
  parkCover?: ParkCover,
  meadowCover?: MeadowCover,
) {
  const dx =
    (surface.knot(s.x + pitch, s.z).y - surface.knot(s.x - pitch, s.z).y) /
    (2 * pitch);
  const dz =
    (surface.knot(s.x, s.z + pitch).y - surface.knot(s.x, s.z - pitch).y) /
    (2 * pitch);
  const slope = Math.hypot(dx, dz),
    len = Math.sqrt(1 + slope * slope);
  const rgb = pigment(
    surface.landscape.seed,
    s,
    slope,
    contextAt,
    surface.landscape.hasSeasonalSnow,
    pitch,
    parkCover,
    meadowCover,
  );
  return {
    nx: -dx / len,
    ny: 1 / len,
    nz: -dz / len,
    r: Number(rgb[0]),
    g: Number(rgb[1]),
    b: Number(rgb[2]),
  };
}

/** 128m = exactly 32 texture periods. Keep coordinates page-local at huge
 * world offsets while carrying identical height warp across the boundary. */
export function soilUV(target: number[], min: XZ, s: XYZ) {
  target.push((s.x - min.x + 0.14 * s.y) / 4, (s.z - min.z + 0.21 * s.y) / 4);
}

/** A page-local welded water sheet, clipped against each emitted soil face
 * independently. Both sides of every wet edge interpolate from the *wet*
 * endpoint. Reversed traversal therefore gives the identical station, even
 * on negative pages. Co-incident shore endpoints do not create zero faces. */
class Water {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly marine: number[] = [];
  private readonly basin: number[] = [];
  private readonly weld = new Map<string, number>();
  private readonly colors: number[] = [];
  private readonly painted = new Set<number>();
  constructor(
    private readonly origin: XZ,
    private readonly field: LandSurface,
    private readonly normalY: (p: Knot) => number,
    private readonly opening?: Bounds,
  ) {}

  /** @param coastal - This clipped face uses coastal optics.
   * @param p - Wet endpoint. @param q - Bank endpoint, if clipped.
   * @param t - Edge fraction measured from p. @returns One welded index. */
  private vertex(coastal: boolean, p: Knot, q = p, t = 0): number {
    const x = p.x + t * (q.x - p.x),
      z = p.z + t * (q.z - p.z);
    const u = Math.fround(x - this.origin.x),
      v = Math.fround(z - this.origin.z);
    const key = String(u) + ":" + String(v);
    let id = this.weld.get(key);
    if (id === undefined) {
      id = this.positions.length / 3;
      this.weld.set(key, id);
      this.positions.push(u, STAGE, v);
      this.normals.push(0, 1, 0);
    }
    if (coastal && !this.painted.has(id)) {
      this.painted.add(id);
      waterColumn(this.colors, this.field, p, q, t, this.normalY, this.opening, 4 * id);
    }
    return id;
  }

  /** Intersect the upward CCW face with the open, below-water half space. */
  face(a: Knot, b: Knot, c: Knot): void {
    if (a.y >= STAGE && b.y >= STAGE && c.y >= STAGE) return;
    // Physical seawater and genuine coastal basins select the old coastal
    // stock. Another group sharing the packet's wet sheet cannot take it.
    const ocean = (p: Knot) => p.y < STAGE && (p.sea <= 0 || p.coastalFresh);
    const coastal = !!(ocean(a) || ocean(b) || ocean(c));
    const indices = coastal ? this.marine : this.basin;
    const ring: number[] = [];
    let last = c;
    for (const p of [a, b, c]) {
      if (p.y < STAGE !== last.y < STAGE) {
        const wet = p.y < STAGE ? p : last,
          dry = wet === p ? last : p;
        const t = (STAGE - wet.y) / (dry.y - wet.y);
        ring.push(this.vertex(coastal, wet, dry, t));
      }
      if (p.y < STAGE) ring.push(this.vertex(coastal, p));
      last = p;
    }
    const first = Number(ring[0]);
    for (let i = 2; i < ring.length; i++) {
      const u = Number(ring[i - 1]),
        v = Number(ring[i]);
      if (u !== first && v !== first && u !== v) indices.push(first, u, v);
    }
  }

  /** @returns Optical groups over the original sheet, if any. A mixed
   * owner transfers one shared position and normal allocation.
   * The original triangles appear exactly once, with the same winding. */
  finish(): GalleryMesh[] {
    if (!this.marine.length && !this.basin.length) return [];
    const positions = new Float32Array(this.positions), normals = new Float32Array(this.normals);
    const complete: GalleryMesh[] = [];
    if (this.marine.length) {
      // Unreferenced inland slots still have to be finite for wire admission.
      const colors = new Float32Array((positions.length / 3) * 4);
      for (let i = 0; i < this.colors.length; i++) colors[i] = this.colors[i] ?? 0;
      complete.push({
        part: "water", material: "marine-water", color: [1, 1, 1],
        colors, roughness: 0.22, opacity: WATER_MAX, positions, normals,
        indices: new Uint16Array(this.marine),
      });
    }
    if (this.basin.length) complete.push({
      part: "water", material: "basin-water", color: [0.085, 0.393, 0.48],
      roughness: 0.19, clearFinish: 0.72, opacity: 0.86, positions, normals,
      indices: new Uint16Array(this.basin),
    });
    return complete;
  }
}

/** Build on the absolute lattice. Page-local positions remain in 0..128m
 * even a million metres from the origin. A prepared excavation removes whole
 * cells aligned to the external collar, never a second hidden intact lid.
 * @param cut - Test expressed at the cell centre, not its shared vertices. */
export function surfaceMeshes(
  bounds: Bounds,
  surface: LandSurface,
  cut: (x: number, z: number) => boolean,
  signal?: AbortSignal,
  contextAt?: ContextAt,
  /** Distant pages keep the same normals, macro pigments and shoreline.
   * Do not allocate a unique grain atlas for every subpixel patch. */
  distant = false,
  /** Omit the entire populated square when making a coarse apron. */
  opening?: Bounds,
  parkCover?: ParkCover,
  meadowCover?: MeadowCover,
): Instance[] {
  const { min, max } = bounds;
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const uv: number[] = [];
  const vertices = new Map<Knot, number>();
  // Every clipped water face is emitted immediately after its ground
  // triangle. Reuse those normals rather than probing extra terrain knots.
  const water = new Water(
    min,
    surface,
    (p) => {
      const i = vertices.get(p);
      if (i === undefined) throw Error("Water before terrain sample");
      return Number(normals[3 * i + 1]);
    },
    opening,
  );
  const stride = 16 * PITCH;
  const vertex = (s: Knot): number => {
    const old = vertices.get(s);
    if (old !== undefined) return old;
    const id = positions.length / 3;
    vertices.set(s, id);
    // Use the coarse lattice for outer normals too, rather than evaluating
    // four unused high-resolution neighbours at every unshared point.
    const outer =
      opening &&
      (s.x < opening.min.x ||
        s.x > opening.max.x ||
        s.z < opening.min.z ||
        s.z > opening.max.z);
    const v = soilSample(surface, s, contextAt, outer ? stride : PITCH, parkCover, meadowCover);
    positions.push(s.x - min.x, s.y, s.z - min.z);
    normals.push(v.nx, v.ny, v.nz);
    if (!distant) soilUV(uv, min, s);
    colors.push(v.r, v.g, v.b, 1);
    return id;
  };
  // A flat, dry, uninterrupted grade admits a fan over the same outer
  // zipper. Keeping all perimeter samples means the neighbouring page
  // needs no knowledge of this simplification, even at a diagonal seam.
  const level = surface.knot(min.x, min.z).y;
  let compact = distant && !opening && level > STAGE;
  for (let z = min.z; compact && z <= max.z; z += PITCH)
    for (let x = min.x; x <= max.x; x += PITCH)
      if (surface.knot(x, z).y !== level) {
        compact = false;
        break;
      }
  const parkGrid = compact && parkCover?.meets(bounds);
  const meadowGrid = compact && !parkGrid &&
    meadowInterior(bounds, (x, z) => surface.knot(x, z), contextAt, meadowCover);
  if (opening) {
    // The 64 m grid is tied to the absolute landscape, not the view. Only
    // cells bordering the inner window need a zipper. Their finer vertices
    // must also split the water sheet, otherwise a shared bank can leak.
    const emit = (a: Knot, b: Knot, c: Knot) => {
      indices.push(vertex(a), vertex(b), vertex(c));
      water.face(a, b, c);
    };
    // Preserve the low-frequency crop pattern in a single apron mesh
    // instead of averaging every distant holding into 64 m triangles.
    // The finest optional ring extends only six coarse cells; even a
    // 39x39-page apron of fields remains well below 16-bit indices.
    const rates = new Map<Knot, number>();
    const rate = (p: Knot) => {
      const crop = p.field < 0 && p.wet >= 48 ? contextAt : undefined;
      if (!crop && !surface.inlandApronDetail && !parkCover) return 1;
      const old = rates.get(p);
      if (old !== undefined) return old;
      // A signed apron vertex gives each adjacent cell the same refinement
      // command; no owner-local colour seam or one-sided edge split.
      const parkNear=parkCover?.meets({min:{x:p.x-stride,z:p.z-stride},max:{x:p.x+stride,z:p.z+stride}});
      const n = parkNear ? 4 : surface.inlandApronDetail?.(p) ? 4 : crop?.(p).cultivation
        ? outside(p, opening) <= 6 * stride
          ? 4
          : 2
        : 1;
      rates.set(p, n);
      return n;
    };
    for (let z = min.z; z < max.z; z += stride) {
      signal?.throwIfAborted();
      const innerZ = z >= opening.min.z && z < opening.max.z;
      for (let x = min.x; x < max.x; x += stride) {
        const innerX = x >= opening.min.x && x < opening.max.x;
        if (innerX && innerZ) continue;
        const west = innerZ && x === opening.max.x,
          east = innerZ && x + stride === opening.min.x,
          south = innerX && z === opening.max.z,
          north = innerX && z + stride === opening.min.z;
        const a = surface.knot(x, z),
          b = surface.knot(x, z + stride),
          c = surface.knot(x + stride, z),
          d = surface.knot(x + stride, z + stride);
        const ra = rate(a),
          rb = rate(b),
          rc = rate(c),
          rd = rate(d);
        const regular = ra === rb && ra === rc && ra === rd;
        if (regular && ra > 1 && !(west || east || south || north)) {
          const delta = stride / ra;
          for (let i = 0; i < ra; i++)
            for (let j = 0; j < ra; j++) {
              const px = x + i * delta,
                pz = z + j * delta;
              const w = surface.knot(px, pz),
                n = surface.knot(px, pz + delta),
                e = surface.knot(px + delta, pz + delta),
                s = surface.knot(px + delta, pz);
              emit(w, n, s);
              emit(s, n, e);
            }
          continue;
        }
        if (regular && !(west || east || south || north)) {
          emit(a, b, c);
          emit(c, b, d);
          continue;
        }
        const center = surface.knot(x + stride / 2, z + stride / 2);
        const fan = (from: Knot, to: Knot, split: boolean) => {
          // The two cells of a shared edge see the same endpoint
          // rates, including at opposite sides of a diagonal boundary.
          const n = split ? stride / PITCH : Math.max(rate(from), rate(to));
          let current = from;
          for (let i = 1; i <= n; i++) {
            const next = surface.knot(
              from.x + ((to.x - from.x) * i) / n,
              from.z + ((to.z - from.z) * i) / n,
            );
            emit(center, current, next);
            current = next;
          }
        };
        fan(a, b, west);
        fan(b, d, north);
        fan(d, c, east);
        fan(c, a, south);
      }
    }
  } else if (compact && (parkGrid || meadowGrid ||
    refineFlatHorizon(bounds, surface, contextAt, s => soilSample(surface, s, contextAt)))) {
    // Better albedo interpolation only. The compact survey has already
    // proved a dry, constant-height page, so no shoreline belongs here.
    flatHorizonGround(bounds, surface, (a, b, c) => indices.push(vertex(a), vertex(b), vertex(c)),
      parkGrid ? 2 * PITCH : meadowGrid ? 4 * PITCH : undefined);
  } else if (compact) {
    const center = vertex(
      surface.knot((min.x + max.x) / 2, (min.z + max.z) / 2),
    );
    for (let i = 0; i < max.x - min.x; i += PITCH) {
      const fan = (x: number, z: number, dx: number, dz: number) => {
        indices.push(
          center,
          vertex(surface.knot(x, z)),
          vertex(surface.knot(x + dx, z + dz)),
        );
      };
      fan(min.x, min.z + i, 0, PITCH);
      fan(min.x + i, max.z, PITCH, 0);
      fan(max.x, max.z - i, 0, -PITCH);
      fan(max.x - i, min.z, -PITCH, 0);
    }
  } else
    for (let z = min.z; z < max.z; z += PITCH) {
      signal?.throwIfAborted();
      for (let x = min.x; x < max.x; x += PITCH) {
        if (cut(x + PITCH / 2, z + PITCH / 2)) continue;
        const a = surface.knot(x, z),
          b = surface.knot(x, z + PITCH);
        const c = surface.knot(x + PITCH, z),
          d = surface.knot(x + PITCH, z + PITCH);
        indices.push(
          vertex(a),
          vertex(b),
          vertex(c),
          vertex(c),
          vertex(b),
          vertex(d),
        );
        water.face(a, b, c);
        water.face(c, b, d);
      }
    }
  const occurrence = (classId: string, ...meshes: ProjectedMesh[]): Instance => ({
    id: JSON.stringify(["surface", classId, min.x, min.z]),
    classId,
    providerId: "generation:relief",
    at: { ...min, y: 0 },
    yaw: 0,
    meshes,
  });
  const result: Instance[] = [];
  if (indices.length)
    result.push(
      occurrence("terrain", {
        part: "terrain",
        material: "soil",
        ...(!distant && { surfaceMap: aggregate("soil", uv), groundProfile: "soil" as const }),
        // Dropping the stock entirely would brighten the entire survey
        // by a visible square at the native page boundary, even on flat land.
        color: distant ? aggregateTint("soil") : [1, 1, 1],
        roughness: 0.94,
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        colors: new Float32Array(colors),
        indices: new Uint16Array(indices),
      }),
    );
  const lake = water.finish();
  if (lake.length) result.push(occurrence("water", ...lake));
  return result;
}
