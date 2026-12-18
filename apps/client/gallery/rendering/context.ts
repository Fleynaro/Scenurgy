import { Light } from "@babylonjs/core/Lights/light";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
import { RawCubeTexture } from "@babylonjs/core/Materials/Textures/rawCubeTexture";
import "@babylonjs/core/Materials/Textures/baseTexture.polynomial";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CubeMapToSphericalPolynomialTools } from "@babylonjs/core/Misc/HighDynamicRange/cubemapToSphericalPolynomial";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { GalleryStage } from "@scenurgy/asset-sdk";
import { cycleSky, skyCycle } from "./sky-cycle";
import { createStars, type OrbitLook } from "./stars";
import { mipBytes } from "./quality";

const probeSize = 32;
/** Same output colour at grazing incidence on sky and finite receiver. */
export const horizonTint = new Color3(0.78, 0.83, 0.85);

/** A small analytic incident radiance field for the *environment*, never
 * painted on the object. Babylon takes the diffuse spherical harmonics and
 * samples filtered reflection mips at a roughness-dependent angle. A broad
 * skylight and two softboxes supply moving highlights on curved conductors.
 * The separate key and practicals remain ordinary direct lights.
 * @param scene - Current Models workbench. @param profile - Shared stage family.
 * @returns Single scene-local linear RGBA8 cube, released by the host. */
function softbox(scene: Scene, profile: GalleryStage["profile"]): RawCubeTexture {
  const indoor = profile === "deck" || profile === "interior",
    airborne = profile === "orbit";
  // Face order and handedness match WebGL's +X,-X,+Y,-Y,+Z,-Z cubemap
  // directions. Generate in linear space so hardware mip averaging is linear.
  const faces = Array.from({ length: 6 }, (_, face) => {
    const data = new Uint8Array(probeSize * probeSize * 4);
    for (let row = 0; row < probeSize; row++)
      for (let column = 0; column < probeSize; column++) {
        const u = ((column + 0.5) * 2) / probeSize - 1,
          v = ((row + 0.5) * 2) / probeSize - 1;
        const sign = face % 2 ? -1 : 1,
          inv = 1 / Math.sqrt(1 + u * u + v * v);
        const x = (face < 2 ? sign : face < 4 ? u : sign * u) * inv;
        const y = (face < 2 || face >= 4 ? -v : sign) * inv;
        const z = (face < 2 ? -sign * u : face < 4 ? sign * v : sign) * inv;
        const horizon = Math.max(0, 0.5 + y * 0.5);
        const sky = airborne
          ? 0.014 + 0.16 * Math.max(0, -y)
          : indoor
            ? 0.048 + 0.145 * horizon
            : 0.12 + 0.35 * horizon;
        const strip = indoor
          ? Math.max(0, 1 - Math.abs(Math.abs(x) - 0.42) * 10) * Math.max(0, y + 0.2)
          : 0;
        const window =
          Math.max(0, 1 - Math.abs(y - 0.24) * 3.1) *
          Math.max(0, -z) *
          Math.max(0, 1 - Math.abs(x + 0.35) * 1.85);
        const power = sky + 0.69 * strip + 0.8 * window;
        const i = (row * probeSize + column) * 4;
        data[i] = Math.min(255, Math.round(255 * (0.83 * power + 0.08 * strip)));
        data[i + 1] = Math.min(255, Math.round(255 * 0.93 * power));
        data[i + 2] = Math.min(255, Math.round(255 * power));
        data[i + 3] = 255;
      }
    return data;
  });
  const cube = new RawCubeTexture(scene, faces, probeSize, undefined, undefined, true);
  cube.name = "Gallery incident radiance";
  cube.gammaSpace = false;
  // Use the original six arrays; never read the GPU back or wait for network
  // textures while the first material is being compiled.
  cube.sphericalPolynomial = CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial({
    size: probeSize,
    format: cube.textureFormat,
    type: cube.textureType,
    gammaSpace: false,
    right: faces[0] ?? null,
    left: faces[1] ?? null,
    up: faces[2] ?? null,
    down: faces[3] ?? null,
    front: faces[4] ?? null,
    back: faces[5] ?? null,
  });
  return cube;
}

/** @param scene - Current viewer scene. @param key - The live primary light.
 * @param phase - Optional outdoor sky cycle from daylight to night.
 * @returns A single analytic sky; no image URLs, floor discs or borrowed assets.
 * Unlike a camera-facing gradient its horizon remains fixed when orbiting. */
function daylight(scene: Scene, key: DirectionalLight, phase?: number, cloudCover=0): Mesh {
  const mesh = CreateBox("Gallery horizon", { size: 2 / Math.sqrt(3) }, scene);
  const material = new ShaderMaterial(
    "Day sky",
    scene,
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      varying vec3 ray;
      void main(){ray=position;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource:
        phase === undefined
          ? `
      precision highp float;
      varying vec3 ray;
      uniform vec3 toward;
      uniform vec3 skyTint; uniform vec3 horizonTint;
      void main(){
        vec3 eyeRay=normalize(ray);
        float zenith=pow(clamp(eyeRay.y,0.,1.),.46);
        float sun=max(0.,dot(eyeRay,toward));
        vec3 sky=mix(horizonTint,vec3(.21,.46,.76),zenith);
        sky+=smoothstep(0.,.11,eyeRay.y)*(vec3(.33,.28,.21)*pow(sun,18.)+vec3(.75)*smoothstep(.9993,.9999,sun));
        gl_FragColor=vec4(sky*skyTint,1.);
      }`
          : cycleSky,
    },
    {
      attributes: ["position"],
      uniforms: ["worldViewProjection", "toward", "skyTint", "horizonTint", "phase", "cloudCover"],
      needAlphaTesting: true,
    },
  );
  material.setColor3("horizonTint", phase === undefined ? horizonTint : skyCycle(phase).horizon);
  if (phase !== undefined) { material.setFloat("phase", phase); material.setFloat("cloudCover",cloudCover); }
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.fogEnabled = false;
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.applyFog = false;
  const toward = Vector3.Zero();
  mesh.onBeforeBindObservable.add(() => {
    key.direction.negateToRef(toward);
    material.setVector3("toward", toward).setColor3("skyTint", key.diffuse);
  });
  return mesh;
}

/** @param scene - The viewer's existing scene. @param key - Borrowed primary light.
 * @returns A bounded presentation lease. It knows neither gallery keys nor
 * geometry IDs, has no registration in the picking/asset list, and owns no RAF. */
export function contextHost(scene: Scene, key: DirectionalLight) {
  let currentOrbit: OrbitLook | undefined;
  let sky: Mesh | undefined,
    skyKind = "none",
    probe: RawCubeTexture | undefined;
  let probeKind: GalleryStage["profile"] | undefined;
  type Bulb = PointLight | SpotLight;
  const lamps: Bulb[] = [];
  let hints: GalleryStage | undefined;
  let lightScale = 1;
  const power = new Map<string, number>();
  const named = new Map<string, { bulb: Bulb; rated: number }>();
  function brightness(bulb: Bulb, rated: number, id?: string) {
    bulb.intensity = rated * lightScale * (id ? (power.get(id) ?? 1) : 1);
  }
  return {
    /** @param next - Admitted data for this projection, undefined for inspection.
     * @param allowProbe - Disabled for economy sampling or unsupported hardware.
     * @param orbit - Immutable optional horizon; ignored for explicitly bare stars. */
    apply(next: GalleryStage | undefined, allowProbe: boolean, orbit?: OrbitLook) {
      hints = next;
      const profile = next?.profile;
      const environment =
        next?.sky ?? (profile === "orbit" ? "stars" : profile === "landscape" ? "day" : "none");
      const phase = next?.atmosphere?.phase;
      const cloudCover = next?.atmosphere?.cloudCover ?? 0;
      const wantSky =
        phase !== undefined
          ? "cycle-" + String(phase) + "/" + String(cloudCover)
          : environment === "stars" && profile === "orbit" && next?.sky === undefined
            ? "orbit"
            : environment;
      // The same environment may be revisited with a different horizon.
      // Retain the shared shell on ordinary updates, but never carry a stale
      // planet across sessions or inject it into explicit stars-only views.
      const nextOrbit = wantSky === "orbit" ? orbit : undefined;
      if (skyKind !== wantSky || currentOrbit !== nextOrbit) {
        currentOrbit = nextOrbit;
        sky?.dispose(false, true);
        sky =
          environment === "day"
            ? daylight(scene, key, phase, cloudCover)
            : environment === "stars"
              ? createStars(scene, wantSky === "orbit", key, nextOrbit)
              : undefined;
        skyKind = wantSky;
      }
      const requested = allowProbe ? profile : undefined;
      if (probeKind !== requested) {
        scene.environmentTexture = null;
        probe?.dispose();
        probe = requested ? softbox(scene, requested) : undefined;
        scene.environmentTexture = probe ?? null;
        probeKind = requested;
      }
      const processing = scene.imageProcessingConfiguration;
      processing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
      processing.toneMappingEnabled = !!profile;
      processing.exposure = profile === "interior" ? 1.35 : profile === "orbit" ? 1.18 : 1;
      const lights = next?.lights ?? [];
      named.clear();
      while (lamps.length > lights.length) lamps.pop()?.dispose();
      for (const [i, light] of lights.entries()) {
        const beam = light.beam;
        const name = "Practical " + String(i + 1);
        let bulb = lamps[i];
        // Only replace the retained source when its class changes. A power
        // command adjusts intensity, never the scene graph or shader variant.
        if (!bulb || bulb instanceof SpotLight !== !!beam) {
          bulb?.dispose();
          bulb = beam
            ? new SpotLight(name, Vector3.Zero(), Vector3.Forward(), beam.angle, 1, scene)
            : new PointLight(name, Vector3.Zero(), scene);
        }
        if (beam && bulb instanceof SpotLight) {
          bulb.direction.set(...beam.direction).normalize();
          bulb.angle = beam.angle;
          // The inner half is at rated intensity; glTF falloff softens the rim.
          bulb.innerAngle = beam.angle / 2;
        }
        lamps[i] = bulb;
        bulb.position.set(...light.at);
        bulb.diffuse = Color3.FromInts(
          light.color >> 16,
          (light.color >> 8) & 255,
          light.color & 255,
        ).toLinearSpace();
        bulb.specular = bulb.diffuse;
        // glTF falloff has inverse-square photometry plus a smooth finite
        // cut-off. No cube shadow pass per bulb and no emissive-mesh scans.
        bulb.falloffType = Light.FALLOFF_GLTF;
        bulb.intensityMode = Light.INTENSITYMODE_LUMINOUSINTENSITY;
        bulb.range = light.range;
        bulb.radius = Math.min(0.3, 0.025 * light.range);
        if (light.id) named.set(light.id, { bulb, rated: light.intensity });
        brightness(bulb, light.intensity, light.id);
      }
    },
    /** @param scale - Complete current direct-light multiplier. */
    light(scale: number) {
      lightScale = scale;
      scene.environmentIntensity = probe ? (hints?.profile === "orbit" ? 0.65 : 0.95) * scale : 1;
      for (const [i, bulb] of lamps.entries()) {
        const point = hints?.lights?.[i];
        brightness(bulb, point?.intensity ?? 0, point?.id);
      }
    },
    setPracticalPower(id: string, value: number) {
      power.set(id, value);
      const entry = named.get(id);
      if (entry) brightness(entry.bulb, entry.rated, id);
    },
    resetPracticalPower() {
      power.clear();
    },
    /** @param eye - Current camera position. @param far - Current far clip.
     * @param perspective - No artificial sky in orthographic engineering views. */
    follow(eye: Vector3, far: number, perspective: boolean) {
      if (!sky) return;
      sky.setEnabled(perspective);
      sky.position.copyFrom(eye);
      sky.scaling.setAll(far * 0.85);
    },
    /** @returns Costs for this host only. Model maps and the existing stage
     * receiver are counted separately by the caller. No GPU readbacks. */
    stats() {
      return {
        profile: hints?.profile ?? ("neutral" as const),
        context: !!hints,
        pointLights: lamps.length,
        stageDraws: sky?.isEnabled() ? 1 : 0,
        skyBytes:
          sky?.material?.getActiveTextures().reduce((total, map) => {
            const { width, height } = map.getSize();
            return total + mipBytes(width, height);
          }, 0) ?? 0,
        probeBytes: probe ? 6 * mipBytes(probeSize, probeSize) : 0,
      };
    },
  };
}
