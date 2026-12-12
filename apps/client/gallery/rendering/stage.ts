import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { Scene } from "@babylonjs/core/scene";
import type { ModelBounds } from "./bounds";

/** Fixed studio rigs; the same source material can be examined under every rig. */
const rigs = {
  studio: {
    sky: "#262e31",
    floor: "#51595b",
    key: "#fff0da",
    fill: "#d1e4ed",
    rim: "#d0e6df",
    direction: [0.38, -0.82, -0.46],
    power: 2.4,
    ambient: 0.85,
  },
  day: {
    sky: "#becdd0",
    floor: "#8c9690",
    key: "#fff2d5",
    fill: "#dbeaff",
    rim: "#fff8dc",
    direction: [-0.45, -0.82, -0.38],
    power: 2.5,
    ambient: 1.04,
  },
  dusk: {
    sky: "#493e4b",
    floor: "#59484b",
    key: "#ffad73",
    fill: "#9eaddf",
    rim: "#ffc28b",
    direction: [0.68, -0.47, -0.55],
    power: 2.7,
    ambient: 0.79,
  },
  night: {
    sky: "#1b2534",
    floor: "#283342",
    key: "#a1c6ff",
    fill: "#9cb0da",
    rim: "#bfcfff",
    direction: [0.2, -0.74, 0.64],
    power: 1.7,
    ambient: 0.66,
  },
} as const;

/** Screen-filtered grid integrated into the floor albedo, so it receives the same shadow
 * and fog as the floor. Local coordinates prevent precision loss on offset models. */
class GroundGrid extends MaterialPluginBase {
  /** Number of metric divisions across the finite receiver (zero hides it). */
  public repeats = 1;
  /** @param material - Stage-owned PBR receiver. */
  public constructor(material: PBRMaterial) {
    super(material, "GalleryGrid", 180, {}, true, true, true);
  }
  /** @returns Per-material float uniform, consumed on the GPU after a metric scale change. */
  public override getUniforms() {
    return {
      ubo: [{ name: "galleryRepeats", size: 1, type: "float" }],
      fragment: "uniform float galleryRepeats;",
    };
  }
  /** @param buffer - Babylon material buffer bound to the current submesh. */
  public override bindForSubMesh(buffer: UniformBuffer): void {
    buffer.updateFloat("galleryRepeats", this.repeats);
  }
  /** @param shaderType - Native shader stage. @returns Local grid coordinates and a filtered line mask. */
  public override getCustomCode(shaderType: string): Record<string, string> | null {
    const varying = "varying vec2 galleryFloor;";
    if (shaderType === "vertex")
      return {
        CUSTOM_VERTEX_DEFINITIONS: varying,
        CUSTOM_VERTEX_UPDATE_POSITION: "galleryFloor=positionUpdated.xz;",
      };
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: varying,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
      vec2 uv=galleryFloor*galleryRepeats;
      vec2 footprint=max(fwidth(uv),vec2(0.0001));
      vec2 edge=abs(fract(uv+0.5)-0.5)/footprint;
      float line=1.0-smoothstep(0.12,1.05,min(edge.x,edge.y));
      float fade=1.0-smoothstep(5.0,13.0,length(uv));
      float sampled=1.0-smoothstep(0.22,0.65,max(footprint.x,footprint.y));
      surfaceAlbedo*=1.0+step(0.5,galleryRepeats)*0.43*line*fade*sampled;
    `,
    };
  }
}
export type GalleryLight = keyof typeof rigs;

/** Create scene-owned lights and a shadow receiver with a distance-filtered metric grid.
 * @param scene - Right-handed inspection scene.
 * @returns Size and light controls; Babylon disposes the stage with the scene.
 */
export function createStage(scene: Scene) {
  const key = new DirectionalLight("Key", new Vector3(1, -2, -1), scene);
  const fill = new HemisphericLight("Sky", Vector3.Up(), scene);
  fill.groundColor = new Color3(0.42, 0.44, 0.45);
  const rim = new DirectionalLight("Edge", new Vector3(-0.68, -0.31, 0.66), scene);
  const ground = CreateGround("Floor", { width: 1, height: 1 }, scene);
  ground.isPickable = false;
  ground.receiveShadows = true;
  const surface = new PBRMaterial("Matte floor", scene);
  surface.metallic = 0;
  surface.roughness = 1;
  ground.material = surface;
  const grid = new GroundGrid(surface);
  let repeats = 1;
  let inSpace = false;
  const shadows = new ShadowGenerator(1024, key);
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  // Thin bevel facets otherwise re-sample their own shadow texel as fine stripes.
  shadows.bias = 0.0008;
  shadows.setDarkness(0.2);
  const shadowMap = shadows.getShadowMap();
  if (shadowMap) shadowMap.refreshRate = 0;
  let bounds: ModelBounds = { center: [0, 0, 0], size: [1, 1, 1], span: 1 };

  /** Shadow orthographic bounds are centred on the asset, including an offset local origin. */
  function positionLight(): void {
    key.position = Vector3.FromArray(bounds.center).subtract(key.direction.scale(bounds.span * 3));
    key.shadowFrustumSize = Math.hypot(...bounds.size) * 1.18 || 1;
    key.shadowMinZ = bounds.span * 0.05;
    key.shadowMaxZ = bounds.span * 7;
    shadows.normalBias = bounds.span * 0.0018;
    restLight.copyFrom(key.position);
    shadowMap?.resetRefreshCounter();
  }
  const restLight = Vector3.Zero();
  return {
    shadows,
    /** Live incident light used by opt-in scattering finishes. */
    key,
    /** @param space - Whether the built model is ungrounded. No pack name is inspected. */
    environment(space: boolean) {
      inSpace = space;
      key.shadowEnabled = !space;
    },
    /** @param box - The survey in horizontal root-relative metres. Include all
     * participants, otherwise a caster cut by a shadow-map edge becomes a long
     * stripe on the floor when the GPU clamps taps outside the map. */
    motion(box: ModelBounds) {
      bounds = box;
      shadows.frustumEdgeFalloff = 0.1;
      if (shadowMap) shadowMap.refreshRate = 1;
      positionLight();
    },
    /** @param delta - Horizontal camera travel in metres. Keep the light frustum on
     * the animated subject without sliding the world-space floor grid under its feet. */
    follow(delta: Vector3) {
      key.position.copyFrom(restLight).addInPlace(delta);
      shadowMap?.resetRefreshCounter();
    },
    /** @param box - Indexed bounds of the entire current asset in metres. */
    frame(box: ModelBounds): void {
      shadows.frustumEdgeFalloff = 0;
      if (shadowMap) shadowMap.refreshRate = 0;
      bounds = box;
      const bottom = box.center[1] - box.size[1] / 2 - box.span * 0.001;
      ground.position.set(box.center[0], bottom, box.center[2]);
      ground.scaling.set(box.span * 180, 1, box.span * 180);
      // Decade subdivisions keep line spacing meaningful when one switches from a tool to a site.
      const unit = 10 ** Math.floor(Math.log10(box.span / 2));
      const step = Math.ceil(box.span / (unit * 8)) * unit;
      repeats = ground.scaling.x / step;
      positionLight();
    },
    /** @param name - Selected light rig. @param intensity - Relative illumination with 1 as authored. */
    light(name: GalleryLight, intensity: number): void {
      const rig = rigs[name],
        sky = Color3.FromHexString(rig.sky);
      scene.clearColor = new Color4(sky.r, sky.g, sky.b, 1);
      if (inSpace) scene.clearColor = new Color4(0.002, 0.004, 0.01, 1);
      scene.fogColor = sky;
      scene.fogMode = inSpace ? Scene.FOGMODE_NONE : Scene.FOGMODE_EXP2;
      scene.fogDensity = 0.028 / bounds.span;
      key.direction = Vector3.FromArray(rig.direction).normalize();
      key.diffuse = Color3.FromHexString(rig.key);
      fill.diffuse = Color3.FromHexString(rig.fill);
      rim.diffuse = Color3.FromHexString(rig.rim);
      key.intensity = rig.power * intensity;
      fill.intensity = rig.ambient * intensity;
      if (inSpace) {
        // Bright key and a dark terminator, without any studio floor bounce.
        key.intensity = Math.max(2.2, rig.power) * intensity;
        fill.intensity = 0.025 * intensity;
      }
      rim.intensity = (inSpace ? 0.09 : 0.85) * intensity;
      surface.albedoColor = Color3.FromHexString(rig.floor).toLinearSpace();
      positionLight();
    },
    /** @param eyeY - Current camera height in asset coordinates. @param showGrid - Grid checkbox state. */
    visibility(eyeY: number, showGrid: boolean): void {
      const above = !inSpace && eyeY > ground.position.y;
      ground.setEnabled(above);
      grid.repeats = showGrid ? repeats : 0;
    },
  };
}
