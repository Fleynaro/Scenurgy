import type { RearSward } from "./retained-foundation";
import type { GallerySurfaceMap } from "@scenurgy/asset-sdk";
import type { Instance, Lod } from "../contracts";
import { dice } from "../core";
import type { Parcel } from "./frontage";
import { level } from "./terrace";
import { foliageMap } from "../core/foliage";
import { gardenTiles } from "./yard";
import { courtPlanting } from "./court-planting";
import { footingLayout, residentialBeds } from "./parcel-ground";

// Each page owns its bytes; a transferred packet must never detach this master.
let master: Uint8Array | undefined;

/** @param uv - Metre-frequency lawn texture coordinates.
 * @returns Tiled pigment at three scales: broad patch health, the mowing
 * grain and fine grass streaks. No light or shadows are painted in. */
export function lawnMap(uv: number[]): GallerySurfaceMap {
  const n = 128;
  if (!master) {
    master = new Uint8Array(n * n * 4);
    let state = 679;
    for (let i = 0; i < n * n; i++) {
      const x = i % n,
        z = Math.floor(i / n);
      const u = (x * Math.PI * 2) / n,
        v = (z * Math.PI * 2) / n;
      const patch =
        Math.sin(2 * v + Math.cos(3 * u)) +
        Math.sin(3 * u + Math.sin(5 * v + u)) +
        0.7 * Math.sin(11 * u + 4 * v);
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const fleck = state / 4294967296;
      // Bound every component below 256; wrapped sRGB bytes otherwise
      // create tiny saturated flecks in high patches at grazed views.
      const value = 188 + 6 * patch + 28 * fleck + 4 * Math.sin(v * 9 + Math.cos(4 * u));
      master.set([value + 3 * patch, value + 5, value - 9 * fleck, 255], i * 4);
    }
  }
  return {
    width: n,
    height: n,
    rgba: master.slice(),
    uv: new Float32Array(uv),
    repeatV: true,
    grain: 0.7,
  };
}

type Tint = readonly [number, number, number];

/** @param lot - The approved garden or private frontage, including its climate.
 * @param paving - Already admitted native pad, not another free soil query.
 * @param seed - Drawing seed. @param lod - Representation only.
 * @returns One non-colliding grass occurrence, or no physical draw on Far
 * or snow-covered plots. Avoid putting leaf triangles on public-paving:
 * AutoSim uses that class as drivable support. Keep this layer independent. */
export function gardenGrass(
  lot: Parcel,
  paving: Instance,
  seed: number,
  lod: Lod,
  rearGrade?: RearSward,
  exclusion?: (x:number,z:number,radius:number)=>boolean,
): Instance | undefined {
  const p = paving.params;
  if (p?.layout === "play" || p?.layout === "square") return courtPlanting(lot, paving, seed, lod);
  if (lod !== 2 && (p?.layout === footingLayout || p?.layout === "slab-court")) {
    const beds = residentialBeds(p);
    return beds.length ? courtPlanting(lot, paving, seed, lod, beds, undefined, undefined, exclusion) : undefined;
  }
  const detail = lot.context.urbanDetail ?? 1;
  const snow = lot.context.snow ?? 0;
  if (lod === 2 || !detail || snow >= 1 || p?.layout !== "garden-home") return;
  const width = Number(p.width),
    depth = Number(p.depth),
    garden = Number(p.garden),
    drive = Number(p.drive),
    apron = Number(p.apron);
  const rise = Number(p.rise);
  const warm = (lot.context.warmth ?? 0.5) > 0.62;
  const pad = (x: number, z: number) => {
    const natural = rearGrade?.height(x,z);
    return natural !== undefined && Number.isFinite(natural)
      ? natural : lot.bench ? level(lot.bench, x, z + apron / 2) - paving.at.y : rise;
  };
  const layer = lod === 0 ? 1 : 0.29;
  // The grassy drainage strip is visible from the low walking camera.
  // Keep its generated occurrence and the original probability stream;
  // replace the edge-on cutout only in bare, modern RU garden margins.
  const sedges = lot.context.region === "russia" && !lot.context.winter && !snow &&
    (lot.context.era === undefined || lot.context.era === "modern");
  // A clipped, stratified set of clusters, not a mesh per blade or texel.
  // The three clipped strips on each side and back garden all share one
  // local vertex domain, bounded below the 16-bit index ceiling.
  const xyz: number[] = [],
    normals: number[] = [],
    tex: number[] = [],
    rgb: number[] = [],
    indices: number[] = [];
  const vertex = (
    x: number,
    y: number,
    z: number,
    nx: number,
    nz: number,
    tint: Tint,
    v: number,
    u = 0.5 + 0.4 * Math.sin(0.63 * x + 0.3 * z),
    w = 0.125 + 0.076 * Math.sin(y * 6.35),
  ) => {
    const index = xyz.length / 3;
    xyz.push(x, y, z);
    tex.push(u, w);
    const k = 1 / Math.hypot(nx, 1, nz);
    normals.push(nx * k, k, nz * k);
    rgb.push(tint[0] * v, tint[1] * v, tint[2] * v, 1);
    return index;
  };
  // A plant's light response belongs to the tuft, not the arbitrary
  // facing of its cutout. With ordinary two-sided lighting, back-facing
  // tufts invert an upward normal and turn black. Reuse the same four
  // vertices and normals, and admit the opposite winding explicitly.
  const leaf = (a: number) => {
    indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3, a + 2, a + 1, a, a + 3, a + 1, a + 2);
  };
  const key = dice(seed, lot.id + ":garden") * 6.28;
  const hedge = dice(seed, lot.id + ":hedge") < 0.79 * detail;
  const grass: Tint = warm ? [0.125, 0.224, 0.035] : [0.089, 0.204, 0.038];
  const glint: Tint = warm ? [0.27, 0.32, 0.063] : [0.176, 0.276, 0.055];
  const edge: Tint = warm ? [0.053, 0.106, 0.015] : [0.031, 0.084, 0.018];
  const rear = depth / 2 - apron - garden - (lot.depth - 2 * garden + 1);
  const plots = gardenTiles(width, depth, apron, garden, drive, 0, p.isolatedWalk === true,
    p.gardenEnd === 1 || p.gardenEnd === -1 ? p.gardenEnd : undefined);
  let clusters = 0,
    borders = 0;
  for (const [index, strip] of plots.entries()) {
    if (strip.finish !== "lawn" && strip.finish !== "swale") continue;
    const wild = strip.finish === "swale";
    const x0 = strip.x - strip.width / 2 + 0.16,
      x1 = strip.x + strip.width / 2 - 0.16;
    const z0 = strip.z - strip.depth / 2 + 0.16;
    // The rear turf strip extends below the house slab. Exclude the slab
    // plus its eave. Side-passage planting is reserved for the owner.
    const back = strip.z < 0 && strip.width === width;
    const z1 = (back ? rear - 0.8 : strip.z + strip.depth / 2) - 0.16;
    if (x1 <= x0 || z1 <= z0) continue;
    // Smaller mowing interval in front yards; meadow texture in a planted
    // swale and against the strip behind a garage. The same address seeds
    // each patch on every render tier and after a backwards approach.
    let state = dice(seed, lot.id + ":sward:" + String(index)) * 4294967295 || 1;
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const count = Math.min(
      wild ? 195 : back ? 135 : 113,
      Math.ceil((x1 - x0) * (z1 - z0) * (wild ? 6.5 : 1.46)),
    );
    // A Portland-style narrow rain garden is an occasional drift of
    // sedges within the surveyed green strip, not another roadside prop.
    // Reallocate existing fans so the packet and draw budgets stay fixed.
    // Never use the narrow return between a driveway and the side boundary.
    const plantedBand =
      wild &&
      snow < 0.55 &&
      x1 - x0 > 4.2 &&
      z1 - z0 > 0.76 &&
      dice(seed, lot.corridor + ":rain") * 0.43 +
        dice(seed, lot.id + ":drain:" + String(index)) * 0.57 <
        0.62;
    const drift = plantedBand ? Math.min(2.8, 0.32 * (x1 - x0 - 2.3)) : 0;
    const focus = plantedBand
      ? x0 +
        1.15 +
        drift +
        (x1 - x0 - 2.3 - 2 * drift) * dice(seed, lot.id + ":sedge:" + String(index))
      : 0;
    const sedge: Tint = warm ? [0.32, 0.28, 0.072] : [0.106, 0.22, 0.115];
    for (let k = 0; k < count; k++) {
      const a0 = random(),
        zeta = random();
      const bushel = random(),
        length = random(),
        direction = random(),
        colour = random();
      // Preserve the original LOD/budget roll even when a fan joins a drift.
      const u0 = x0 + (x1 - x0) * a0,
        v0 = z0 + (z1 - z0) * zeta;
      const patch =
        0.5 +
        0.25 * Math.sin(u0 * 1.63 + v0 * 0.67 + key) +
        0.25 * Math.sin(v0 * 3.4 + u0 * 0.7 - key);
      if (bushel > detail * (1 - snow) * layer * (0.45 + 0.85 * patch)) continue;
      const bank = plantedBand && k % 2 === 0;
      const band = bank ? 1 - Math.abs(a0 * 2 - 1) : 0;
      const x = bank ? focus + drift * (2 * a0 - 1) : u0;
      const z = bank
        ? z0 + (z1 - z0) * (0.5 + 0.3 * (zeta - 0.5) + 0.18 * Math.sin(x * 2.3 + key))
        : v0;
      if (rearGrade?.blocked(x,z)||exclusion?.(x,z,bank ? .25 : .146)) continue;
      const h = bank
        ? (0.19 + 0.16 * length + 0.15 * band) * (1 - 0.53 * snow)
        : (wild ? 0.12 + 0.21 * length : back ? 0.08 + 0.15 * length : 0.052 + 0.094 * length) *
          (0.61 + 0.75 * patch);
      const tint = bank && colour < 0.5 ? sedge : colour < 0.27 ? glint : grass;
      // One depth-tested fan with 20–28 tapered blades, rather than
      // isolated triangular spikes. Keep stochastic directions so viewed
      // side-on rows do not disappear. Both ends follow the actual grade.
      const a = direction * Math.PI * 2;
      const dx = Math.cos(a),
        dz = Math.sin(a);
      const span = bank
        ? Math.min(0.25, (z1 - z0) * 0.16 + 0.12)
        : Math.min(0.146, (wild ? 0.101 : 0.07) + h * 0.174);
      const start = xyz.length / 3;
      if (sedges && wild) {
        // A triangular collar shares three root vertices between three
        // differently leaning leaves. Each narrow edge opens outwards, so
        // even a head-on view sees separate tips rather than a paper sheet.
        // The existing opaque hedge band supplies its procedural grain.
        // Keep the tips within 12 cm of this already inset planting centre.
        const radius = (bank ? 0.013 : 0.008) + 0.006 * length;
        for (let k = 0; k < 3; k++) {
          const angle = a + k * (2 * Math.PI / 3);
          const b = x + radius * Math.cos(angle), d = z + radius * Math.sin(angle);
          const bend = angle + 0.93 + (colour - 0.5) * 0.53;
          const stride = Math.min(0.113, h * (0.16 + 0.12 * k));
          const tip = pad(x, z) + h * (k === 0 ? 1 : k === 1 ? 0.79 : 0.65) * (bank ? 1 : 0.81);
          const ex = Math.cos(bend), ez = Math.sin(bend);
          vertex(b, pad(b, d) - 0.004, d, ex * 0.32, ez * 0.32, tint, 0.72);
          vertex(x + ex * stride, tip, z + ez * stride, ex * 0.65, ez * 0.65, tint, 1.31 + 0.19 * colour);
          const foot = start + 2 * k, next = start + 2 * ((k + 1) % 3);
          indices.push(foot, foot + 1, next, next, foot + 1, foot);
        }
        clusters++;
        continue;
      }
      const tile = colour < 0.43 ? 0 : 0.25;
      for (const side of [-1, 1]) {
        const b = x + side * dx * span,
          d = z + side * dz * span;
        const base = pad(b, d) - 0.006;
        const u = tile + (side < 0 ? 0.002 : 0.248);
        vertex(b, base, d, 0, 0, tint, 0.75, u, 0.996);
        vertex(b, base + h, d, dx * 0.09, dz * 0.09, tint, 1.39 + 0.18 * colour, u, 0.286);
      }
      leaf(start);
      clusters++;
    }
    // Complement the formal evergreen boundary with short irregular
    // planting drifts along the private side, never on the pedestrian
    // through-route. Reserve the middle of a back yard for dining and
    // the fruit tree and keep each card inside its actual planting strip.
    if (
      !wild &&
      snow < 0.35 &&
      x1 - x0 > 3 &&
      z1 - z0 > 3 &&
      random() < detail * (back ? 0.61 : 0.84)
    ) {
      const near = x0 + 0.46,
        far = x1 - 0.46;
      const length = Math.min(far - near, 2.8 + 3.8 * random());
      const origin = near + random() * (far - near - length);
      const center = back ? z0 + 0.92 : hedge ? z1 - 2.04 : z1 - 1.36;
      const count = Math.ceil(length / (lod === 0 ? 0.28 : 0.5));
      const stock = dice(seed, lot.id + ":bloom") < 0.48 ? 0.5 : 0.75;
      for (let j = 0; j < count; j++) {
        const x = origin + ((j + random()) * length) / count,
          z = center + random() * 0.31 - 0.15;
        const span = 0.225 + 0.16 * random(),
          height = 0.35 + random() * 0.31;
        const angle = random() * 3.14;
        const tint: Tint = [0.84, 0.92, 0.8];
        if (rearGrade?.blocked(x,z)||exclusion?.(x,z,span)) continue;
        for (let card = 0; card < (lod === 0 ? 2 : 1); card++) {
          const theta = angle + Math.PI * 0.5 * card;
          const start = xyz.length / 3;
          for (const s of [-1, 1]) {
            const b = x + s * span * Math.cos(theta),
              d = z + s * span * Math.sin(theta);
            const base = pad(b, d) - 0.02;
            const u = stock + (s < 0 ? 0.002 : 0.248);
            vertex(b, base, d, 0, 0, tint, 0.38, u, 0.996);
            vertex(b, base + height, d, 0, 0, tint, 0.95, u, 0.27);
          }
          leaf(start);
        }
      }
      borders++;
    }
    // A continuous planted edge is a single shared triangle strip, not a
    // row of cloned nursery spheres. Its height, crowns and remaining gaps
    // vary by address. Fence gates and sidewalk are outside these bounds.
    if (!hedge || wild || x1 - x0 < 2.5 || z1 - z0 < 1.2 || snow > 0.6) continue;
    const front = back ? z0 + 0.54 : z1 - 1.35;
    const span = x1 - x0 - 0.9;
    const n = Math.min(36, Math.max(4, Math.ceil(span / (lod === 0 ? 0.29 : 0.64))));
    const height = (back ? 0.99 : 0.49) + 0.29 * random();
    let previous: number | undefined;
    for (let j = 0; j <= n; j++) {
      const t = j / n,
        x = x0 + 0.45 + t * span;
      const end = j === 0 || j === n ? 0.68 : 1;
      const h = height * (0.89 + random() * 0.16) * end;
      const radius = (0.31 + 0.095 * random()) * end;
      const y = pad(x, front);
      const part = xyz.length / 3;
      const value = 0.86 + 0.28 * random();
      if (rearGrade?.blocked(x,front)) { previous = undefined; continue; }
      for (const [z, v] of [
        [-1, -0.12],
        [-1.1, 0.71],
        [-0.48, 0.97],
        [0.33, 1],
        [1.08, 0.76],
        [1, -0.12],
      ] as const) {
        // Ring samples need monotonically varying texture coordinates
        // on a vertical side; repeating a top texel creates dark columns.
        vertex(
          x,
          y + h * v,
          front + z * radius,
          0,
          z,
          edge,
          value * (0.78 + v * 0.42),
          0.125 + 0.75 * t,
          0.042 + Math.max(v, 0) * 0.145,
        );
      }
      if (previous === undefined || j === n)
        for (let k = 1; k < 5; k++) {
          if (previous === undefined) indices.push(part, part + k + 1, part + k);
          else indices.push(part, part + k, part + k + 1);
        }
      if (previous !== undefined)
        for (let k = 0; k < 5; k++) {
          const a = part + k;
          const prev = previous + k;
          indices.push(prev, prev + 1, a, a, prev + 1, a + 1);
        }
      previous = part;
    }
  }
  if (!xyz.length) return;
  return {
    id: lot.id + ":sward",
    classId: "grass",
    providerId: "generation:garden-grass",
    source: lot.source,
    at: paving.at,
    yaw: paving.yaw,
    context: lot.context,
    params: { clusters, borders },
    meshes: [
      {
        part: "border",
        frontFacesOnly: true,
        material: "garden-foliage",
        color: [1, 1, 1],
        roughness: 0.94,
        positions: new Float32Array(xyz),
        indices: new Uint16Array(indices),
        normals: new Float32Array(normals),
        colors: new Float32Array(rgb),
        surfaceMap: foliageMap(tex),
      },
    ],
  };
}
