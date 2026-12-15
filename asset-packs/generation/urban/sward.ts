import type { GallerySurfaceMap } from "@scenurgy/asset-sdk";
import type { Instance, Lod } from "../contracts";
import { dice } from "../core";
import type { Parcel } from "./frontage";
import { level } from "./terrace";
import { gardenTiles } from "./yard";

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

/** @param lot - The approved private frontage, including its climate.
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
): Instance | undefined {
  const p = paving.params;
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
  const pad = (x: number, z: number) =>
    lot.bench ? level(lot.bench, x, z + apron / 2) - paving.at.y : rise;
  const layer = lod === 0 ? 1 : 0.29;
  // A clipped, stratified set of clusters, not a mesh per blade or texel.
  // The three clipped strips on each side and back garden all share one
  // local vertex domain, bounded below the 16-bit index ceiling.
  const xyz: number[] = [],
    normals: number[] = [],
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
  ) => {
    const index = xyz.length / 3;
    xyz.push(x, y, z);
    const k = 1 / Math.hypot(nx, 1, nz);
    normals.push(nx * k, k, nz * k);
    rgb.push(tint[0] * v, tint[1] * v, tint[2] * v, 1);
    return index;
  };
  const key = dice(seed, lot.id + ":garden") * 6.28;
  const hedge = dice(seed, lot.id + ":hedge") < 0.79 * detail;
  const grass: Tint = warm ? [0.125, 0.224, 0.035] : [0.089, 0.204, 0.038];
  const glint: Tint = warm ? [0.27, 0.32, 0.063] : [0.176, 0.276, 0.055];
  const edge: Tint = warm ? [0.053, 0.106, 0.015] : [0.031, 0.084, 0.018];
  const rear = depth / 2 - apron - garden - (lot.depth - 2 * garden + 1);
  const plots = gardenTiles(width, depth, apron, garden, drive);
  let clusters = 0;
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
    for (let k = 0; k < count; k++) {
      const x = x0 + (x1 - x0) * random(),
        z = z0 + (z1 - z0) * random();
      const bushel = random(),
        length = random(),
        direction = random(),
        colour = random();
      const patch =
        0.5 + 0.25 * Math.sin(x * 1.63 + z * 0.67 + key) + 0.25 * Math.sin(z * 3.4 + x * 0.7 - key);
      if (bushel > detail * (1 - snow) * layer * (0.45 + 0.85 * patch)) continue;
      const h =
        (wild ? 0.12 + 0.21 * length : back ? 0.08 + 0.15 * length : 0.052 + 0.094 * length) *
        (0.61 + 0.75 * patch);
      const tint = colour < 0.27 ? glint : grass;
      const blades = lod === 0 ? 4 : 3;
      // A ring at the root shares both edges between consecutive blades.
      // Keep four distinct tips without paying three isolated vertices
      // per face. In a dense near page 6,000 crowns save ~900 KiB.
      const pivot = xyz.length / 3;
      const angle = (2 * Math.PI) / blades;
      const span = (wild ? 0.034 : 0.024) * (lod === 0 ? 1 : 1.28);
      for (let j = 0; j < blades; j++) {
        const a = direction * 6.28 + j * angle;
        const c = Math.cos(a),
          s = Math.sin(a);
        const b = x + c * span,
          d = z + s * span;
        const base = pad(b, d) - 0.005;
        vertex(b, base, d, c, s, tint, 0.52 + 0.052 * j);
        const dx = Math.cos(a + angle / 2),
          dz = Math.sin(a + angle / 2);
        const tip = span * 0.7 + Math.min(0.094, 0.36 * h);
        vertex(
          x + dx * tip,
          base + h * (0.61 + j * 0.128),
          z + dz * tip,
          dx,
          dz,
          tint,
          1.1 + 0.25 * colour,
        );
        indices.push(pivot + 2 * j, pivot + 2 * ((j + 1) % blades), pivot + 2 * j + 1);
      }
      clusters++;
    }
    // A continuous planted edge is a single shared triangle strip, not a
    // row of cloned nursery spheres. Its height, crowns and remaining gaps
    // vary by address. Fence gates and sidewalk are outside these bounds.
    if (!hedge || wild || x1 - x0 < 2.5 || z1 - z0 < 1.2 || snow > 0.6) continue;
    const front = back ? z0 + 0.54 : z1 - 1.35;
    const span = x1 - x0 - 0.9;
    const n = Math.min(36, Math.max(4, Math.ceil(span / (lod === 0 ? 0.29 : 0.64))));
    const height = (back ? 0.99 : 0.49) + 0.29 * random();
    for (let j = 0; j <= n; j++) {
      const t = j / n,
        x = x0 + 0.45 + t * span;
      const end = j === 0 || j === n ? 0.68 : 1;
      const h = height * (0.89 + random() * 0.16) * end;
      const radius = (0.31 + 0.095 * random()) * end;
      const y = pad(x, front);
      const part = xyz.length / 3;
      const value = 0.86 + 0.28 * random();
      for (const [z, v] of [
        [-1, -0.12],
        [-1.1, 0.71],
        [-0.48, 0.97],
        [0.33, 1],
        [1.08, 0.76],
        [1, -0.12],
      ] as const) {
        vertex(x, y + h * v, front + z * radius, 0, z, edge, value * (0.78 + v * 0.42));
      }
      if (j === 0 || j === n)
        for (let k = 1; k < 5; k++) {
          if (j === 0) indices.push(part, part + k + 1, part + k);
          else indices.push(part, part + k, part + k + 1);
        }
      if (j > 0)
        for (let k = 0; k < 5; k++) {
          const a = part + k;
          indices.push(a - 6, a - 5, a, a, a - 5, a + 1);
        }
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
    params: { clusters },
    meshes: [
      {
        part: "border",
        material: "garden-foliage",
        color: [1, 1, 1],
        roughness: 0.94,
        positions: new Float32Array(xyz),
        indices: new Uint16Array(indices),
        normals: new Float32Array(normals),
        colors: new Float32Array(rgb),
      },
    ],
  };
}
