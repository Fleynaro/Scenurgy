import type { EngineCapabilities } from "@babylonjs/core/Engines/engineCapabilities";
import type {
  GalleryStage,
  GalleryModel,
  GalleryBuilder,
  GalleryTextureQuality,
} from "@scenurgy/asset-sdk";

/** Local sampling and optional source-map resolution; never an authored setting. */
export type ViewingQuality = GalleryTextureQuality;

export function isViewingQuality(value: unknown): value is ViewingQuality {
  return value === "eco" || value === "standard" || value === "hd" || value === "ultra";
}

/** Resolve the actual source tier before allocating provider data. */
export function textureQualityFor(quality: ViewingQuality, maxEdge: number): ViewingQuality {
  if (maxEdge < 1024 || quality === "eco") return "eco";
  if (maxEdge < 2048 || quality === "standard") return "standard";
  if (maxEdge < 4096 || quality === "hd") return "hd";
  return "ultra";
}

export function highDetail(quality: ViewingQuality): boolean {
  return quality === "hd" || quality === "ultra";
}

const limits = {
  eco: { dpr: 1, pixels: 1_048_576, anisotropy: 2, shadow: 512 },
  standard: { dpr: 1.7, pixels: 2_359_296, anisotropy: 4, shadow: 1024 },
  hd: { dpr: 2, pixels: 4_194_304, anisotropy: 8, shadow: 2048 },
  ultra: { dpr: 3, pixels: 6_291_456, anisotropy: 16, shadow: 2048 },
} as const;

/** Resolve one independently bounded target, including extreme panoramic viewports.
 * @param quality - Local preference. Missing and malformed preferences stay on standard.
 * @param caps - Driver limits. A device without anisotropic filtering gets trilinear.
 * @param width - CSS width. @param height - CSS height. @param dpr - Physical pixel ratio.
 * @returns Effective samples per CSS pixel, shader budgets and target dimensions. */
export function sampling(
  quality: ViewingQuality | undefined,
  caps: Pick<
    EngineCapabilities,
    | "maxAnisotropy"
    | "maxRenderTextureSize"
    | "maxTextureSize"
    | "maxCubemapTextureSize"
    | "textureLOD"
    | "maxTexturesImageUnits"
  >,
  width: number,
  height: number,
  dpr: number,
) {
  const tier: ViewingQuality = isViewingQuality(quality) ? quality : "standard";
  const budget = limits[tier],
    edge = Math.max(1, Math.min(caps.maxRenderTextureSize, caps.maxTextureSize));
  const w = Math.max(1, width),
    h = Math.max(1, height);
  // Use the same scale on both axes. A DPR-only limit still permits an
  // unbounded allocation on an ultra-wide monitor or a giant export canvas.
  const scale = Math.min(
    budget.dpr,
    Number.isFinite(dpr) && dpr > 0 ? dpr : 1,
    edge / Math.max(w, h),
    Math.sqrt(budget.pixels / (w * h)),
  );
  return {
    tier,
    scale,
    shadow: Math.min(budget.shadow, 2 ** Math.floor(Math.log2(edge))),
    anisotropy: Math.max(1, Math.min(budget.anisotropy, caps.maxAnisotropy || 1)),
    // Refuse rather than emulate explicit specular mip lookups with three
    // fallback cube samplers on limited WebGL implementations.
    probe:
      tier !== "eco" &&
      caps.textureLOD &&
      caps.maxCubemapTextureSize >= 32 &&
      caps.maxTexturesImageUnits >= 8,
  } as const;
}

/** @param w - Admitted width. @param h - Admitted height.
 * @returns Exact uncompressed RGBA8 texel bytes including asymmetric mip tails.
 * This excludes driver alignment, depth targets, browser copies and CPU buffers. */
export function mipBytes(w: number, h: number): number {
  let bytes = 0;
  for (;;) {
    bytes += 4 * w * h;
    if (w === 1 && h === 1) return bytes;
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
  }
}

/** @param value - Unknown native projection data, not a path or code hook.
 * @param length - Exact number of coordinates, counting FOV where present.
 * @returns Whether every entry is finite. Sparse arrays are not points. */
function coordinates(value: unknown, length: number): boolean {
  if (!Array.isArray(value) || value.length !== length) return false;
  for (let i = 0; i < length; i++) {
    const entry: unknown = value[i];
    if (typeof entry !== "number" || !Number.isFinite(entry) || Math.abs(entry) > 1e9) return false;
  }
  return true;
}

/** @param value - Unknown packet field. @returns A boolean without widening
 * already typed readonly tuples into untyped array elements. */
function array(value: unknown): boolean {
  return Array.isArray(value);
}

/** @param source - Optional pack hint. The same guard runs before worker
 * transfer and at the public synchronous viewer boundary.
 * @returns A tiny whitelisted record, or a neutral fallback. A missing or
 * malformed suggestion must not discard an otherwise useful built model. */
export function admittedStage(source?: GalleryStage): GalleryStage | undefined {
  if (!source || typeof source !== "object") return;
  const { profile, floor, camera, sky, intensity, lights, elevation } = source;
  if (
    !["orbit", "deck", "interior", "landscape"].includes(profile) ||
    (elevation !== undefined && (!Number.isFinite(elevation) || Math.abs(elevation) > 1.45)) ||
    (floor !== undefined && !["matte", "panel", "earth", "none"].includes(floor)) ||
    (sky !== undefined && !["stars", "day", "none"].includes(sky)) ||
    (intensity !== undefined && (!Number.isFinite(intensity) || intensity < 0.25 || intensity > 2))
  )
    return;
  const air = source.atmosphere;
  if (
    air !== undefined &&
    (Object.is(air, null) ||
      typeof air !== "object" ||
      profile !== "landscape" ||
      (sky !== undefined && sky !== "day") ||
      !Number.isFinite(air.phase) ||
      air.phase < 0 ||
      air.phase > 1 ||
      !Number.isFinite(air.visibility) ||
      air.visibility < 1 ||
      air.visibility > 1e6 ||
      (air.cloudCover !== undefined && (!Number.isFinite(air.cloudCover) || air.cloudCover < 0 || air.cloudCover > 1)))
  )
    return;
  if(source.cameraNear!==undefined&&(!camera||!Number.isFinite(source.cameraNear)||source.cameraNear<.001||source.cameraNear>20))return;
  if (camera !== undefined) {
    if (!coordinates(camera, 7)) return;
    const [x, y, z, a, b, c, fov] = camera;
    // ArcRotate uses a vertical axis: directly overhead is allowed but a
    // zero-length ray leaves the orbit undefined. Reject implausible lenses.
    const eyeDistance=Math.hypot(x-a,y-b,z-c);
    if (eyeDistance < 1e-5 || fov < 0.02 || fov > 2.75 || (source.cameraNear!==undefined&&source.cameraNear>=eyeDistance*.5)) return;
  }
  if (lights !== undefined) {
    if (!array(lights) || lights.length > 2) return;
    const names = new Set<string>();
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      if (l?.id !== undefined) {
        if (
          typeof l.id !== "string" ||
          !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u.test(l.id) ||
          names.has(l.id)
        )
          return;
        names.add(l.id);
      }
      if (
        !l ||
        !coordinates(l.at, 3) ||
        (l.beam !== undefined &&
          (Object.is(l.beam, null) ||
            !coordinates(l.beam.direction, 3) ||
            Math.hypot(...l.beam.direction) < 1e-6 ||
            !Number.isFinite(l.beam.angle) ||
            l.beam.angle < 0.02 ||
            l.beam.angle >= Math.PI)) ||
        !Number.isInteger(l.color) ||
        l.color < 0 ||
        l.color > 0xffffff ||
        !Number.isFinite(l.range) ||
        l.range <= 0 ||
        l.range > 1e6 ||
        !Number.isFinite(l.intensity) ||
        l.intensity < 0 ||
        l.intensity > 1e6
      )
        return;
    }
  }
  return {
    profile,
    ...(sky && { sky }),
    ...(air && { atmosphere: { phase: air.phase, visibility: air.visibility,
      ...(air.cloudCover !== undefined && { cloudCover: air.cloudCover }) } }),
    ...(elevation !== undefined && { elevation }),
    ...(floor && { floor }),
    ...(intensity !== undefined && { intensity }),
    ...(camera && { camera: [...camera] }),
    ...(source.cameraNear!==undefined&&{cameraNear:source.cameraNear}),
    ...(lights && {
      lights: lights.map(({ id, at, color, range, intensity, beam }) => ({
        ...(id && { id }),
        at: [...at] as const,
        ...(beam && { beam: { direction: [...beam.direction] as const, angle: beam.angle } }),
        color,
        range,
        intensity,
      })),
    }),
  };
}

/** @param model - Complete provider projection.
 * @param card - Optional trusted catalog metadata, not director text.
 * @returns Shared contextual treatment. An authored stock has first choice;
 * unknown cards stand on a simple deck, with neutral inspection always one
 * toggle away. Explicit skies never overlap a supplied background shell. */
export function stageFor(
  model: GalleryModel,
  card?: Pick<GalleryBuilder, "category" | "tags">,
): GalleryStage {
  const hint = admittedStage(model.stage);
  if (model.presentation === "space" && model.meshes.some((draw) => draw.background))
    return { ...(hint ?? { profile: "orbit" }), sky: "none" };
  if (hint) return hint;
  if (model.presentation === "space") return { profile: "orbit", sky: "stars" };
  const roles = card ? [card.category, ...card.tags].join(" ") : "";
  if (/\b(?:levels?|corridors?|hallways?|rooms?|interiors?)\b/iu.test(roles))
    return { profile: "interior" };
  if (
    /\b(?:outdoors?|landscapes?|architecture|terrain|vegetation|nature|structures?)\b/iu.test(roles)
  )
    return { profile: "landscape" };
  return { profile: "deck", floor: "matte" };
}
