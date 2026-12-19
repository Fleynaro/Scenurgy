import { EarthFinish } from "./earth-finish";
import { MarineFinish } from "./sea";
import { RutFinish } from "./rut-finish";
import { hasVertexAlpha } from "./channels";
import { foliageTextures, type SurfaceImage } from "./foliage-textures";
import { galleryFlowStride } from "@scenurgy/asset-sdk";
import { periodLightPower } from "@scenurgy/indoor-props-pack/period-lights/profile";
import { entryPathFixture, periodEmitter, periodLamp, practicalDarkness } from "./street-lighting";
import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";
import {
  ENTRY_BYTES,
  ENTRY_OWNER_LIMIT,
  ENTRY_SCENE_LIMIT,
  ENTRY_TEXELS,
  entryAtlasRows,
} from "@scenurgy/generation-pack/preview/entry-courses";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import type { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { entryDefinitions, entryFilter } from "./entry-course-shader";
import { panelDefinitions, panelFallback, panelFilter, panelTag } from "./panel-entry-shader";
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

type EntryAtlas = Readonly<{ image: RawTexture; rows: number }>;

/** Interpolate width and U times width in wall space. Their quotient
 * reconstructs the fraction along *this* floor, independent of the diagonal
 * or the observer. Never divide V: the floors have equal physical height.
 * Native schedules use a filtered analytic window instead of uniformly
 * shrinking the same checker tile. Older unprofiled stock still samples
 * the ordinary map. No additional material pass, lighting or depth changes. */
class WindowCourses extends MaterialPluginBase {
  constructor(
    private readonly courseMaterial: PBRMaterial,
    private readonly profiled: boolean,
    private readonly entries?: (mesh: Mesh) => EntryAtlas | undefined,
  ) {
    super(
      courseMaterial,
      "WindowCourses",
      194,
      {
        SCENURGY_COURSES: profiled,
        SCENURGY_ENTRIES: !!entries,
      },
      true,
      false,
    );
    this.registerForExtraEvents = !!entries;
    this._enable(true);
  }
  /** @param names - Samplers advertised by this single shared material effect. */
  override getSamplers(names: string[]) {
    if (this.entries) names.push("scEntryRuns");
  }
  /** @returns The number of available owner rows, zero for the no-atlas path. */
  override getUniforms() {
    return this.entries
      ? {
          ubo: [{ name: "scEntryRows", size: 1, type: "float" }],
          fragment: "uniform float scEntryRows;",
        }
      : { ubo: [] };
  }
  /** @param b - Shared Babylon PBR uniform buffer.
   * @param _scene - Resource-owning scene. @param _engine - Active drawing engine.
   * @param draw - Binding happens per draw even when Babylon reuses the material.
   * The regular diffuse sampler is valid fallback storage but never read as an atlas. */
  override hardBindForSubMesh(
    b: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    draw: SubMesh,
  ) {
    const atlas = this.entries?.(draw.getRenderingMesh());
    b.updateFloat("scEntryRows", atlas?.rows ?? 0);
    b.setTexture("scEntryRuns", atlas?.image ?? this.courseMaterial.albedoTexture);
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
      #ifdef SCENURGY_ENTRIES
      varying float vEntrySlot;
      #endif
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
          // A negative slot substitutes only for the identity span. Restore
          // it even when this GPU cannot bind the opt-in table.
          // Preserve exact legacy ratios and separate the opt-in House slot
          // from the panel tag without adding a new uniform/varying channel.
          bool panelEntry = ${panelTag};
          vCourseWidth = courseWidth >= 0. || panelEntry ? courseWidth : 1.;
          #ifdef SCENURGY_ENTRIES
          vEntrySlot = panelEntry ? 0. : max(0.,-courseWidth);
          #endif
          #ifdef SCENURGY_COURSES
          vUpperBay = unpackBay(courseProfile.x);
          vGroundBay = unpackBay(courseProfile.y);
          vGlass = pow(unpackBay(courseProfile.z), vec3(2.2));
          #endif
          #ifdef UV1
          uvUpdated.x *= panelEntry ? 1. : vCourseWidth;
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
        ${entryDefinitions}
        ${panelDefinitions}
      `,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
        #ifdef ALBEDO
        vec2 courseUV = vec2(vAlbedoUV.x / (vCourseWidth < 0. ? 1. : vCourseWidth), vAlbedoUV.y);
        #undef vAlbedoUV
        #ifdef SCENURGY_COURSES
        // Sample the neutral gutter for profiled massing. Keep roads, trees,
        // parapets and other zero-UV faces free from glass at any distance.
        #define vAlbedoUV vec2(0.)
        #else
        vec2 legacyCourseUV = vec2(courseUV.x,max(0.,courseUV.y));
        ${panelFallback}
        #define vAlbedoUV legacyCourseUV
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
        float glassArea = filledBay.x*filledBay.y;
        ${entryFilter}
        ${panelFilter}
        surfaceAlbedo = mix(surfaceAlbedo, glass, clamp(glassArea,0.,1.));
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
  entryExperiment = false,
) {
  const textures = new Map<SurfaceImage, RawTexture>();
  const foliage = foliageTextures();
  // Babylon rebuilds RawTextures from the original immutable bytes on context
  // restoration. Keep scene keys stable through that event, and release them
  // only when the scene itself is disposed.
  scene.onDisposeObservable.addOnce(() => {
    foliage.clear();
    textures.clear();
  });
  const finishes = new Map<string, PBRMaterial>();
  const entryTextures = new Map<Uint8Array, EntryAtlas>();
  const entryMesh = new WeakMap<Mesh, EntryAtlas>();
  let entryBytes = 0;
  let hd = highDetail(quality.tier);
  // Keep only the plugins owned by each live cache entry. Dropping a page
  // must release its shaders, even during a later graphics change.
  type Detail =
    | EarthFinish
    | MarineFinish
    | RutFinish
    | Microstructure
    | StockGrain
    | PhysicalSurface
    | WindowSurface;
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
        if (plugin instanceof EarthFinish || plugin instanceof PhysicalSurface || plugin instanceof WindowSurface)
          plugin.setQuality(next.tier);
        else plugin.setQuality(hd);
      }
    }
    for (const image of textures.values()) image.anisotropicFilteringLevel = next.anisotropy;
  }
  const engine = scene.getEngine();
  const caps = engine.getCaps();
  const derivatives = caps.standardDerivatives;
  const canReadEntries =
    entryExperiment &&
    !engine.isWebGPU &&
    "webGLVersion" in engine &&
    Number(engine.webGLVersion) >= 2 &&
    derivatives &&
    caps.maxTextureSize >= ENTRY_OWNER_LIMIT &&
    caps.maxTexturesImageUnits >= 16;

  /** @param raw - Validated transfer bytes. @returns A scene lease or conservative old grid.
   * Both incoming staging and outgoing meshes are included without evicting active storage. */
  function entryTexture(raw: Uint8Array) {
    const prior = entryTextures.get(raw);
    if (prior) return prior;
    if (
      entryTextures.size >= ENTRY_SCENE_LIMIT ||
      entryBytes + raw.byteLength > ENTRY_SCENE_LIMIT * ENTRY_OWNER_LIMIT * ENTRY_BYTES
    )
      return;
    const rows = entryAtlasRows(raw);
    if (!rows) return;
    let image: RawTexture | undefined;
    try {
      image = RawTexture.CreateRGBATexture(
        raw,
        ENTRY_TEXELS,
        rows,
        scene,
        false,
        false,
        Texture.NEAREST_SAMPLINGMODE,
      );
      image.name = "Horizon entry courses";
      image.gammaSpace = false;
      image.wrapU = image.wrapV = Texture.CLAMP_ADDRESSMODE;
      if (!image.isReady()) {
        image.dispose();
        return;
      }
      const atlas = { image, rows };
      entryTextures.set(raw, atlas);
      entryBytes += raw.byteLength;
      return atlas;
    } catch {
      image?.dispose();
      // Do not retry every frame when a browser driver refuses an optional map.
      return;
    }
  }
  /** @param p - Projected material and its homogeneous owner batch role. */
  function supportsEntries(p: ProjectedMesh) {
    return canReadEntries && p.part === "horizon" && p.material === "survey" && !!p.courseProfile;
  }

  /** @param map - Per-draw sampler and material controls, kept independent of UVs and vertex tint.
   * @param source - Exactly the image admitted by the active/staging upload ledger.
   * @returns A reusable scene texture; only eligible, byte-identical foliage shares across packets. */
  function texture(map: GallerySurfaceMap, source: SurfaceImage) {
    let image = textures.get(source);
    if (!image) {
      image = RawTexture.CreateRGBATexture(
        source instanceof Uint8Array ? source : source.rgba,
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
      textures.set(source, image);
    }
    return image;
  }
  function finish(p: ProjectedMesh) {
    const map = p.surfaceMap;
    const source = foliage.image(p);
    const image = map && source ? texture(map, source) : undefined;
    const stock = effectiveStock(p);
    const windows = derivatives && showsWindows(p);
    const key = [
      p.material === "marine-water",
      p.material === "routes:puddle",
      p.groundProfile,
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
      supportsEntries(p),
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
    if (map && image) {
      material.albedoTexture = image;
      if (p.courseWidth)
        new WindowCourses(
          material,
          !!p.courseProfile && derivatives,
          supportsEntries(p) ? (mesh) => entryMesh.get(mesh) : undefined,
        );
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
        register(material, p.groundProfile
          ? new EarthFinish(material, p.groundProfile, quality.tier)
          : new StockGrain(material, map.grain, hd));
    }
    if (p.detail?.strength) register(material, new Microstructure(material, p.detail, hd));
    if (p.material === "marine-water" && derivatives)
      register(material, new MarineFinish(material, night, hd));
    if (p.material === "routes:puddle" && derivatives) {
      register(material, new RutFinish(material, scene, night, hd));
    }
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
      if (p.entryCourses && supportsEntries(p)) {
        const atlas = entryTexture(p.entryCourses);
        if (atlas) entryMesh.set(mesh, atlas);
      }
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
    const usedEntries = new Set<EntryAtlas>();
    if (entryTextures.size)
      for (const mesh of scene.meshes) {
        if (!(mesh instanceof Mesh)) continue;
        const lease = entryMesh.get(mesh);
        if (lease) usedEntries.add(lease);
      }
    for (const [raw, lease] of entryTextures) {
      if (usedEntries.has(lease)) continue;
      entryTextures.delete(raw);
      entryBytes -= raw.byteLength;
      lease.image.dispose();
      yield;
    }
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
  function periodFlame(p: ProjectedMesh, instance: Instance, darkness = night()): ProjectedMesh {
    const source = periodLamp(instance);
    if (!source || !periodEmitter(p, source.part)) return p;
    const power = periodLightPower(source.mode, practicalDarkness(darkness), source.brightness);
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
  // Automatic courtyard lenses keep the same physical glass for picking
  // during the day. Only their emission is switched; no opaque-wall glow,
  // global exposure change or mutation of a retained packet is involved.
  const dayLenses = new WeakMap<ProjectedMesh, Map<number, ProjectedMesh>>();
  function entryLens(p: ProjectedMesh, instance: Instance): ProjectedMesh {
    const full = p.emission ?? 0;
    if (!entryPathFixture(instance) || full <= 0) return p;
    const emission = full * practicalDarkness(night());
    if (emission === full) return p;
    let keys = dayLenses.get(p);
    if (!keys) {
      keys = new Map();
      dayLenses.set(p, keys);
    }
    const previous = keys.get(emission);
    if (previous) return previous;
    const lens = { ...p, emission, ...(emission === 0 && { unlit: false }) };
    keys.set(emission, lens);
    return lens;
  }
  return Object.assign(make, {
    sweep,
    surfaceImage: foliage.image,
    setQuality,
    periodFlame,
    entryLens,
    // Only used by opt-in diagnostics at an admitted frame, not per draw.
    entryAtlasCount: () => entryTextures.size,
  });
}
