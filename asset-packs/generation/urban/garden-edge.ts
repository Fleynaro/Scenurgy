import type { GalleryMesh, GallerySurfaceMap } from "@scenurgy/asset-sdk";
import type { PageInput, ProjectedMesh, Surface, XZ } from "../contracts";
import { aggregate, aggregateTint } from "../terrain/aggregate";
import { fade, LandSurface, noise, PITCH, type Knot } from "../terrain/fields";
import { soilSample, soilUV } from "../terrain/surface";
import { offset } from "./metric";

type RGB = readonly [number, number, number];
const white = [1, 1, 1] as const;

/** @param field - The actual prepared terrain, including adjoining pages.
 * @param input - The same regional sampler used by the terrain owner.
 * @returns Linear colours on the terrain's actual two triangles, not
 * bilinear colours or a second, independently coloured height field.
 * Only a small set of lattice knots is needed for a complete address. */
function parcelPigment(field: LandSurface, input: PageInput) {
  const cache = new Map<Knot, ReturnType<typeof soilSample>>();
  const read = (x: number, z: number) => {
    const knot = field.knot(x, z);
    const prior = cache.get(knot);
    if (prior) return prior;
    const sample = soilSample(field, knot, input.contextAt);
    cache.set(knot, sample);
    return sample;
  };
  return (p: XZ, uv?: number[]): RGB => {
    const x = PITCH * Math.floor(p.x / PITCH), z = PITCH * Math.floor(p.z / PITCH);
    const u = (p.x - x) / PITCH, v = (p.z - z) / PITCH;
    const flip = u + v > 1;
    const a = flip ? read(x + PITCH, z + PITCH) : read(x, z);
    const b = read(x + PITCH, z), c = read(x, z + PITCH);
    const dx = flip ? 1 - v : u, dz = flip ? 1 - u : v;
    if (uv) {
      // Use raw terrain knots, not a raised apron/drive contact. Their
      // height distortion is part of the shared pigment coordinates.
      const aY = field.knot(flip ? x + PITCH : x, flip ? z + PITCH : z).y;
      const y = aY + (field.knot(x + PITCH, z).y - aY) * dx +
        (field.knot(x, z + PITCH).y - aY) * dz;
      soilUV(uv, input.bounds.min, { ...p, y });
    }
    const mix = (i: "r" | "g" | "b") => a[i] + (b[i] - a[i]) * dx + (c[i] - a[i]) * dz;
    return [mix("r"), mix("g"), mix("b")];
  };
}

/** @param meshes - Admitted paving. Its walks, apron, skirt geometry,
 * collision, roof support, part IDs and pick faces must remain untouched.
 * @param at - Signed pad origin. @param yaw - Survey frame, radians.
 * @param input - Current seed, LOD and district overrides.
 * @param surface - Authoritative source of seasonal soil colours.
 * @param width - Full plot span. @param depth - Span including the public path.
 * @returns The same pad, with a common, weather-sensitive ground pigment
 * across lawn and swale. No alpha cutting, decal or additional triangle.
 * Keep the sparse distant mesh free of image stock. Terraced lots with
 * exposed concrete walls are dressed by their own section solver. */
export function featherGarden(
  meshes: readonly GalleryMesh[], at: XZ, yaw: number, input: PageInput,
  surface: Surface, width: number, depth: number,
): readonly ProjectedMesh[] {
  if (!(surface instanceof LandSurface) || !(width > 0 && depth > 0)) return meshes;
  const sample = parcelPigment(surface, input);
  const tint = aggregateTint("soil");
  const { seed } = input.map;
  if (input.lod === 2) return meshes.map(m => {
    if (m.material !== "garden-soil") return m;
    const colors = new Float32Array(m.positions.length / 3 * 4);
    for (let i = 0; i < m.positions.length; i += 3) {
      const colour = sample(offset(at, yaw, Number(m.positions[i]), Number(m.positions[i + 2])));
      colors.set([colour[0], colour[1], colour[2], 1], i / 3 * 4);
    }
    return { ...m, colors, color: tint, roughness: 0.94, metallic: 0 };
  });
  const context = input.contextAt(at);
  const wet = context.wetness ?? 0;
  const season = 1 - Math.min(1, (context.snow ?? 0) * 1.85);
  const density = season * (context.urbanDetail ?? 1);
  // Two border texels protect minified edges. All grass strips of the
  // lot read the SAME map. Keep the compact format at 16 KiB per plot,
  // 64 KiB at near distance. Colour in sRGB; no painted light or shadow.
  const n = input.lod === 0 ? 128 : 64;
  const pixels = new Uint8Array(n * n * 4);
  const byte = (v: number, grain: number, factor: number) =>
    Math.max(0, Math.min(255, Math.round(255 * Math.pow(Math.max(0, v), 1 / 2.2) * grain * factor)));
  for (let i = 0; i < n * n; i++) {
    const u = Math.min(1, Math.max(0, (i % n - 2) / (n - 5)));
    const v = Math.min(1, Math.max(0, (Math.floor(i / n) - 2) / (n - 5)));
    const x = (u - 0.5) * width, z = (v - 0.5) * depth;
    const p = offset(at, yaw, x, z);
    const [r, g, b] = sample(p);
    const edge = Math.min(width / 2 - Math.abs(x), depth / 2 - Math.abs(z));
    // A loose, irregular perimeter around the tended patches; don't
    // paint a new, equally straight boundary a metre inside the old one.
    const parcel = noise(seed ^ 2863, p.x + p.z * 0.27, p.z, 5.1);
    const patch = noise(seed ^ 8209, p.x, p.z, 1.9);
    const band = 2.95 + 1.1 * parcel + 0.71 * patch;
    const infield = (1 - fade(edge - 0.24, band)) * density;
    const grass = infield * (0.41 + 0.16 * parcel + 0.13 * patch + 0.05 * wet);
    const mix = (old: number, sod: number) => old + grass * (sod - old);
    const flecks = 1 + 0.075 * noise(seed ^ 5711, p.x, p.z, 0.62) +
      0.132 * noise(seed ^ 7211, p.x + 0.71 * p.z, p.z, 0.146);
    const gain = 1 + (flecks - 1) * (1 - fade(edge, 1.4)) * (0.5 + 0.5 * infield);
    pixels[4 * i] = byte(mix(r, 0.119 - 0.026 * wet), gain, tint[0]);
    pixels[4 * i + 1] = byte(mix(g, 0.209 + 0.025 * patch), gain, tint[1]);
    pixels[4 * i + 2] = byte(mix(b, 0.063), gain, tint[2]);
    pixels[4 * i + 3] = 255;
  }
  return meshes.map(m => {
    if (m.material !== "garden-soil") return m;
    const uv = new Float32Array(m.positions.length / 3 * 2);
    for (let i = 0; i < m.positions.length; i += 3) {
      uv[i / 3 * 2] = 0.5 + Number(m.positions[i]) / width * ((n - 5) / n);
      uv[i / 3 * 2 + 1] = 0.5 + Number(m.positions[i + 2]) / depth * ((n - 5) / n);
    }
    return { ...m, color: white, metallic: 0, roughness: 0.94 - 0.16 * wet * season,
      groundProfile: "sod" as const,
      surfaceMap: { width: n, height: n, rgba: pixels, uv, repeatV: true as const, grain: 0.71 } };
  });
}

/** @param meshes - Signed panel courses around actual entry paths.
 * @param at - Native paving pivot. @param yaw - Its road-relative heading.
 * @param input - Admitted owner and season. @param surface - Underlying land.
 * @returns Match the exposed edge to its soil without cutting away the
 * 23 cm bearing slab. Only narrow planting strips adopt terrain pigment.
 * Reuse one repeatable 4 m soil stock per page across every entrance.
 * Plinths, treads, entrances, the asphalt lane and kerbs are untouched. */
export function panelEdges(
  meshes: readonly GalleryMesh[], at: XZ, yaw: number, input: PageInput, surface: Surface,
): readonly ProjectedMesh[] {
  if (!(surface instanceof LandSurface)) return meshes;
  const sample = parcelPigment(surface, input);
  const distant = input.lod === 2;
  const stock = distant ? undefined : aggregate("soil", []);
  return meshes.map(m => {
    if (m.material !== "garden-soil") return m;
    const colors = new Float32Array(m.positions.length / 3 * 4);
    const uv: number[] = [];
    for (let i = 0; i < m.positions.length; i += 3) {
      const point = offset(at, yaw, Number(m.positions[i]), Number(m.positions[i + 2]));
      const pigment = sample(point, stock ? uv : undefined);
      colors.set([pigment[0], pigment[1], pigment[2], 1], i / 3 * 4);
    }
    return { ...m, colors, metallic: 0, roughness: 0.94, color: distant ? aggregateTint("soil") : white,
      ...(stock && { groundProfile: "sod" as const, surfaceMap: { ...stock, uv: new Float32Array(uv) } }) };
  });
}


/** Read a single encoded lawn channel with the same repeat/filter order as
 * the native material; work in linear light only after filtering. */
function lawnTexel(map: GallerySurfaceMap, u: number, v: number, channel: number) {
  const x = map.width * u - 0.5, z = map.height * v - 0.5;
  const i = Math.floor(x), j = Math.floor(z);
  const wrap = (n: number, span: number) => ((n % span) + span) % span;
  const texel = (a: number, b: number) =>
    Number(map.rgba[(wrap(a, map.width) + wrap(b, map.height) * map.width) * 4 + channel]) / 255;
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(mix(texel(i, j), texel(i + 1, j), x - i),
    mix(texel(i, j + 1), texel(i + 1, j + 1), x - i), z - j);
}

const linear = (pigment: number) => Math.pow(pigment, 2.2);
const baked = (pigment: number) =>
  Math.round(255 * Math.pow(Math.max(0, Math.min(1, pigment)), 1 / 2.2));

/** @param meshes - The native flat grass course. No routing/stock
 * reservation is granted here, including at a fuel or river approach.
 * @param at - The installed XZ pivot. @param yaw - Parcel yaw in radians.
 * @param input - Signed page context/LOD. @param surface - Actual native soil.
 * @param width - Lot strip width in metres. @param depth - Strip depth.
 * @param side - Rear strip (0), or the outward-facing side (-1/+1).
 * @param edge - A service entrance protects the forward part of its border.
 * A quay has a separate through walk; blend only its exposed landward side.
 * @returns The same draw with the original tended colour sampled inside,
 * an irregular one-metre transition on the external edges, and the same
 * geometry, front lip, plants and access. At most one bounded 64/16/4 KiB
 * texture per course and no extra pass. */
export function featherServiceVerge(
  meshes: readonly GalleryMesh[], at: XZ, yaw: number, input: PageInput, surface: Surface,
  width: number, depth: number, side: -1 | 0 | 1,
  edge: "forecourt" | "quay" = "forecourt",
): readonly ProjectedMesh[] {
  if (!(surface instanceof LandSurface) || !(width > 0) || !(depth > 0)) return meshes;
  const soil = parcelPigment(surface, input), earth = aggregateTint("soil").map(linear);
  const n = input.lod === 0 ? 128 : input.lod === 1 ? 64 : 32;
  return meshes.map(m => {
    if (m.material !== "garden-soil" || m.colors) return m;
    const rgba = new Uint8Array(n * n * 4), uv = new Float32Array(m.positions.length / 3 * 2);
    const stock = m.surfaceMap;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const along = (v: number) => Math.max(0, Math.min(1, (v - 2) / (n - 5))) - 0.5;
      const x = along(i) * width, z = along(j) * depth;
      const p = offset(at, yaw, x, z);
      const rear = z + depth / 2;
      const outside = side === 0 ? width / 2 - Math.abs(x) : width / 2 - side * x;
      // Fuel shoulders meet their rear strip as well as open ground.
      // Give that seam the same continuous pigment. A quay and the
      // protected forward drive retain their existing edge behaviour.
      const inset = side === 0 || edge === "forecourt" ? Math.min(outside, rear) : outside;
      const span = 0.93 + 0.23 * noise(input.map.seed ^ 14581, p.x + 0.31 * p.z, p.z, 3.2);
      // The forward margin is a physical service/drive interface. Keep
      // its original hue too, not just its polygon and contact height.
      const keepEntry = edge === "forecourt" ? fade(depth / 2 - z - 0.32, 0.58) : 0;
      const blend = fade(inset - 0.18, span) * (1 - keepEntry);
      const target = blend > 0 ? soil(p) : undefined;
      const k = 4 * (j * n + i);
      for (const c of [0, 1, 2] as const) {
        const original = linear(m.color[c] * (stock ? lawnTexel(stock, x / 3.2, z / 3.2, c) : 1));
        rgba[k + c] = baked(target ? original + (target[c] * earth[c]! - original) * blend : original);
      }
      rgba[k + 3] = 255;
    }
    for (let i = 0; i < m.positions.length; i += 3) {
      uv[i / 3 * 2] = 0.5 + Number(m.positions[i]) / width * ((n - 5) / n);
      uv[i / 3 * 2 + 1] = 0.5 + Number(m.positions[i + 2]) / depth * ((n - 5) / n);
    }
    return { ...m, color: white, surfaceMap: { width: n, height: n, rgba, uv,
      repeatV: true as const, ...(stock?.grain !== undefined && { grain: stock.grain }) } };
  });
}

/** Reuse the terrain's finish on the exposed bank of a raised street lawn.
 * Its hull, pitch, planted contacts and adjacent paved walk aren't ours
 * to change. Only the maintained interior can depart from the actual soil. */
function streetPromenadeSoil(
  mesh: GalleryMesh, at: XZ, yaw: number, input: PageInput, surface: LandSurface,
  rise: number, start: boolean, end: boolean,
): ProjectedMesh {
  const seed = input.map.seed, sample = parcelPigment(surface, input);
  const { positions } = mesh, count = positions.length / 3;
  const colors = new Float32Array(count * 4), uv: number[] = [];
  // Read the real outside profile of each section, including narrowed ends.
  // The curved border must not be painted as a second rectangular footprint.
  const outer = new Map<number, number>();
  let left = Infinity, right = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = Number(positions[i]), z = Number(positions[i + 2]);
    outer.set(x, Math.min(outer.get(x) ?? Infinity, z));
    left = Math.min(left, x);
    right = Math.max(right, x);
  }
  for (let i = 0; i < positions.length; i += 3) {
    const x = Number(positions[i]), y = Number(positions[i + 1]), z = Number(positions[i + 2]);
    const p = offset(at, yaw, x, z), rgb = sample(p, uv);
    const sideM = z - (outer.get(x) ?? z);
    const endM = Math.min(start ? x - left : Infinity, end ? right - x : Infinity);
    const inward = Math.min(sideM - 1.02, endM - 0.12);
    if (inward > 0 && y >= rise - 1e-6) {
      const habitat = input.contextAt(p);
      const rain = habitat.wetness ?? 0.3, warmth = habitat.warmth ?? 0.48;
      const growth = Math.max(0, 1 - Math.max((habitat.snow ?? 0) * 1.9, (habitat.winter ?? 0) * 0.92));
      const care = Math.min(habitat.plantCover ?? 1, habitat.urbanDetail ?? 1);
      const patch = noise(seed ^ 40451, p.x + p.z * 0.34, p.z, 4.7);
      const tufts = noise(seed ^ 28883, p.x, p.z, 1.22);
      const spread = 1.9 + 0.42 * patch + 0.3 * tufts;
      const lawn = (1 - fade(inward, spread)) * growth * care * (0.53 + 0.11 * patch);
      // Damp managed ground, ordinary temperate growth and dry grass
      // share one ecotype continuum. No baked lighting or random global tint.
      const dry = Math.max(0, warmth - rain * 0.63);
      const turf = [
        0.104 + 0.079 * dry + 0.018 * tufts,
        0.203 + 0.031 * rain - 0.045 * dry + 0.028 * patch,
        0.069 + 0.028 * dry + 0.012 * tufts,
      ];
      for (let c = 0; c < 3; c++) {
        const base = Number(rgb[c]);
        colors[i / 3 * 4 + c] = base + (Number(turf[c]) - base) * lawn;
      }
      colors[i / 3 * 4 + 3] = 1;
    } else colors.set([rgb[0], rgb[1], rgb[2], 1], i / 3 * 4);
  }
  return {
    ...mesh, colors, color: white, roughness: 0.94, metallic: 0,
    groundProfile: "sod", surfaceMap: aggregate("soil", uv),
  };
}

/** @param meshes - Admitted promenade surfaces. Low river walks retain their prior
 * local turf. Street verges take the same ground finish across the whole bank.
 * Only the heel of the low river turf
 * receives the soil tint; the through walk and top of the turf are stock.
 * @param at - Built pivot. @param yaw - Signed heading. @param input - LOD
 * and climate sampling. @param surface - Real adjoining ground.
 * @param rise - Native top of the grass course above its heel in metres.
 * @returns No new draw or texture. The lowered heel gradually adopts the
 * surrounding colour while the old turf and its texture remain on top. */
export function featherPromenade(
  meshes: readonly GalleryMesh[], at: XZ, yaw: number, input: PageInput, surface: Surface, rise: number, start = false, end = false,
): readonly ProjectedMesh[] {
  if (!(surface instanceof LandSurface) || !(rise > 0)) return meshes;
  const soil = parcelPigment(surface, input), earth = aggregateTint("soil").map(linear);
  return meshes.map(m => {
    if (m.part !== "avenue-lawn" || m.material !== "garden-soil" || m.colors) return m;
    if (rise === 0.23) return streetPromenadeSoil(m, at, yaw, input, surface, rise, start, end);
    const colors = new Float32Array(m.positions.length / 3 * 4);
    const stock = m.surfaceMap;
    const base = m.color.map(linear);
    for (let i = 0; i < m.positions.length; i += 3) {
      const j = i / 3, blend = fade(Number(m.positions[i + 1]), rise);
      const p = offset(at, yaw, Number(m.positions[i]), Number(m.positions[i + 2]));
      const target = blend > 0 ? soil(p) : undefined;
      for (const c of [0, 1, 2] as const) {
        const value = base[c]!;
        const factor = target && stock ? linear(lawnTexel(stock, Number(stock.uv[2 * j]), Number(stock.uv[2 * j + 1]), c)) : 1;
        colors[4 * j + c] = target
          ? value + (Math.min(1, target[c] * earth[c]! / Math.max(0.1, factor)) - value) * blend
          : value;
      }
      colors[4 * j + 3] = 1;
    }
    return { ...m, color: white, colors };
  });
}
