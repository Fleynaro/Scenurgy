import { Constants } from "@babylonjs/core/Engines/constants";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";

/** Source data maps are linear and explicitly assigned; R alone never implies ambient occlusion. */
export interface GltfDataMaps {
  /** glTF metallicRoughnessTexture. Roughness = G, metallic = B. */ readonly mr?: RawTexture;
  /** glTF occlusionTexture. Only R is used, even with a separate RGB image. */ readonly ao?: RawTexture;
  /** Independent AO weight, not a multiplier on metallic or roughness. */ readonly occlusionStrength?: number;
}

/**
 * Create a single repeatable diagnostic texel. There is no URL, dynamic
 * loader or mip chain. Linear data must never be implicitly sRGB-decoded by
 * a hardware texture view; make that choice at allocation, not at draw time.
 * @param scene - Owner of this small reference resource and its disposal.
 * @param rgba - Unsigned normalized data channels, not tagged color bytes.
 */
export function makeDataSwatch(
  scene: Scene,
  rgba: readonly [number, number, number, number],
): RawTexture {
  if (!rgba.every((n) => Number.isInteger(n) && n >= 0 && n <= 255))
    throw new RangeError("Data swatch components must be bytes");
  const texture = RawTexture.CreateRGBATexture(
    Uint8Array.from(rgba),
    1,
    1,
    scene,
    false,
    false,
    Constants.TEXTURE_NEAREST_SAMPLINGMODE,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
    0,
    false,
  );
  texture.gammaSpace = false;
  return texture;
}

/**
 * Bind already resident, owner-local UV0 images on an unpublished PBR
 * material. Checks precede all mutations so a missing mapping or invalid
 * strength cannot leave a half-changed active binding. Never retag a texture:
 * it may also be leased by another material in this scene.
 */
export function bindGltfDataMaps(material: PBRMaterial, mesh: Mesh, maps: GltfDataMaps): void {
  const { mr, ao } = maps;
  const strength = maps.occlusionStrength ?? 1;
  if (!Number.isFinite(strength) || strength < 0 || strength > 1)
    throw new RangeError("Unsupported glTF occlusion strength");
  if (material.getScene() !== mesh.getScene())
    throw new RangeError("Data map render owner mismatch");
  for (const texture of [mr, ao]) {
    if (texture === undefined) continue;
    if (!mesh.isVerticesDataPresent(VertexBuffer.UVKind) || texture.coordinatesIndex !== 0)
      throw new RangeError("This binding requires actual UV0 geometry");
    // Babylon 8 reports gammaSpace=false for an sRGB hardware buffer, where
    // sampling still applies the sRGB transfer. Check both representation
    // paths before allowing a shared handle to act as linear data.
    const gpu = texture.getInternalTexture();
    if (
      texture.getScene() !== mesh.getScene() ||
      gpu === null ||
      texture.gammaSpace ||
      gpu._useSRGBBuffer ||
      texture.level !== 1
    )
      throw new RangeError("Expected an unscaled resident linear data texture in this scene");
  }
  const packed = mr !== undefined && mr === ao;
  material.metallicTexture = mr ?? null;
  material.useRoughnessFromMetallicTextureAlpha = false;
  material.useRoughnessFromMetallicTextureGreen = mr !== undefined;
  material.useMetallnessFromMetallicTextureBlue = mr !== undefined;
  material.useAmbientOcclusionFromMetallicTextureRed = packed;
  // When both semantic bindings cite one texture and UV set, one sampler
  // supplies all three channels. A distinct AO texture gets its own red
  // channel, never the luminance of a colored data image.
  material.ambientTexture = packed ? null : (ao ?? null);
  material.useAmbientInGrayScale = ao !== undefined && !packed;
  material.ambientTextureStrength = strength;
}
