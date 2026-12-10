import { Color3 } from "@babylonjs/core/Maths/math.color";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Scene } from "@babylonjs/core/scene";

/** Resolved preview finish values; renderer owns the actual PBR material. */
interface PreviewFinish {
  /** sRGB display color, converted once for the linear albedo input. */ readonly srgb: string;
  /** Microfacet roughness in the Babylon metallic workflow. */ readonly roughness: number;
  /** Metalness of the exact preview treatment. */ readonly metallic?: number;
  /** Optional authored sRGB emission, converted once for the shader. */ readonly emission?: string;
  /** Small procedural modulation bound to the asset-space surface. */ readonly detail?:
    | "wood"
    | "leather";
}

const finishes: Readonly<Record<string, PreviewFinish>> = Object.freeze({
  "interior:oakOil": { srgb: "#ac7344", roughness: 0.44, detail: "wood" },
  "interior:walnutOil": { srgb: "#70452e", roughness: 0.46, detail: "wood" },
  "interior:saddleLeather": { srgb: "#944426", roughness: 0.61, detail: "leather" },
  "atlas:surveyEnamel": { srgb: "#9eafb6", roughness: 0.34, metallic: 0.27 },
  "atlas:rescueEnamel": { srgb: "#a93e2b", roughness: 0.33, metallic: 0.22 },
  "atlas:ochreCargo": { srgb: "#b8662e", roughness: 0.43, metallic: 0.15 },
  "atlas:arcticCargo": { srgb: "#d1c6a5", roughness: 0.46, metallic: 0.16 },
  "atlas:alloy": { srgb: "#5d6973", roughness: 0.38, metallic: 0.66 },
  "atlas:glass": { srgb: "#34666c", roughness: 0.2, metallic: 0.38 },
  "atlas:emitter": { srgb: "#409e9e", roughness: 0.32, metallic: 0.29, emission: "#39a4a2" },
});

/**
 * Vary albedo on the stable local construction axes. The preview asset stays
 * at the frame origin, so the world position varying equals its asset frame.
 * This code augments Babylon's PBR albedo stage and preserves its BRDF.
 */
class PreviewFinishDetail extends MaterialPluginBase {
  /** @param material - Main renderer owns this material. @param detail - Fixed trusted shader variant. */
  public constructor(
    material: PBRMaterial,
    private readonly detail: NonNullable<PreviewFinish["detail"]>,
  ) {
    super(material, "ScenurgyPreviewFinish", 100, {}, true, true, true);
  }

  /** @param shaderType - Babylon compilation stage. @returns Trusted GLSL snippet or no injection. */
  public override getCustomCode(shaderType: string): Record<string, string> | null {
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
      vec3 previewPosition = vPositionW;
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
      vec3 previewPosition = vPositionW;
      vec2 grainUV = vec2(previewPosition.x, previewPosition.y + previewPosition.z * 0.91) * 44.0;
      float mottle = scenurgyFinishNoise(grainUV) - 0.5;
      surfaceAlbedo *= 1.0 + mottle * 0.07 * (1.0 - smoothstep(0.17, 0.65, length(fwidth(grainUV))));
    `;
    // Suppress detail above viewport sampling resolution. High-frequency
    // periodic bands made the earlier near and side captures visibly alias.
    return { CUSTOM_FRAGMENT_DEFINITIONS: noise, CUSTOM_FRAGMENT_UPDATE_ALBEDO: code };
  }
}

/**
 * @param appearance - Resolved stable slot appearance from prepared construction.
 * @param scene - Owning isolated renderer. Scene disposal releases its finishes.
 * @returns Shared-on-demand material for every part with this finish.
 */
export function makePreviewFinish(appearance: string, scene: Scene): PBRMaterial {
  const finish = finishes[appearance];
  if (finish === undefined) throw new RangeError("Preview appearance has no renderer binding");
  const material = new PBRMaterial(appearance, scene);
  material.albedoColor = Color3.FromHexString(finish.srgb).toLinearSpace();
  material.metallic = finish.metallic ?? 0;
  material.roughness = finish.roughness;
  if (finish.emission !== undefined)
    material.emissiveColor = Color3.FromHexString(finish.emission).toLinearSpace();
  if (finish.detail !== undefined) new PreviewFinishDetail(material, finish.detail);
  return material;
}
