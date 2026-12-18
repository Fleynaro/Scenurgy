import { Engine } from "@babylonjs/core/Engines/engine";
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
import type { GalleryStage } from "@scenurgy/asset-sdk";
import type { sampling } from "./quality";
import type { OrbitLook } from "./stars";
import { skyCycle } from "./sky-cycle";
import { contextHost, horizonTint } from "./context";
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

// All frequencies are relative to one framing span, not screen pixels. The
// two high bands disappear at grazing angles *before* aliasing. Scalar hashes
// avoid samplers and extra meshes; this is reflectance only, never lighting.
const earthPigment = `
  vec4 gallerySeeds(vec2 cell) {
    vec4 a=fract(cell.x*.1031 + cell.y*.11369 + vec4(0.,.1031,.11369,.21679));
    a*=a+33.33;
    return fract(a*(a+a));
  }
  float galleryPatch(vec2 q) {
    vec2 u=fract(q);
    u=u*u*(3.-2.*u);
    vec4 n=gallerySeeds(floor(q));
    return mix(mix(n.x,n.y,u.x),mix(n.z,n.w,u.x),u.y)-.5;
  }
  vec3 galleryEarth(vec2 p,float tier) {
    vec2 pixel=fwidth(p);
    float footprint=max(pixel.x,pixel.y);
    // Long-scale moisture and clustered bare soil. Rotate the second field
    // relative to the first to suppress a visible orthogonal lattice.
    float moisture=galleryPatch(p*5.7);
    vec2 bed=mat2(.8,.6,-.6,.8)*p;
    float humus=galleryPatch(bed*27.);
    float cover=smoothstep(-.25,.26,moisture+.48*humus);
    vec3 tint=mix(vec3(1.06,.94,.86),vec3(.68,1.,.52),cover);
    tint*=1.+.15*humus;
    if(tier>2.5){
      // Patchy roots and mineral grains. Stable local coordinates follow the
      // model around the turntable and never swim when the camera zooms.
      float grit=galleryPatch(p*103.+vec2(humus,moisture));
      tint*=1.+grit*.47*(1.-smoothstep(.56,1.7,footprint*103.));
    }
    if(tier>3.5){
      // Sparse leaf-shaped flecks in the HD receiver. They vary in lean,
      // length and hue and are analytically filtered within their own cell.
      vec2 q=mat2(.96,-.28,.28,.96)*p*144.;
      vec4 r=gallerySeeds(floor(q));
      vec2 s=fract(q)-.5;
      s.x+=(r.y-.5)*s.y;
      float edge=length(vec2(s.x*2.5,s.y));
      float aa=clamp(footprint*60.,.015,.48);
      float leaf=1.-smoothstep(.24+.1*r.w-aa,.24+.1*r.w+aa,edge);
      float visible=1.-smoothstep(.35,1.38,footprint*144.);
      tint+=visible*leaf*(.12+.88*cover)*(r.x-.43)*vec3(.85,.87,.49);
    }
    return tint;
  }
`;

/** Screen-filtered grid integrated into the floor albedo, so it receives the same shadow
 * and fog as the floor. Local coordinates prevent precision loss on offset models. */
class GroundGrid extends MaterialPluginBase {
  /** Number of metric divisions across the finite receiver (zero hides it). */
  public repeats = 1;
  /** Receiver: 0 matte, 1 machined panel, 2/3/4 outdoor soil by quality tier. */
  public stock = 0;
  /** Display-space horizon and mix strength. Do not tone-map the clear
   * colour twice: the sky and clear colour are already display encoded. */
  public readonly horizon = new Color4(0, 0, 0, 0);
  /** @param material - Stage-owned PBR receiver. */
  public constructor(material: PBRMaterial) {
    super(material, "GalleryGrid", 180, {}, true, true, true);
  }
  /** @returns Per-material float uniform, consumed on the GPU after a metric scale change. */
  public override getUniforms() {
    return {
      ubo: [
        { name: "galleryFloorState", size: 2, type: "vec2" },
        { name: "galleryHorizon", size: 4, type: "vec4" },
      ],
      fragment: "uniform vec2 galleryFloorState; uniform vec4 galleryHorizon;",
    };
  }
  /** @param buffer - Babylon material buffer bound to the current submesh. */
  public override bindForSubMesh(buffer: UniformBuffer): void {
    buffer.updateFloat2("galleryFloorState", this.repeats, this.stock);
    buffer.updateFloat4(
      "galleryHorizon",
      this.horizon.r,
      this.horizon.g,
      this.horizon.b,
      this.horizon.a,
    );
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
      CUSTOM_FRAGMENT_DEFINITIONS: varying + earthPigment,
      // Fade only the receiver, never the actual model. A distance-based
      // PBR fog would also soften the subject, then cross ACES before
      // meeting the unlit sky, leaving a black seam at the floor edge.
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
      finalColor.rgb=mix(finalColor.rgb,galleryHorizon.rgb,
        galleryHorizon.a*smoothstep(.012,.082,length(galleryFloor)));
      `,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
      float galleryRepeats=galleryFloorState.x;
      // Work in units of the actual subject span. The pattern describes
      // pigment / panel layout only. Every shadow is from the live key.
      if(galleryFloorState.y>.5){
        vec2 p=galleryFloor*180.;
        if(galleryFloorState.y<1.5){
          vec2 cell=p*vec2(2.1,3.5);
          cell.x+=.5*mod(floor(cell.y),2.);
          vec2 gap=abs(fract(cell+.5)-.5);
          vec2 pixel=max(fwidth(p)*vec2(2.1,3.5),vec2(.0001));
          vec2 seam=1.-smoothstep(vec2(.001),pixel+.003,gap);
          float fine=1.-smoothstep(.06,.38,max(pixel.x,pixel.y));
          float tile=fract(dot(floor(cell),vec2(.138,.764)));
          float band=1.-smoothstep(.004,.004+max(.0001,fwidth(p.x)),abs(abs(p.x)-.71));
          surfaceAlbedo=mix(surfaceAlbedo*(.9+fine*((tile-.5)*.19-.46*max(seam.x,seam.y))),vec3(.41,.24,.072),band*fine);
        }else{
          surfaceAlbedo*=galleryEarth(p,galleryFloorState.y);
        }
      }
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
  let floor: GalleryStage["floor"] = "matte";
  // Do not reserve a full shadow atlas before admitting a subject, or for
  // unshadowed backgrounds. Babylon keeps a tiny lease for the caster list.
  const engine = scene.getEngine();
  const shadows = new ShadowGenerator(
    1,
    key,
    false,
    null,
    engine instanceof Engine && engine.webGLVersion >= 2,
  );
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  // Thin bevel facets otherwise re-sample their own shadow texel as fine stripes.
  shadows.bias = 0.0008;
  shadows.setDarkness(0.2);
  const host = contextHost(scene, key);
  let hints: GalleryStage | undefined;
  let shadowMap = shadows.getShadowMap();
  if (shadowMap) shadowMap.refreshRate = 0;
  let bounds: ModelBounds = { center: [0, 0, 0], size: [1, 1, 1], span: 1 };

  /** Shadow orthographic bounds are centred on the asset, including an offset local origin. */
  function positionLight(): void {
    key.position = Vector3.FromArray(bounds.center).subtract(key.direction.scale(bounds.span * 3));
    key.shadowFrustumSize = Math.hypot(...bounds.size) * 1.18 || 1;
    key.shadowMinZ = bounds.span * 0.05;
    key.shadowMaxZ = bounds.span * 7;
    shadows.normalBias = (bounds.span * (hints ? 0.85 : 1.8432)) / shadows.mapSize;
    restLight.copyFrom(key.position);
    shadowMap?.resetRefreshCounter();
  }
  const restLight = Vector3.Zero();
  let receiverSkin = 0;
  // In contrast to exposure, this describes the observer's actual time of
  // day. A dim studio lamp must not turn all virtual windows into night shots.
  let roomNight = 0;
  return {
    setPracticalPower: host.setPracticalPower.bind(host),
    resetPracticalPower: host.resetPracticalPower.bind(host),
    shadows,
    /** Contact datum of the current horizontal receiver, not the mesh visibility
     * flag. Looking up from beneath hides its pixels, not its support. Keep the
     * same tiny clearance as an untouched preview to prevent z-fighting. */
    get supportY() {
      return floor === "none" ? undefined : ground.position.y + receiverSkin;
    },
    /** Live incident light used by opt-in scattering finishes. */
    key,
    fill,
    rim,
    /** @returns Night weight for facade lighting in the current environment. */
    night: () => roomNight,
    /** @param space - Legacy ungrounded projection, e.g. a supplied cosmos.
     * @param context - Optional admitted presentation; no pack names or roles.
     * @param quality - Bounded host preferences, never a builder input.
     * @param orbit - Optional intrinsic palette for the implicit orbit horizon. */
    environment(
      space: boolean,
      context: GalleryStage | undefined,
      quality: ReturnType<typeof sampling>,
      orbit?: OrbitLook,
    ) {
      // Older cards used presentation:"space" simply to remove the
      // receiver under thin interior floors. Keep their ungrounded geometry
      // but do not impose a night sky or near-zero fill on an indoor shot.
      inSpace = space && (!context || context.profile === "orbit");
      floor =
        context?.floor ??
        (context?.profile === "deck"
          ? "panel"
          : context?.profile === "landscape"
            ? "earth"
            : space || context?.profile === "orbit" || context?.profile === "interior"
              ? "none"
              : "matte");
      hints = context;
      key.shadowEnabled = !space;
      // Preserve the static one-shot shadow policy and caster list when
      // Babylon recreates the target. Never retain a disposed RTT reference.
      const target = space ? 1 : quality.shadow;
      if (shadows.mapSize !== target) {
        const refresh = shadowMap?.refreshRate ?? 0;
        shadows.mapSize = target;
        shadowMap = shadows.getShadowMap();
        if (shadowMap) shadowMap.refreshRate = refresh;
      }
      shadows.filteringQuality =
        quality.tier === "eco" ? ShadowGenerator.QUALITY_LOW : ShadowGenerator.QUALITY_MEDIUM;
      host.apply(context, quality.probe, orbit);
      // Four simultaneous lights is the default PBR shader budget. A second
      // authored practical displaces the studio edge rather than passing five.
      rim.setEnabled((context?.lights?.length ?? 0) < 2);
      const soilTier =
        quality.tier === "hd" || quality.tier === "ultra" ? 4 : quality.tier === "standard" ? 3 : 2;
      grid.stock = floor === "panel" ? 1 : floor === "earth" ? soilTier : 0;
    },
    /** @returns Workbench resources independent of model vertices and parts. */
    stats() {
      const cost = host.stats();
      return {
        ...cost,
        stageDraws: cost.stageDraws + Number(ground.isEnabled()),
        shadowSize: shadows.mapSize,
        shadowEnabled: key.shadowEnabled,
      };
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
      receiverSkin = box.span * 0.001;
      const bottom = box.center[1] - box.size[1] / 2 - receiverSkin;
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
      roomNight = name === "night" ? 1 : name === "dusk" ? 0.47 : 0;
      const profile = hints?.profile;
      intensity *= hints?.intensity ?? 1;
      const rig = rigs[name],
        sky = Color3.FromHexString(rig.sky);
      scene.clearColor = new Color4(sky.r, sky.g, sky.b, 1);
      if (profile === "interior") scene.clearColor = new Color4(0.048, 0.064, 0.081, 1);
      if (profile === "deck") scene.clearColor = new Color4(0.15, 0.18, 0.21, 1);
      if (profile === "orbit" || inSpace) scene.clearColor = new Color4(0.002, 0.004, 0.01, 1);
      scene.fogColor = sky;
      scene.fogMode = inSpace || hints ? Scene.FOGMODE_NONE : Scene.FOGMODE_EXP2;
      scene.fogDensity = 0.028 / bounds.span;
      key.direction = Vector3.FromArray(rig.direction).normalize();
      key.diffuse = Color3.FromHexString(rig.key);
      const daylight =
        hints?.sky === "day" || (profile === "landscape" && hints?.sky === undefined);
      const horizon = daylight ? horizonTint.multiply(key.diffuse) : scene.clearColor;
      grid.horizon.set(horizon.r, horizon.g, horizon.b, hints ? 1 : 0);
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
      if (profile === "interior") {
        // A closed overhead shell naturally occludes the directional key.
        // Leave space for two independent finite ceiling/desk sources.
        key.intensity *= 0.78;
        fill.intensity *= 0.84;
        rim.intensity *= 0.49;
      } else if (profile === "orbit") {
        key.direction.set(0.65, -0.73, -0.25).normalize();
        if (name !== "studio") key.direction = Vector3.FromArray(rig.direction).normalize();
        key.intensity = rig.power * 1.27 * intensity;
        fill.intensity = 0.26 * intensity;
        rim.intensity = 0.38 * intensity;
      } else if (profile === "landscape") {
        fill.intensity *= 0.71;
        rim.intensity *= 0.65;
      }
      const groundTint = floor === "earth" ? "#737359" : floor === "panel" ? "#484f59" : rig.floor;
      surface.albedoColor = Color3.FromHexString(groundTint).toLinearSpace();
      surface.roughness = floor === "panel" ? 0.47 : 1;
      surface.metallic = floor === "panel" ? 0.24 : 0;
      // Explicit opt-in only. All affected values (including the sky and
      // fog state) are assigned above for ordinary cards on every switch.
      if (hints?.atmosphere) {
        const { phase, visibility } = hints.atmosphere;
        const cycle = skyCycle(phase);
        roomNight = phase;
        scene.fogMode = Scene.FOGMODE_EXP2;
        scene.fogDensity = 1 / visibility;
        scene.fogColor = cycle.air;
        const h = cycle.horizon;
        scene.clearColor = new Color4(h.r, h.g, h.b, 1);
        grid.horizon.set(h.r, h.g, h.b, 1);
        key.direction = cycle.direction;
        key.diffuse = cycle.tint;
        key.intensity *= cycle.lightScale;
        fill.diffuse = cycle.fill;
        fill.intensity *= cycle.bounce;
        rim.diffuse = cycle.fill;
        rim.intensity *= cycle.bounce;
        intensity *= cycle.bounce;
        // A cloud sheet broadens incident daylight rather than baking a darker facade.
        const cover = (hints.atmosphere.cloudCover ?? 0) * (1 - phase);
        if (cover) { key.intensity *= 1 - .40 * cover; fill.intensity *= 1 + .38 * cover;
          rim.intensity *= 1 - .37 * cover; key.diffuse = Color3.Lerp(key.diffuse, new Color3(.97,.982,1),cover*.84); }
      }
      host.light(intensity);
      positionLight();
    },
    /** @param eye - Camera in asset coordinates. @param far - Current far clip.
     * @param perspective - No camera shell in engineering elevations.
     * @param showGrid - Grid checkbox state. */
    visibility(eye: Vector3, far: number, perspective: boolean, showGrid: boolean): void {
      host.follow(eye, far, perspective);
      const above = floor !== "none" && eye.y > ground.position.y;
      ground.setEnabled(above);
      grid.repeats = showGrid ? repeats : 0;
    },
  };
}
