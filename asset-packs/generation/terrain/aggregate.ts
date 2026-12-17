import type { GallerySurfaceMap } from "@scenurgy/asset-sdk";
import type { Instance } from "../contracts";

/** Colour-only stocks. The rock's branching veins are changes in mineral
 * content, not drawn highlights, ambient occlusion or light from the mouth.
 * Height-like relief is added by the renderer's derivative-filtered HD
 * material plugin at observation time, independently of page tessellation. */
type Stock = "rock" | "soil";

const size = { rock: 256, soil: 128 };
const cache = new Map<Stock, Uint8Array>();
// Provenance of this module's transferable copies, not a second strong cache.
// Never infer shared stock from colour, dimensions or a provider label alone.
const soilCopies = new WeakSet<Uint8Array>();

function hash(x: number, z: number) {
  let h = Math.imul(x, 0xcf1bbcd3) ^ Math.imul(z, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}

/** Periodic value noise; wrap the integer *corners*, not just UVs.
 * Warping with other periodic channels therefore retains both tile seams. */
function layer(x: number, z: number, nx: number, nz = nx) {
  const a = x * nx,
    b = z * nz;
  const i = Math.floor(a),
    j = Math.floor(b);
  const u = a - i,
    v = b - j;
  const s = u * u * (3 - 2 * u),
    t = v * v * (3 - 2 * v);
  const left = i & (nx - 1),
    right = (i + 1) & (nx - 1);
  const top = j & (nz - 1),
    bottom = (j + 1) & (nz - 1);
  const m = hash(left, top) * (1 - s) + hash(right, top) * s;
  const n = hash(left, bottom) * (1 - s) + hash(right, bottom) * s;
  return m * (1 - t) + n * t;
}

function materialPigment(stock: Stock) {
  const n = size[stock];
  const data = new Uint8Array(n * n * 4);
  const byte = (x: number) => Math.min(255, Math.max(0, Math.round(x)));
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = j / n;
      const chip = hash(i + 901, j + 631);
      const powder = layer(u, v, n / 2);
      const lump = layer(u + 0.14, v + 0.32, 16);
      const minerals = layer(u, v, 8);
      let warmth = 4 * lump + 4 * minerals,
        value = 221 + chip * 15 + powder * 19 + lump * 12 + minerals * 8;
      if (stock === "rock") {
        const s = u + 0.03 * lump + 0.005 * powder;
        const t = v + 0.047 * minerals + 0.015 * lump + 0.003 * chip;
        const laminae = layer(s, t, 8, 64);
        const bed = layer(s, t, 4, 16);
        const seam = Math.max(0, 1 - 11 * Math.abs(layer(s, t, 4) + 0.18 * bed));
        const crystal = Math.max(0, 1 - 9 * Math.abs(layer(s + 0.6, t, 8, 32)));
        // Large mineral variations follow each portal in 3D. Keep the
        // repeating stock subtle so a dark vein cannot act like a stamp.
        value += 16 * bed + 20 * laminae - 28 * seam + 11 * crystal - 15;
        warmth += 6 * bed - 3 * laminae;
      }
      const k = 4 * (j * n + i);
      data[k] = byte(value + warmth);
      data[k + 1] = byte(value);
      data[k + 2] = byte(value - warmth);
      data[k + 3] = 255;
    }
  cache.set(stock, data);
  return data;
}

/** @returns One page-local copy. Never transfer the worker's master bytes:
 * regenerated or re-demanded pages must get complete stock after eviction. */
export function aggregate(stock: Stock, uv: number[]): GallerySurfaceMap {
  const rgba = (cache.get(stock) ?? materialPigment(stock)).slice();
  if (stock === "soil") soilCopies.add(rgba);
  return {
    width: size[stock],
    height: size[stock],
    uv: new Float32Array(uv),
    rgba,
    repeatV: true,
    grain: stock === "rock" ? 0.94 : 0.62,
  };
}

/**
 * @param ground - The native land draw's fresh copy, unique to this owner.
 * @param occurrences - Native urban output with possibly cached paving templates.
 * @returns The original instances or shallow copies that share only their
 * exact, compatible RGBA stock with this land draw. UVs, per-mesh finish,
 * geometry, instance identity fields and physical contact are unchanged.
 * The renderer keys RawTextures by the bytes' object identity, and the worker
 * structured-clones each page before transferring. Never mutate the paving
 * cache or alias anything to another page, the master stock or another worker.
 */
export function sharePageSoil(
  ground: GallerySurfaceMap | undefined,
  occurrences: readonly Instance[],
): readonly Instance[] {
  if (!ground || !soilCopies.has(ground.rgba)) return occurrences;
  const { rgba, width, height, repeatV, alpha, alphaCutoff, emissionMask, grain } = ground;
  const checked = new Map<Uint8Array, boolean>();
  // These are aligned full-array copies from aggregate(). Compare real
  // content once per distinct buffer, not for each strip using that buffer.
  const source = new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.length / 4);
  function identical(other: Uint8Array) {
    const known = checked.get(other);
    if (known !== undefined) return known;
    const candidate = new Uint32Array(other.buffer, other.byteOffset, other.length / 4);
    let same = candidate.length === source.length;
    for (let i = 0; same && i < source.length; i++) same = source[i] === candidate[i];
    checked.set(other, same);
    return same;
  }
  return occurrences.map((item) => {
    if (item.providerId !== "base.public-paving") return item;
    let shared = false;
    const meshes: Instance["meshes"][number][] = [];
    for (const mesh of item.meshes) {
      const map = mesh.surfaceMap;
      if (!map || map.rgba === rgba || !soilCopies.has(map.rgba) ||
          map.width !== width || map.height !== height || map.repeatV !== repeatV ||
          map.alpha !== alpha || map.alphaCutoff !== alphaCutoff ||
          map.emissionMask !== emissionMask || map.grain !== grain || !identical(map.rgba)) {
        meshes.push(mesh);
        continue;
      }
      shared = true;
      meshes.push({ ...mesh, surfaceMap: { ...map, rgba } });
    }
    return shared ? { ...item, meshes } : item;
  });
}

type Pigment = readonly [number, number, number];
const farTints = new Map<Stock, Pigment>();

/**
 * Average the *encoded* aggregate, not the linear vertex pigments. The
 * viewer uploads RGBA8 into a non-sRGB texture; mip filtering precedes the
 * shader's gamma decode. Its plain base tint gets that same decode exactly
 * once. Keep local snow, sand, pavement and slope variation on the vertices.
 * @param stock - The omitted albedo layer, independent of land coverage.
 * @returns One RGB factor in the same colour space as the native texture.
 */
export function aggregateTint(stock: Stock): Pigment {
  const known = farTints.get(stock);
  if (known) return known;
  const texels = cache.get(stock) ?? materialPigment(stock);
  let r = 0,
    g = 0,
    b = 0;
  for (let i = 0; i < texels.length; i += 4) {
    r += Number(texels[i]);
    g += Number(texels[i + 1]);
    b += Number(texels[i + 2]);
  }
  const divisor = (texels.length / 4) * 255;
  // The packet may be inspected or cloned. Do not expose mutable cache
  // state or transfer an atlas to every far page.
  const result: Pigment = Object.freeze([r / divisor, g / divisor, b / divisor] as const);
  farTints.set(stock, result);
  return result;
}
