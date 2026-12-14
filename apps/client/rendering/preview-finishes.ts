import { StoneDetail } from "./stone-detail";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { createSurfacePalette } from "@scenurgy/asset-runtime";
import type { SurfaceLookup, SurfaceProfile } from "@scenurgy/asset-runtime";
import type { Scene } from "@babylonjs/core/scene";

/** Resolved preview finish values; renderer owns the actual PBR material. */
interface PreviewFinish {
  /** sRGB display color, converted once for the linear albedo input. */ readonly srgb: string;
  /** Microfacet roughness in the Babylon metallic workflow. */ readonly roughness: number;
  /** Metalness of the exact preview treatment. */ readonly metallic?: number;
  /** Optional authored sRGB emission, converted once for the shader. */ readonly emission?: string;
  /** Small procedural modulation bound to the asset-space surface. */ readonly detail?:
    | "stone"
    | "wood"
    | "leather";
}

const finishes: Readonly<Record<string, PreviewFinish>> = Object.freeze({
  "rock:neutralStone": { srgb: "#bcb0a1", roughness: 0.87, detail: "stone" },
});

// Studio and a recovered World use the same recipe symbols and adapter. The
// stage floor, unlike the pack swatches, already specifies scene-linear RGB.
const palette = createSurfacePalette([
  ...Object.entries(finishes).map(
    ([appearance, finish]): SurfaceProfile => ({
      appearance,
      version: 1,
      albedo: { space: "srgb8", hex: finish.srgb },
      metallic: finish.metallic ?? 0,
      roughness: finish.roughness,
      ...(finish.emission === undefined
        ? {}
        : { emission: { space: "srgb8", hex: finish.emission } }),
    }),
  ),
  {
    appearance: "studio:floor",
    version: 1,
    albedo: { space: "linear", rgb: [0.23, 0.235, 0.24] },
    metallic: 0,
    roughness: 0.93,
  },
]);

/**
 * Keep the grain in construction coordinates. Placed instances may share
 * one material even when their owners have different positions and rotations.
 * This code augments Babylon's PBR albedo stage and preserves its BRDF.
 */
class PreviewFinishDetail extends MaterialPluginBase {
  /** @param material - Main renderer owns this material. @param detail - Fixed trusted shader variant. */
  public constructor(
    material: PBRMaterial,
    private readonly detail: "wood" | "leather",
  ) {
    super(material, "ScenurgyPreviewFinish", 100, {}, true, true, true);
  }

  /** @param shaderType - Babylon compilation stage. @returns Trusted GLSL snippet or no injection. */
  public override getCustomCode(shaderType: string): Record<string, string> | null {
    const local = "varying vec3 vScenurgyLocal;";
    if (shaderType === "vertex")
      return {
        CUSTOM_VERTEX_DEFINITIONS: local,
        // Positions already incorporate individual joinery offsets. Sample before
        // applying the parent pose so a world transform cannot slide the grain.
        CUSTOM_VERTEX_UPDATE_POSITION: "vScenurgyLocal = positionUpdated;",
      };
    if (shaderType !== "fragment") return null;
    const noise = `
      float scenurgyFinishHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float scenurgyFinishNoise(vec2 p) {
        vec2 cell = floor(p);
        vec2 t = fract(p);
        t = t * t * (3.0 - 2.0 * t);
        return mix(mix(scenurgyFinishHash(cell), scenurgyFinishHash(cell + vec2(1.0, 0.0)), t.x),
                   mix(scenurgyFinishHash(cell + vec2(0.0, 1.0)), scenurgyFinishHash(cell + vec2(1.0, 1.0)), t.x), t.y);
      }
    `;
    const code =
      this.detail === "wood"
        ? `
      vec3 previewPosition = vScenurgyLocal;
      float crossGrain = previewPosition.x * 0.83 + previewPosition.z * 0.42;
      float longGrain = previewPosition.y + previewPosition.z * 0.24;
      float warp = scenurgyFinishNoise(vec2(crossGrain * 11.0, longGrain * 5.0));
      vec2 grainUV = vec2(crossGrain * 94.0 + warp * 2.8, longGrain * 10.0);
      float visibleGrain = 1.0 - smoothstep(0.12, 0.6, length(fwidth(grainUV)));
      float fine = scenurgyFinishNoise(grainUV) - 0.5;
      float broad = scenurgyFinishNoise(vec2(crossGrain * 24.0 + warp, longGrain * 6.0)) - 0.5;
      surfaceAlbedo *= 1.0 + broad * 0.20 + fine * visibleGrain * 0.13;
    `
        : `
      vec3 previewPosition = vScenurgyLocal;
      vec2 grainUV = vec2(previewPosition.x, previewPosition.y + previewPosition.z * 0.91) * 44.0;
      float mottle = scenurgyFinishNoise(grainUV) - 0.5;
      surfaceAlbedo *= 1.0 + mottle * 0.07 * (1.0 - smoothstep(0.17, 0.65, length(fwidth(grainUV))));
    `;
    // Suppress detail above viewport sampling resolution. High-frequency
    // periodic bands made the earlier near and side captures visibly alias.
    return { CUSTOM_FRAGMENT_DEFINITIONS: local + noise, CUSTOM_FRAGMENT_UPDATE_ALBEDO: code };
  }
}

/**
 * @param appearance - Resolved stable slot appearance from prepared construction.
 * @param scene - Owning isolated renderer. Scene disposal releases its finishes.
 * @param linked - Optional presentation-only factors from the exact recipient catalog.
 * @returns Shared-on-demand material for every part with this finish.
 */
export function makePreviewFinish(
  appearance: string,
  scene: Scene,
  linked?: SurfaceLookup,
): PBRMaterial {
  const external = linked?.(appearance);
  if (external && (Object.hasOwn(finishes, appearance) || appearance === "studio:floor"))
    throw new RangeError("Cannot replace a retained preview surface profile");
  const surface = external ?? palette(appearance);
  const material = new PBRMaterial(appearance, scene);
  // Color3 is a linear factor at this boundary. Calling toLinearSpace again
  // would darken an already-linear input and also corrupt the floor swatch.
  material.albedoColor = new Color3(...surface.albedo);
  material.emissiveColor = new Color3(...surface.emission);
  material.metallic = surface.metallic;
  material.roughness = surface.roughness;
  const detail = finishes[appearance]?.detail;
  if (detail === "stone") new StoneDetail(material);
  else if (detail !== undefined) new PreviewFinishDetail(material, detail);
  return material;
}
