import { surfaceCellMetres } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { TerrainTile } from "../builders/tile";
import { clipWet, face, readBank, twiceArea } from "../hydrology/water-bank";
import type { BankPoint } from "../hydrology/water-bank";
import { ramp } from "./climate";
import type { LandscapeSample, LandscapeSampler } from "./sampler";

/** One transferable projection; no allocation for absent water or a separate mesh per shoreline. */
export interface LandscapeLayers {
  /** Linear RGBA PBR multipliers in the order of the original bank vertices. */
  readonly colors: Float32Array;
  /** Optional optical temperature, moisture, saturation and finish weight
   * (four unorm8 values per vertex). This cannot certify water or contact. */
  readonly soil?: Uint8Array;
  /** One merged water surface in tile-local XZ and absolute Y metres. */
  readonly water?: {
    /** Tight XYZ triples, +Y up. */ readonly positions: Float32Array;
    /** Unit stage normals; independent of resident neighbours. */ readonly normals: Float32Array;
    /** Right-handed +Y winding. */ readonly indices: Uint16Array;
  };
}
type Observer = (phase: "nature.landscape.layers") => Pick<OperationObservation, "finish">;
const W = surfaceCellMetres;
/** @param a - Background linear reflectance. @param b - Cover reflectance. @param t - Unit weight.
 * @returns Bounded linear mix. */
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Compose fractional PBR substrate coverage, not one categorical colour per biome. Use
 * dry straw, moist leaf litter and bleached sand below the slope-driven bedrock layer;
 * thin the snow cover on steep faces. Values are artistic linear reflectances, not sRGB.
 * @param out - Destination RGBA buffer. @param i - Vertex ordinal. @param s - Climate read.
 * @param up - Central-difference unit normal's Y. @param blend - Weight outside a retained edition.
 */
function shade(out: Float32Array, i: number, s: LandscapeSample, up: number, blend: number): void {
  const { moisture, temperature, saturation } = s;
  const leaf = ramp(0.24, 0.69, moisture),
    sand = ramp(0.42, 0.73, temperature) * (1 - ramp(0.16, 0.32, moisture));
  const stone = 1 - ramp(0.57, 0.93, up),
    snow = (1 - ramp(0.08, 0.25, temperature)) * ramp(0.25, 0.82, up);
  const wash = 1 - 0.45 * saturation;
  // At the retained boundary use its historical height/slope swatch so a new
  // cell does not reveal a material seam even though both banks are welded.
  const slope = Math.min(1, Math.max(0, (1 - up) * 3.5)),
    height = Math.min(1, Math.max(0, (Math.fround(s.heightMm / 1000) + 12) / 28));
  const channel = (
    straw: number,
    forest: number,
    dune: number,
    rock: number,
    ice: number,
    prior: number,
  ) =>
    mix(
      prior,
      mix(mix(mix(mix(straw, forest, leaf), dune, sand) * wash, rock, stone), ice, snow),
      blend,
    );
  out[4 * i] = channel(0.32, 0.056, 0.59, 0.23, 0.76, 0.13 + height * 0.26 + slope * 0.12);
  out[4 * i + 1] = channel(0.26, 0.142, 0.42, 0.218, 0.82, 0.23 + height * 0.16 + slope * 0.025);
  out[4 * i + 2] = channel(0.094, 0.048, 0.219, 0.2, 0.88, 0.075 + height * 0.1 + slope * 0.125);
  out[4 * i + 3] = 1;
}

/** Interpolate height and gradients at the same fraction as the clipped water edge. */
interface WaterValue {
  /** Stage in float metres. */ readonly y: number;
  /** Change across the two-metre X normal stencil, metres. */ readonly dx: number;
  /** Change across the two-metre Z normal stencil, metres. */ readonly dz: number;
}

/** @param s - Prepared, approved worker field. @param tile - Owned tile from that field.
 * @param observe - Optional low-cardinality worker instrumentation.
 * @param soil - Request a separate continuous climate attribute for close views.
 * @returns Indexed water clipped against the actual bank, plus material multipliers.
 * Throws on stale pins or unsupported allocation rather than labelling them dry. */
export function landscapeLayers(
  s: LandscapeSampler,
  tile: TerrainTile,
  observe?: Observer,
  soil = false,
): LandscapeLayers {
  let span: ReturnType<Observer> | undefined, result: LandscapeLayers | undefined;
  try {
    span = observe?.("nature.landscape.layers");
  } catch {
    /* Diagnostics are not authority. */
  }
  try {
    result = project(s, tile, soil);
    return result;
  } finally {
    try {
      span?.finish(result ? "ok" : "error", result?.water ? "Water" : result ? "Dry" : "Invalid", {
        "scenurgy.landscape.water.faces": (result?.water?.indices.length ?? 0) / 3,
        "scenurgy.landscape.vertices": (result?.colors.length ?? 0) / 4,
      });
    } catch {
      /* Never drop transferable geometry for a failed observer. */
    }
  }
}

/** Limit work to one full 64 m bank. Every input face clips to at most two faces.
 * @param s - Prepared landscape. @param tile - Non-detached tile.
 * @param includeSoil - Retain the climate read already needed by the swatch.
 * @returns No more than one shoreline mesh, preserving true wet holes and separate arms. */
function project(s: LandscapeSampler, tile: TerrainTile, includeSoil: boolean): LandscapeLayers {
  const { positions: p, normals: n, indices } = tile.geometry;
  if (
    tile.frame !== s.frame ||
    tile.samplerDigest !== s.digest ||
    !(indices instanceof Uint16Array) ||
    p.length !== n.length ||
    p.length > 3 * (W + 1) ** 2 ||
    indices.length > 6 * W * W
  )
    throw Error("Invalid landscape bank or pin");
  // Interpret minus the actual Float32 height as signed clearance to a reference
  // zero plane. Adding the sampled stage yields depth over the emitted triangles.
  const bank = readBank(
    { cell: tile.cell, frame: tile.frame, samplerDigest: s.digest, positions: p, indices },
    0,
  );
  const colors = new Float32Array(bank.length * 4);
  const soil = includeSoil ? new Uint8Array(colors.length) : undefined;
  const ground = { colors, ...(soil && { soil }) };
  const values = new Map<number, WaterValue>();
  const points = bank.map((point, i) => {
    const x = tile.cell.x * W + point.x,
      z = tile.cell.z * W + point.z;
    const sample = s.sample(x, z);
    const up = Number(n[3 * i + 1]);
    if (!(up > 0 && up <= 1) || -point.depth !== Math.fround(sample.heightMm / 1000))
      throw Error("Landscape bank differs from source");
    const blend = ramp(0, 32, s.distanceToPreserved(x, z));
    shade(colors, i, sample, up, blend);
    if (soil) {
      // Reuse the signed station, not a second coarser texture projection.
      // Quantize after solving the exact linear colour and climate. Identical
      // edge vertices (including the one-metre fan) encode identical values.
      soil[4 * i] = Math.round(sample.temperature * 255);
      soil[4 * i + 1] = Math.round(sample.moisture * 255);
      soil[4 * i + 2] = Math.round(sample.saturation * 255);
      soil[4 * i + 3] = Math.round(blend * 255);
    }
    const y = Math.fround(sample.stageMm / 1000);
    return { ...point, depth: point.depth + y };
  });
  if (!points.some((p) => p.depth > 0)) return ground;

  /** @param p - Source or clipped corner. @returns Cached finite stage and gradients. */
  const read = (p: BankPoint): WaterValue => {
    const known = values.get(p.key);
    if (known) return known;
    if (p.key >= bank.length) throw Error("Missing water junction");
    const x = tile.cell.x * W + p.x,
      z = tile.cell.z * W + p.z;
    const value = {
      y: p.depth + Number(tile.geometry.positions[3 * p.key + 1]),
      dx: (s.stageMm(x + 1, z) - s.stageMm(x - 1, z)) / 1000,
      dz: (s.stageMm(x, z + 1) - s.stageMm(x, z - 1)) / 1000,
    };
    values.set(p.key, value);
    return value;
  };
  /** @param a - Directed face edge start. @param b - End. @returns Precise bank crossing.
   * A wet-first order is canonical even if the *other tile* assigned unrelated vertex IDs. */
  const junction = (a: BankPoint, b: BankPoint): BankPoint => {
    if (a.depth === 0) return a;
    if (b.depth === 0) return b;
    const [wet, dry] = a.depth > 0 ? [a, b] : [b, a];
    const t = wet.depth / (wet.depth - dry.depth);
    const key = bank.length + wet.key * bank.length + dry.key;
    if (!values.has(key)) {
      const u = read(wet),
        v = read(dry);
      values.set(key, { y: mix(u.y, v.y, t), dx: mix(u.dx, v.dx, t), dz: mix(u.dz, v.dz, t) });
    }
    return {
      x: Math.fround(mix(wet.x, dry.x, t)),
      z: Math.fround(mix(wet.z, dry.z, t)),
      depth: 0,
      key,
    };
  };
  const pos: number[] = [],
    normal: number[] = [],
    faces: number[] = [],
    slots = new Map<number, number>();
  /** @param p - Clipped bank point. @returns An existing or newly written vertex.
   * The gradient is a two-metre difference; (-dx,2,-dz) therefore points upward. */
  const emit = (p: BankPoint): number => {
    const known = slots.get(p.key);
    if (known !== undefined) return known;
    const { y, dx, dz } = read(p),
      length = Math.hypot(dx, 2, dz);
    const id = slots.size;
    slots.set(p.key, id);
    pos.push(p.x, y, p.z);
    normal.push(-dx / length, 2 / length, -dz / length);
    return id;
  };
  for (let i = 0; i < indices.length; i += 3) {
    const poly = clipWet(face(points, indices, i), junction),
      a = poly[0];
    if (!a) continue;
    for (let j = 2; j < poly.length; j++) {
      const b = poly[j - 1],
        c = poly[j];
      if (!b || !c) throw Error("Missing wet polygon point");
      // A vanishing sliver may collapse at Float32 precision. It cannot be
      // emitted as a backwards or zero-area face.
      if (twiceArea(a, b, c) > 0) faces.push(emit(a), emit(b), emit(c));
    }
  }
  if (faces.length === 0 || slots.size >= 65536) throw Error("Unsupported water resolution");
  return {
    ...ground,
    water: {
      positions: new Float32Array(pos),
      normals: new Float32Array(normal),
      indices: new Uint16Array(faces),
    },
  };
}
