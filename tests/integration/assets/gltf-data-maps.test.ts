import { expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { bindGltfDataMaps, makeDataSwatch } from "../../../apps/client/rendering/pbr-data-maps";

it("binds actual G/B material selectors and samples R only when AO was requested", () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const plane = CreatePlane("swatch", {}, scene);
    const surface = new PBRMaterial("gltf", scene);
    const data = makeDataSwatch(scene, [51, 153, 204, 17]);
    const separate = makeDataSwatch(scene, [25, 250, 90, 255]);
    // Independent expected channels: 153/255 = .6 and 204/255 = .8.
    // A=17 is deliberately unrelated: Babylon's default alpha selector must
    // be explicitly disabled rather than merely enabling its green selector.
    bindGltfDataMaps(surface, plane, { mr: data });
    expect(surface.metallicTexture).toBe(data);
    expect(surface.useRoughnessFromMetallicTextureAlpha).toBe(false);
    expect(surface.useRoughnessFromMetallicTextureGreen).toBe(true);
    expect(surface.useMetallnessFromMetallicTextureBlue).toBe(true);
    expect(surface.useAmbientOcclusionFromMetallicTextureRed).toBe(false);
    expect(surface.ambientTexture).toBeNull();

    // The same .2 red value is meaningful only after adding a logical AO
    // binding. A separate AO image must switch off this packed path.
    bindGltfDataMaps(surface, plane, { mr: data, ao: data, occlusionStrength: 0.5 });
    expect(surface.useAmbientOcclusionFromMetallicTextureRed).toBe(true);
    expect(surface.ambientTextureStrength).toBe(0.5);
    expect(surface.ambientTexture).toBeNull();
    bindGltfDataMaps(surface, plane, { mr: data, ao: separate });
    expect(surface.ambientTexture).toBe(separate);
    expect(surface.useAmbientInGrayScale).toBe(true);
    expect(surface.useAmbientOcclusionFromMetallicTextureRed).toBe(false);

    // Refuse bad geometry, color-space or strength before mutating the
    // previously complete material. Another instance retains its shared map.
    separate.gammaSpace = true;
    expect(() => {
      bindGltfDataMaps(surface, plane, { mr: separate });
    }).toThrow(/linear/);
    expect(() => {
      bindGltfDataMaps(surface, new Mesh("no-uv", scene), { mr: data });
    }).toThrow(/UV0/);
    expect(() => {
      bindGltfDataMaps(surface, plane, { mr: data, occlusionStrength: -1 });
    }).toThrow(/strength/);
    expect(surface.metallicTexture).toBe(data);
    expect(surface.ambientTexture).toBe(separate);
    expect(() => makeDataSwatch(scene, [0, 0, 255, 256])).toThrow(/bytes/);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
