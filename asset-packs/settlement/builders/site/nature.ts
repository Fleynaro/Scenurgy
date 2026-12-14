import { exposedBrush, narrowBrush } from "./brush";
import { seatBlade } from "./blade-seat";
import { bedMineral, type MineralBed } from "./mineral-bed";
import { fittedWinding } from "./fitted-winding";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import {
  residentTree,
  hillsideCrown,
  sideGrowth,
  shoulderLift,
  type CrownSector,
} from "@scenurgy/nature-pack/landscape";
import { grass, rock, shrub } from "@scenurgy/nature-pack/understory";
import type { PlantTier, SitePlant } from "./plant";
import { mix, noise, type SiteMaterial, type SitePoint, type Stock } from "./stream";

/** Input and output tints differ: Nature is linear RGBA and the survey
 * accepts packed sRGB swatches. Twelve bits of linear precision keep the
 * darkest channel within one sRGB step without a pow per vertex component. */
const channel = Uint8Array.from({ length: 4097 }, (_, i) => {
  const v = i / 4096;
  return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
});

/** @param medium - Measured semantic medium, not a guessed slot substring.
 * @returns The native appearance. The tiny crown of a tuft shares its
 * leaves' non-blocking contact behaviour rather than acquiring a wood post. */
function material(medium: string | undefined): SiteMaterial {
  if (medium === "stone" || medium === "wood") return medium;
  if (medium === "foliage" || medium === "root") return "leaf";
  throw Error("Unbound Nature surface in landscape");
}

/** @param s - Site-local planting frame at the exact terrain interface.
 * @param source - Geometry and the material declarations of the same walk.
 * @param id - Signed station namespace. @param radius - Reserved plan radius.
 * @param height - Metres above the root collar. @param thin - Grass optics.
 * @param indexed - Retain bounded shoot or full resident tree indices on capable sinks.
 * @param sector - Optional dry ground fan for the whole tree, including wood.
 * @param bed - Independent bearings for closed, disjoint Nature rock shells.
 * @param soil - Optional metric support for individual off-axis grass strips.
 * @returns False only if a proposed shrub fit was declined before emission.
 * Measure the actual shoot envelope, not a botanical design target. A tilted
 * canopy stays within its admission disc after any yaw, and a buried foot
 * remains below the station instead of floating above a sloped triangle.
 * All faces pass through the paged survey sink so paging and native contact
 * see the same transformed, fully addressed polygons as the renderer. */
export function transplant(
  s: Stock,
  source: {
    readonly batch: GeometryBatch;
    readonly media: ReadonlyMap<string, string>;
    readonly brush?: ReturnType<typeof exposedBrush>;
  },
  id: string,
  radius: number,
  height: number,
  thin = false,
  indexed?: "sprays" | "tree",
  sector?: CrownSector,
  bed?: MineralBed,
  soil?: (x: number, z: number) => number | undefined,
) {
  const { positions, normals, colors, indices: raw, surfaces } = source.batch;
  if (!colors) throw Error("Missing Nature pigment");
  let r2 = 0,
    top = 0;
  for (let i = 0; i < positions.length; i += 3) {
    r2 = Math.max(r2, Number(positions[i]) ** 2 + Number(positions[i + 2]) ** 2);
    top = Math.max(top, Number(positions[i + 1]));
  }
  if (!(r2 > 0 && top > 0)) throw Error("Empty Nature envelope");
  const sx = radius / Math.sqrt(r2),
    sy = height / top;
  const points: SitePoint[] = [],
    shading: SitePoint[] = [],
    tints: number[] = [];
  const rgb = (i: number) => Number(channel[Math.round(Number(colors[i]) * 4096)]);
  // The lift result is consumed immediately. Do not retain a temporary
  // derivative object per corner of every plume in a dense forest.
  const lift = shoulderLift,
    scratch = sector && { height: 0, xx: 0, yy: 0, zz: 0 };
  // Transform each indexed vertex once. The diagonal scale has a different
  // inverse for Y; use its inverse-transpose *before* the rigid yaw, otherwise
  // long grass and flattened outcrops acquire incorrect lighting.
  for (let i = 0, k = 0; i < positions.length; i += 3, k += 4) {
    const y0 = Number(positions[i + 1]) * sy;
    const pos = s.point([Number(positions[i]) * sx, y0, Number(positions[i + 2]) * sx]);
    const x = Number(normals[i]) / sx,
      y = Number(normals[i + 1]) / sy,
      z = Number(normals[i + 2]) / sx;
    if (sector) {
      const bend = lift(sector, pos[0] - s.origin[0], pos[2] - s.origin[2], y0, height, scratch);
      // For T=(x,Y(x,y,z),z), T^-T n subtracts the two horizontal
      // partials times n.y/Yy. Use the identical deformation for every
      // endpoint to keep joined bark, limbs and optical fans continuous.
      const dy = bend ? y / bend.yy : y,
        dx = s.cos * x + s.sin * z - (bend ? bend.xx * dy : 0),
        dz = s.cos * z - s.sin * x - (bend ? bend.zz * dy : 0);
      const n = bend ? Math.hypot(dx, dy, dz) : Math.hypot(x, y, z);
      // Front-face revalidation sees the same Float32 coordinates as the
      // resident stream, eliminating a second array pass and round-off flips.
      points.push([
        Math.fround(pos[0]),
        Math.fround(bend ? s.origin[1] + bend.height : pos[1]),
        Math.fround(pos[2]),
      ]);
      shading.push([Math.fround(dx / n), Math.fround(dy / n), Math.fround(dz / n)]);
    } else {
      const n = Math.hypot(x, y, z);
      points.push(pos);
      shading.push([(s.cos * x + s.sin * z) / n, y / n, (s.cos * z - s.sin * x) / n]);
    }
    tints.push((rgb(k) << 16) | (rgb(k + 1) << 8) | rgb(k + 2));
  }
  if (source.brush && !narrowBrush(source.brush, s.origin, points, shading, source)) return false;
  const indices = sector || source.brush ? fittedWinding(raw, points, shading) : raw;
  // A source vertex can be used in several named patches. One address
  // table per transplant (not a Map per patch) is enough: codes below the
  // current first code belong to an earlier patch and are never reused.
  // The count of first visits cannot exceed the source index count.
  const addresses = s.mesh.indexed && indexed ? new Uint32Array(points.length) : undefined;
  let next = 1;
  for (const surface of surfaces) {
    const { slot, firstIndex, indexCount } = surface;
    if (bed) {
      // The dimmer LOD omits the loose chip only AFTER measuring the
      // common radius. A boulder must not inflate when its chip disappears.
      if (!s.fine && slot !== "boulder") continue;
      bedMineral(bed, surface, raw, points, shading);
    }
    if (soil && thin && source.media.get(slot) === "foliage")
      seatBlade(surface, raw, points, soil, s.origin[1]);
    const part = id + slot + (thin ? ":blade" : "");
    const mat = material(source.media.get(slot));
    if (
      addresses &&
      s.mesh.indexed &&
      (indexed === "tree" || (indexed === "sprays" && mat === "leaf"))
    ) {
      // One feature is one page address. Keep local indices in first use
      // order, preserving the original triangle order for ray inspection.
      const first = next,
        ix: number[] = [],
        verts: SitePoint[] = [],
        smooth: SitePoint[] = [],
        swatches: number[] = [];
      for (let i = firstIndex; i < firstIndex + indexCount; ++i) {
        const key = Number(indices[i]);
        let code = addresses[key] ?? 0;
        if (code < first) {
          const v = points[key],
            n = shading[key];
          if (!v || !n) throw Error("Unbound Nature patch");
          code = next++;
          addresses[key] = code;
          verts.push(v);
          smooth.push(n);
          swatches.push(Number(tints[key]));
        }
        ix.push(code - first);
      }
      s.mesh.indexed(s.owner, part, mat, verts, smooth, swatches, ix);
      continue;
    }
    for (let i = firstIndex; i < firstIndex + indexCount; i += 3) {
      const a = Number(indices[i]),
        b = Number(indices[i + 1]),
        c = Number(indices[i + 2]);
      const p = points[a],
        q = points[b],
        r = points[c],
        u = shading[a],
        v = shading[b],
        w = shading[c];
      if (!p || !q || !r || !u || !v || !w) throw Error("Unbound Nature index");
      s.mesh.face(
        s.owner,
        part,
        mat,
        0,
        [p, q, r],
        [u, v, w],
        [Number(tints[a]), Number(tints[b]), Number(tints[c])],
      );
    }
  }
  return true;
}

/** @param seed - Unsigned station word. @returns Legal one-based growth
 * seed. Other variation lanes keep using all 32 bits, not its residue. */
const growthSeed = (seed: number) => 1 + (seed % 999999);

/** @param s - Survey frame. @param p - Admitted ecological habit.
 * @param tier - Inspection / resident / distant. @param id - Stable prefix.
 * @param clustered - Resolve compact shoots, solid lobes or perforated leaf fans.
 * @param rise - Effective local uplift in metres under this growth envelope.
 * @param sector - Directional pressure for the actual physical and optical branches.
 * @param soil - Optional dry grass contact in the same local metric frame.
 * The habit merely weights continuous axes. Every specimen gets independent
 * pigment, depth, asymmetric crown and leader variation, without selecting
 * a gallery preset or redrawing the distribution at a different LOD. */
export function naturePlant(
  s: Stock,
  p: SitePlant,
  tier: PlantTier,
  id: string,
  clustered: boolean | "plumes" = false,
  rise = 0,
  sector?: CrownSector,
  soil?: (x: number, z: number) => number | undefined,
) {
  const { form, radius, height } = p;
  const seed = growthSeed(p.seed),
    draw = (lane: number) => noise(p.seed, lane, 37);
  const level = ([1, 2, 3] as const)[tier];
  if (form === "tuft") {
    // A survey tuft spends its budget on broad, curled blades, not the
    // near-invisible individual grains of the inspector's mature inflorescence.
    const source = grass.resident(
      { seed, blades: 30, culms: 0, width: 21 + Math.floor(17 * draw(1)) },
      level,
    );
    transplant(s, source, id, radius, height, true, undefined, undefined, undefined, soil);
    return;
  }
  if (form === "shrub") {
    // Adapt the numerical growth controls before producing either tier;
    // both attach each surviving leaf to its actual retained stem.
    const brush = sector && exposedBrush(sector, radius, height);
    const base = {
      seed,
      canes: 3,
      forks: 0,
      leaves: 6,
      bladeLength: 250,
      width: 0.78,
      woodRadius: 20,
      flowers: 0,
      berries: 0,
      broken: 0,
    };
    // Decide before the first face is emitted. A non-viable projection
    // falls back atomically to the prior plant, not a thinner substitute.
    if (
      brush &&
      transplant(
        s,
        { ...shrub.resident({ ...base, ...brush.shape }, level), brush },
        id,
        radius,
        height,
      )
    )
      return;
    transplant(s, shrub.resident(base, level), id, radius, height);
    return;
  }
  // The same numeric branching grammar can carry a low pendant skirt,
  // an ascending fir, a broad retained crown or pale narrow woodland growth.
  const needle = form === "spruce" || form === "fir",
    pale = form === "birch";
  const step = (base: number, spread: number, lane: number) =>
    Math.round(100 * (base + spread * draw(lane))) / 100;
  const traits = (sector ? sideGrowth : hillsideCrown)(
    height,
    rise,
    step(needle ? 0.13 : pale ? 0.33 : 0.24, 0.12, 1),
    step(form === "spruce" ? 0.33 : 0.04, 0.1, 5),
    step(needle ? 0.07 : 0.46, 0.2, 6),
  );
  const source = residentTree(
    {
      seed,
      needle: needle ? 1 : 0,
      crownBase: traits.crownBase,
      peak: step(needle ? 0.08 : 0.39, 0.14, 2),
      leader: step(needle ? 0.91 : pale ? 0.78 : 0.51, 0.09, 3),
      upper: step(needle ? 0.88 : 0.27, 0.18, 4),
      droop: traits.droop,
      lift: traits.lift,
      irregularity: step(needle ? 0.15 : 0.24, 0.19, 7),
      depth: step(0.82, 0.19, 8),
      bark: pale ? 0xcfc9b6 : mix(0x43362a, 0x866442, draw(9)),
      foliage: needle ? mix(0x16392b, 0x325432, draw(10)) : mix(0x355422, 0x5b7b33, draw(10)),
      flush: needle ? mix(0x386649, 0x6c8547, draw(11)) : mix(0x729337, 0xa2af50, draw(11)),
    },
    tier,
    clustered,
  );
  // Resident wood has 18 source vertices on the stem (72 corners)
  // and four on each limb. Keep that indexing to pay for the open fans,
  // not coarser bark or a larger page. Inspection has a denser eight-sided
  // stem outside the 32-vertex patch envelope; index only its sprays.
  const index =
    clustered === "plumes" && tier === 1 ? "tree" : clustered && tier !== 2 ? "sprays" : undefined;
  transplant(s, source, id, radius * traits.width, traits.height, false, index, sector);
}

/** @param s - Outcrop frame. @param id - Signed station namespace.
 * @param key - Fracture seed. @param radius - Reserved disc in metres.
 * @param height - Exposed summit height. A low tier of the actual stone
 * reader preserves split planes and bedding without the inspector's dense
 * noise mesh. Only resident rock carries a detached spall.
 * @param bed - Optional measured burial on uncut dry ground. */
export function natureOutcrop(
  s: Stock,
  id: string,
  key: number,
  radius: number,
  height: number,
  bed?: MineralBed,
) {
  const source = rock.resident(
    { seed: growthSeed(key), rubble: s.fine || bed ? 1 : 0, scatter: 0.82 },
    3,
  );
  transplant(s, source, id, radius, height, false, undefined, undefined, bed);
}
