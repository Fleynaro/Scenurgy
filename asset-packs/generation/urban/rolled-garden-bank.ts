import type { Instance, PageInput, ProjectedMesh, Surface, XZ } from "../contracts";
import { PITCH } from "../terrain/fields";
import { panelEdges } from "./garden-edge";
import { offset, relative } from "./metric";
import type { Slot } from "./pockets";
import { groundFootprint, type ContactStock, type RearSward } from "./retained-foundation";
import type { Bench } from "./terrace";

interface Survey {
  readonly across: readonly number[];
  readonly back: number;
  readonly front: number;
  readonly width: number;
  readonly dirt: (x: number, z: number) => number;
}

/** A low rear garden can feather into native earthy ground without new
 * retaining stock. Locate the *actual* rear court, not its bounding house
 * lease; taller cuts, raised root sockets and drainage clearances stay put. */
function survey(pad: Instance, bench: Bench, slots: readonly Slot[], home: string, input: PageInput, field: Surface): Survey | undefined {
  const { params, context } = pad;
  if (!params || context?.region !== "russia" ||
      (context.era !== undefined && context.era !== "modern") ||
      (context.urbanDetail ?? 1) === 0 || !field.bearing) return;
  const width = Number(params.width), depth = Number(params.depth);
  const back = -depth / 2, front = depth / 2 - Number(params.garden) - Number(params.apron);
  if (!Number.isFinite(width + back + front) || width < 9 || front - back < 5.5) return;
  const world = (x: number, z: number) => offset(pad.at, pad.yaw, x, z);
  const dirt = (x: number, z: number) => field.groundAt(world(x, z));
  const half = width / 2;
  const a = world(-half, back), b = world(half, back);
  const across = [-half, half];
  // The rendered field is a triangulated grid. Retain breaks both on the
  // rectangular lattice and its diagonal so the outer toe cannot visibly
  // span across centimetres of native relief between sampled vertices.
  const breaks = (start: number, end: number) => {
    if (Math.abs(end - start) < 1e-7) return;
    for (let k = (Math.floor(Math.min(start, end) / PITCH) + 1) * PITCH;
        k < Math.max(start, end) - 1e-7; k += PITCH) {
      const at = (k - start) / (end - start);
      if (at > 1e-7 && at < 1 - 1e-7) across.push(width * at - half);
    }
  };
  breaks(a.x, b.x);
  breaks(a.z, b.z);
  breaks(a.x + a.z, b.x + b.z);
  across.sort((a, b) => a - b);
  const xs = across.filter((x, i) => !i || x - across[i - 1]! > 0.00001);
  if (xs.length > 36) return; // Oversized cuts stay supported by the original course.
  let peak = 0;
  for (const x of xs) peak = Math.max(peak, bench.deck - dirt(x, back));
  // Leave the original stock course on nearly flat sites; high vertical
  // banks are structurally different and must still be retained.
  if (peak < 0.095 || peak > 0.235) return;
  const band = Math.max(1.15, Math.min(2.35, 9.8 * peak)), inner = back + band;
  const outline = [world(-half, back), world(half, back), world(half, inner), world(-half, inner)];
  if (input.protectedLand?.(outline)) return;
  const base = field.bearing(outline);
  if (!base || base.max > bench.deck - 0.015 || bench.deck - base.min > 0.26) return;
  for (const x of xs) for (const z of [back, inner]) {
    const at = world(x, z), c = input.contextAt(at);
    if (field.waterAt(at) !== undefined || (c.urbanDetail ?? 1) === 0 ||
        c.region !== "russia" || (c.era !== undefined && c.era !== "modern") ||
        (c.landUse !== undefined && c.landUse !== "residential")) return;
  }
  // All suppliers were already checked against these lot-aligned leases.
  // Read the leases, not LOD-dependent decorated bounds, to protect the
  // house, orchard, furniture, gate posts, drive and porch at every tier.
  for (const slot of slots) {
    if (slot.id === pad.id || slot.id === home) continue;
    const at = relative(pad.at, pad.yaw, slot.at);
    if (at.x + slot.width / 2 >= -half && at.x - slot.width / 2 <= half &&
        at.z + slot.depth / 2 >= back && at.z - slot.depth / 2 < inner + 0.12) return;
  }
  return { across: xs, back, front, width: band, dirt };
}

const interpolate = (a: number, b: number, t: number) => a + (b - a) * t;

/** Use the certified narrow rear strip only, without touching the
 * provider's front walking or driving pieces. The lawn stays one closed
 * part/draw; its new triangles and the grass roots use the same surface. */
export async function rolledGardenBank(field: Surface, pad: Instance, bench: Bench, slots: readonly Slot[],
    home: ContactStock & { reference: () => Promise<ContactStock | undefined> }, input: PageInput):
    Promise<{ paving: Instance; grass: RearSward } | undefined> {
  if (pad.params?.layout !== "garden-home") return;
  const index = pad.meshes.findIndex(m => m.part === "lawn0" && m.material === "garden-soil");
  const source = pad.meshes[index];
  if (!source || !source.normals || source.indices.length !== 36 ||
      !source.surfaces?.length || source.surfaces.some(s => s.part !== source.part) ||
      source.flow || source.skin) return;
  const plan = survey(pad, bench, slots, home.item.id, input, field);
  if (!plan) return;
  const { across, back, front, width, dirt } = plan;
  const lo = across[0]!, hi = across[across.length - 1]!;
  const extents = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < source.positions.length; i += 3) {
    const x = source.positions[i]!, z = source.positions[i + 2]!;
    extents[0] = Math.min(extents[0]!, x);
    extents[1] = Math.max(extents[1]!, x);
    extents[2] = Math.min(extents[2]!, z);
    extents[3] = Math.max(extents[3]!, z);
  }
  if (extents.some((v, i) => Math.abs(v - [lo, hi, back, front][i]!) > .001)) return;
  // Resolve the canonical provider only after the cheap site gates.
  // Nominal housing slots include gardens, broad eaves and facade trim.
  // The actual support under masonry and porches is the narrower certificate.
  const reference = await home.reference();
  const support = reference && groundFootprint(reference, pad);
  if (!support || support.min.z < back + width + 0.22) return;
  const crown = bench.deck - pad.at.y, toe = bench.toe - pad.at.y;
  const rows = [back, back + 0.44 * width, back + width, front], count = across.length;
  const heights = rows.map((z, i) => across.map(x => {
    if (i >= 2) return crown;
    const t = (z - back) / width;
    const native = dirt(x, z) - pad.at.y + 0.0015;
    return Math.fround(interpolate(native, crown, t * t * (3 - 2 * t)));
  }));
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  const masonry: [number, boolean][] = [];
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    const i = positions.length / 3, n = 1 / Math.hypot(nx, ny, nz);
    positions.push(x, y, z);
    normals.push(nx * n, ny * n, nz * n);
    return i;
  };
  for (const [j, z] of rows.entries()) for (const [i, x] of across.entries()) {
    const wx = Math.max(0, i - 1), ex = Math.min(i + 1, count - 1);
    const rz = Math.max(0, j - 1), fz = Math.min(j + 1, rows.length - 1);
    const dx = (heights[j]![ex]! - heights[j]![wx]!) / (across[ex]! - across[wx]!);
    // The inner crest returns to the original plane, without a second
    // fake normal on a vertical wall. Normals remain in its ground frame.
    const dz = j >= 2 ? 0 : (heights[fz]![i]! - heights[rz]![i]!) / (rows[fz]! - rows[rz]!);
    put(x, heights[j]![i]!, z, -dx, 1, -dz);
    if (j + 1 < rows.length && i + 1 < count) {
      const a = j * count + i;
      indices.push(a, a + count, a + 1, a + 1, a + count, a + count + 1);
    }
  }
  const wall = (a: XZ, b: XZ, topA: number, topB: number, nx: number, nz: number, stone: boolean) => {
    const i = put(a.x, toe, a.z, nx, 0, nz);
    put(b.x, toe, b.z, nx, 0, nz);
    put(a.x, topA, a.z, nx, 0, nz);
    put(b.x, topB, b.z, nx, 0, nz);
    indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
    if (stone) masonry.push([i, false], [i + 1, false], [i + 2, true], [i + 3, true]);
  };
  for (let i = 0; i + 1 < count; i++) wall({ x: across[i + 1]!, z: back },
    { x: across[i]!, z: back }, heights[0]![i + 1]!, heights[0]![i]!, 0, -1, false);
  const cutBegin = positions.length / 3;
  for (let j = 0; j + 1 < rows.length; j++) {
    const z = rows[j]!, f = rows[j + 1]!;
    wall({ x: lo, z }, { x: lo, z: f }, heights[j]![0]!, heights[j + 1]![0]!, -1, 0, true);
    wall({ x: hi, z: f }, { x: hi, z }, heights[j + 1]![count - 1]!, heights[j]![count - 1]!, 1, 0, true);
  }
  wall({ x: lo, z: front }, { x: hi, z: front }, crown, crown, 0, 1, true);
  const bottom = put(lo, toe, back, 0, -1, 0);
  put(hi, toe, back, 0, -1, 0);
  put(lo, toe, front, 0, -1, 0);
  put(hi, toe, front, 0, -1, 0);
  indices.push(bottom, bottom + 1, bottom + 2, bottom + 2, bottom + 1, bottom + 3);
  const { surfaceMap: _stockMap, colors: _stockColors, ...properties } = source;
  const mesh: ProjectedMesh = { ...properties,
    positions: new Float32Array(positions), normals: new Float32Array(normals),
    indices: new Uint16Array(indices), surfaces: [{ ...source.surfaces[0]!, firstIndex: 0, indexCount: indices.length }] };
  const painted = panelEdges([mesh], pad.at, pad.yaw, input, field)[0];
  if (!painted?.colors) return;
  const far = input.lod === 2, rgb = painted.colors, uv = painted.surfaceMap?.uv;
  // Carry the original continuous weather/soil pigment onto the lip.
  // Non-feathered faces are genuine cuts, shaded as stone just as before.
  for (const [i, top] of masonry) {
    const stone = top ? [0.345, 0.319, 0.284] : [0.192, 0.168, 0.147];
    rgb.set([...stone, 1], 4 * i);
    if (uv) uv.set([(Math.abs(normals[3 * i]!) > 0.5 ? positions[3 * i + 2]! : positions[3 * i]!) * 0.49,
      positions[3 * i + 1]! * 0.72], 2 * i);
  }
  if (far) for (let i = 0; i < rgb.length; i += 4) {
    if (i / 4 >= cutBegin && i / 4 < bottom) continue;
    for (let c = 0; c < 3; c++) rgb[i + c] = rgb[i + c]! * painted.color[c as 0 | 1 | 2] ** 2.2;
  }
  const height = (x: number, z: number) => {
    if (x < lo || x > hi || z < back || z > rows[2]!) return NaN;
    const i = Math.max(0, across.findIndex(v => v >= x) - 1);
    const j = z <= rows[1]! ? 0 : 1;
    const u = (x - across[i]!) / (across[i + 1]! - across[i]!);
    const v = (z - rows[j]!) / (rows[j + 1]! - rows[j]!);
    const a = heights[j]![i]!, b = heights[j]![i + 1]!, c = heights[j + 1]![i]!, d = heights[j + 1]![i + 1]!;
    return u + v <= 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + (1 - v) * (b - d);
  };
  return {
    paving: { ...pad, meshes: pad.meshes.map((m, i) => i === index ? { ...painted, color: [1, 1, 1] as const } : m) },
    grass: { height, blocked: () => false },
  };
}
