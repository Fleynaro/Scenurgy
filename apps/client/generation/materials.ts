import { MarineFinish } from "./sea";
import { hasVertexAlpha } from "./channels";
import { galleryFlowStride } from "@scenurgy/asset-sdk";
import { periodLightPower } from "@scenurgy/indoor-props-pack/period-lights/profile";
import { periodEmitter, periodLamp, practicalDarkness } from "./street-lighting";
import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { GallerySurfaceMap } from "@scenurgy/asset-sdk";
import { Material } from "@babylonjs/core/Materials/material";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { ClearFinish, ApertureEmission } from "../gallery/rendering/clear-finish";
import { Microstructure, StockGrain } from "../gallery/rendering/microstructure";
import { bindWeathering } from "../gallery/rendering/patina";
import { showsWindows, windowChart } from "../gallery/rendering/window-chart";
import { WindowSurface } from "../gallery/rendering/window-surface";
import { PhysicalSurface, effectiveStock } from "../gallery/rendering/physical-surface";
import { highDetail, type sampling } from "../gallery/rendering/quality";

/** Interpolate width and U times width in wall space. Their quotient
 * reconstructs the fraction along *this* floor, independent of the diagonal
 * or the observer. Never divide V: the floors have equal physical height.
 * Native schedules use a filtered analytic window instead of uniformly
 * shrinking the same checker tile. Older unprofiled stock still samples
 * the ordinary map. No additional material pass, lighting or depth changes. */
class WindowCourses extends MaterialPluginBase {
  constructor(
    material: PBRMaterial,
    private readonly profiled: boolean,
  ) {
    super(material, "WindowCourses", 194, { SCENURGY_COURSES: profiled }, true, true);
  }
  override getClassName() {
    return "WindowCourses";
  }
  override getAttributes(attributes: string[]) {
    attributes.push("courseWidth");
    if (this.profiled) attributes.push("courseProfile");
  }
  override getCustomCode(stage: string): Record<string, string> | null {
    const varying = `
      varying float vCourseWidth;
      #ifdef SCENURGY_COURSES
      varying vec3 vUpperBay;
      varying vec3 vGroundBay;
      varying vec3 vGlass;
      #endif
    `;
    if (stage === "vertex")
      return {
        CUSTOM_VERTEX_DEFINITIONS:
          varying +
          `
          attribute float courseWidth;
          #ifdef SCENURGY_COURSES
          attribute vec3 courseProfile;
          vec3 unpackBay(float packedBay) {
            return mod(floor(packedBay / vec3(65536.0, 256.0, 1.0)), 256.0) / 255.0;
          }
          #endif
        `,
        CUSTOM_VERTEX_UPDATE_POSITION: `
          vCourseWidth = courseWidth;
          #ifdef SCENURGY_COURSES
          vUpperBay = unpackBay(courseProfile.x);
          vGroundBay = unpackBay(courseProfile.y);
          vGlass = pow(unpackBay(courseProfile.z), vec3(2.2));
          #endif
          #ifdef UV1
          uvUpdated.x *= courseWidth;
          #endif
        `,
      };
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:
        varying +
        `
        #ifdef SCENURGY_COURSES
        // Exact one-dimensional integral from zero to t of a periodic
        // interval [start, start+width]. Works for negative coordinates and
        // subpixel windows as well: whole cells reduce to their glass area.
        vec2 bayIntegral(vec2 t,vec2 start,vec2 extent) {
          return floor(t)*extent+clamp(fract(t)-start,vec2(0.),extent);
        }
        #endif
      `,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
        #ifdef ALBEDO
        vec2 courseUV = vec2(vAlbedoUV.x / vCourseWidth, vAlbedoUV.y);
        #undef vAlbedoUV
        #ifdef SCENURGY_COURSES
        // Sample the neutral gutter for profiled massing. Keep roads, trees,
        // parapets and other zero-UV faces free from glass at any distance.
        #define vAlbedoUV vec2(0.)
        #else
        #define vAlbedoUV vec2(courseUV.x,max(0.,courseUV.y))
        #endif
        #endif
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        #if defined(SCENURGY_COURSES) && defined(ALBEDO)
        vec3 bay = courseUV.y<1. ? vGroundBay : vUpperBay;
        vec2 sizeBay = vec2(bay.x, max(0.,bay.z-bay.y));
        vec2 startBay = vec2((1.-bay.x)*.5, bay.y);
        vec2 pixelBay = max(fwidth(courseUV),vec2(.0001));
        vec2 bayLo = courseUV-pixelBay*.5;
        vec2 bayHi = courseUV+pixelBay*.5;
        // Foundation UVs precede floor zero. Integrate only visible rows,
        // including a fragment whose footprint straddles the grade band.
        bayLo.y = max(0.,bayLo.y);
        bayHi.y = max(0.,bayHi.y);
        vec2 filledBay = (bayIntegral(bayHi,startBay,sizeBay)
                       -bayIntegral(bayLo,startBay,sizeBay))/pixelBay;
        // Retain some of the metal frames' contrast when a graphite wall
        // and the chosen smoke glass have almost identical pigments.
        vec3 glass = mix(vGlass, vec3(.03,.042,.054), .35);
        surfaceAlbedo = mix(surfaceAlbedo, glass, clamp(filledBay.x*filledBay.y,0.,1.));
        #endif
      `,
    };
  }
}

/** Native SDK channels. Reuse neutral material plugins without importing any
 * gallery catalogue, model recipe selector or legacy World renderer. A map
 * shared by several occurrences retains one GPU texture in this scene. */
export function surfaces(
  scene: Scene,
  quality: ReturnType<typeof sampling>,
  night: () => number = () => 0,
  lightBudget = 4,
) {
  const textures = new Map<Uint8Array, RawTexture>();
  const finishes = new Map<string, PBRMaterial>();
  let hd = highDetail(quality.tier);
  // Keep only the plugins owned by each live cache entry. Dropping a page
  // must release its shaders, even during a later graphics change.
  type Detail = MarineFinish | Microstructure | StockGrain | PhysicalSurface | WindowSurface;
  const plugins = new WeakMap<PBRMaterial, Detail[]>();
  function register(material: PBRMaterial, detail: Detail) {
    const set = plugins.get(material);
    if (set) set.push(detail);
    else plugins.set(material, [detail]);
  }
  /** @param next - Display budget only. Update retained, hidden staged and
   * newly streamed stock together without replacing GPU buffers or images. */
  function setQuality(next: ReturnType<typeof sampling>) {
    quality = next;
    hd = highDetail(next.tier);
    for (const material of finishes.values()) {
      material.enableSpecularAntiAliasing = hd && derivatives;
      for (const plugin of plugins.get(material) ?? []) {
        if (plugin instanceof PhysicalSurface || plugin instanceof WindowSurface)
          plugin.setQuality(next.tier);
        else plugin.setQuality(hd);
      }
    }
    for (const image of textures.values()) image.anisotropicFilteringLevel = next.anisotropy;
  }
  const derivatives = scene.getEngine().getCaps().standardDerivatives;
  function texture(map: GallerySurfaceMap) {
    let image = textures.get(map.rgba);
    if (!image) {
      image = RawTexture.CreateRGBATexture(
        map.rgba,
        map.width,
        map.height,
        scene,
        true,
        false,
        Texture.TRILINEAR_SAMPLINGMODE,
      );
      image.gammaSpace = true;
      image.hasAlpha = !!map.alpha;
      image.wrapU = Texture.WRAP_ADDRESSMODE;
      image.wrapV = map.repeatV ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
      image.anisotropicFilteringLevel = quality.anisotropy;
      textures.set(map.rgba, image);
    }
    return image;
  }
  function finish(p: ProjectedMesh) {
    const map = p.surfaceMap;
    const image = map && texture(map);
    const stock = effectiveStock(p);
    const windows = derivatives && showsWindows(p);
    const key = [
      p.material === "marine-water",
      stock,
      stock ? (p.stockStrength ?? 1) : "-",
      windows,
      ...p.color,
      p.roughness,
      p.metallic,
      p.opacity,
      p.emission,
      p.unlit,
      !!p.courseWidth,
      !!p.courseProfile,
      p.frontFacesOnly,
      p.background,
      p.clearFinish,
      p.weathering,
      p.weatheringScale,
      p.detail?.kind,
      p.detail?.strength,
      p.detail?.nap,
      image?.uniqueId,
      map?.alphaCutoff,
      map?.emissionMask,
      map?.grain,
    ].join("/");
    const cached = finishes.get(key);
    if (cached) return cached;
    const material = new PBRMaterial(p.material, scene);
    material.maxSimultaneousLights = lightBudget;
    material.albedoColor = Color3.FromArray(p.color).toLinearSpace();
    material.metallic = p.metallic ?? 0;
    material.roughness = p.roughness ?? 0.7;
    material.alpha = p.opacity ?? 1;
    material.unlit = !!p.unlit || !!p.background;
    material.disableDepthWrite = !!p.background;
    material.emissiveColor = material.albedoColor.scale(p.emission ?? 0);
    material.backFaceCulling = !!p.frontFacesOnly;
    material.twoSidedLighting = !p.frontFacesOnly;
    material.enableSpecularAntiAliasing = hd && derivatives;
    if (image) {
      material.albedoTexture = image;
      if (p.courseWidth) new WindowCourses(material, !!p.courseProfile && derivatives);
      if (map.emissionMask && p.emission) new ApertureEmission(material);
      if (map.alpha) {
        material.useAlphaFromAlbedoTexture = true;
        material.transparencyMode =
          map.alphaCutoff === undefined
            ? Material.MATERIAL_ALPHABLEND
            : Material.MATERIAL_ALPHATEST;
        if (map.alphaCutoff !== undefined) material.alphaCutOff = map.alphaCutoff;
      }
      if (
        map.grain &&
        map.repeatV &&
        !map.alpha &&
        !p.detail &&
        !p.unlit &&
        !p.emission &&
        material.alpha === 1 &&
        derivatives
      )
        register(material, new StockGrain(material, map.grain, hd));
    }
    if (p.detail?.strength) register(material, new Microstructure(material, p.detail, hd));
    if (p.material === "marine-water" && derivatives)
      register(material, new MarineFinish(material, night, hd));
    if (p.clearFinish) new ClearFinish(material, p.clearFinish);
    const wear = bindWeathering(material, p, stock);
    if (stock && derivatives)
      register(material, new PhysicalSurface(material, stock, wear, quality.tier, p.stockStrength));
    if (windows) register(material, new WindowSurface(material, quality.tier, night));
    finishes.set(key, material);
    return material;
  }
  function make(p: ProjectedMesh) {
    const mesh = new Mesh(p.part, scene);
    try {
      const data = new VertexData();
      data.positions = p.positions;
      data.indices = p.indices;
      if (p.normals) data.normals = p.normals;
      else {
        data.normals = new Float32Array(p.positions.length);
        VertexData.ComputeNormals(p.positions, p.indices, data.normals, {
          useRightHandedSystem: true,
        });
      }
      if (p.colors) {
        data.colors = p.colors;
        mesh.hasVertexAlpha = hasVertexAlpha(p);
      }
      if (p.surfaceMap) data.uvs = p.surfaceMap.uv;
      data.applyToMesh(mesh);
      if (p.courseWidth) mesh.setVerticesData("courseWidth", p.courseWidth, false, 1);
      if (p.courseProfile && derivatives)
        mesh.setVerticesData("courseProfile", p.courseProfile, false, 3);
      const aperture = derivatives && windowChart(p);
      if (aperture) mesh.setVerticesData("paneFrame", aperture, false, 4);
      if (p.detail?.strength)
        mesh.setVerticesData(
          "detailCoord",
          p.flow ?? p.positions,
          false,
          p.flow ? galleryFlowStride(p.detail) : 3,
        );
      mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
      mesh.material = finish(p);
      return mesh;
    } catch (error) {
      // Mesh attaches to the scene in its constructor. If material or
      // vertex upload throws there is no returned mesh for the caller to retire.
      mesh.dispose();
      throw error;
    }
  }

  /** Remove leases which only served the retired pages, never shared stage
   * resources or a texture still referenced via a differently tinted finish. */
  function* sweep() {
    const active = new Set(scene.meshes.map((m) => m.material));
    const used = new Set<RawTexture>();
    for (const [key, mat] of finishes) {
      if (!active.has(mat)) {
        finishes.delete(key);
        mat.dispose();
        yield;
      } else if (mat.albedoTexture instanceof RawTexture) used.add(mat.albedoTexture);
    }
    for (const [key, map] of textures)
      if (!used.has(map)) {
        textures.delete(key);
        map.dispose();
        yield;
      }
  }
  // Upload only the native flame channel with a time-dependent material.
  // Keep the transferred buffers immutable and preserve identities for a
  // retained page; otherwise flying would re-upload the same flame meshes.
  const flames = new WeakMap<ProjectedMesh, Map<number, ProjectedMesh>>();
  function periodFlame(p: ProjectedMesh, instance: Instance): ProjectedMesh {
    const source = periodLamp(instance);
    if (!source || !periodEmitter(p, source.part)) return p;
    const power = periodLightPower(source.mode, practicalDarkness(night()), source.brightness);
    const emission = source.emission * power,
      opacity = power > 0 ? 1 : 0;
    if (p.emission === emission && p.opacity === opacity) return p;
    let cache = flames.get(p);
    if (!cache) {
      cache = new Map();
      flames.set(p, cache);
    }
    const prior = cache.get(emission);
    if (prior) return prior;
    const part = { ...p, emission, opacity, unlit: true };
    cache.set(emission, part);
    return part;
  }
  return Object.assign(make, { sweep, setQuality, periodFlame });
}
