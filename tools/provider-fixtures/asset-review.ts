import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { EngineStore } from "@babylonjs/core/Engines/engineStore";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { GalleryBuilder, GalleryGeometryQuality, GalleryValues } from "@scenurgy/asset-sdk";
import { discover, measure } from "../../apps/client/gallery/catalog";
import { createViewer } from "../../apps/client/gallery/rendering";
import { stageFor, textureQualityFor } from "../../apps/client/gallery/rendering/quality";
import { initialLook } from "../../apps/client/gallery/wardrobe";
import {
  buildPreview,
  discoverWardrobe,
  type WardrobeModule,
} from "../../apps/client/gallery/wardrobe-registry";

interface Frame {
  readonly pack: string;
  readonly model: string;
  readonly file: string;
  readonly preset: number;
  readonly quality: "eco" | "standard" | "hd" | "ultra";
  readonly geometryQuality?: GalleryGeometryQuality;
  readonly context: boolean;
  readonly light?: "studio" | "day" | "night";
  readonly values?: GalleryValues;
  readonly camera?: readonly [number, number, number, number, number, number, number];
}

// Same trusted module discovery, wardrobe composition, build admission and
// geometry measurements as the production Models worker. No fixture models.
const registry = discoverWardrobe(
  discover(
    import.meta.glob<{ default: readonly GalleryBuilder[] }>("../../asset-packs/*/gallery.ts"),
  ),
  import.meta.glob<WardrobeModule>("../../asset-packs/*/wearables.ts"),
);

/** Report actual installed catalog rather than making filenames asset IDs. */
export async function list() {
  const { catalog } = await registry;
  return {
    warnings: catalog.warnings,
    cards: catalog.items.map(({ key, pack, id, name, presets }) => ({
      key,
      pack,
      model: id,
      name,
      presets: presets.map((p) => p.name),
    })),
  };
}

/** @param request - A validated local review frame.
 * @returns Actual Babylon framebuffer and geometry, not an approximation. */
export async function capture(request: Frame) {
  const { pack, model, preset, camera, quality, context } = request;
  const key = pack + "/" + model;
  const installed = await registry,
    item = installed.catalog.items.find((b) => b.key === key);
  if (!item || !item.presets[preset]) throw Error("Unknown Models entry or preset: " + key);
  const look = initialLook(installed.catalog, item, preset);
  // A visual comparison must never label an unsupported fallback as Ultra.
  if (request.geometryQuality && (!item.geometryQuality || look.key !== key || look.outfit.length))
    throw Error("No independent inspection geometry on " + key);
  if (look.key !== key && request.values && Object.keys(request.values).length)
    throw Error("Wearable overrides must target its verified body/look");
  const prior = document.querySelector("canvas"),
    canvas = prior?.cloneNode(false);
  if (!prior || !(canvas instanceof HTMLCanvasElement)) throw Error("Missing review canvas");
  // Disposing Babylon may explicitly lose the underlying context. A new
  // engine on the same canvas can otherwise fail every second batch frame.
  prior.replaceWith(canvas);
  const viewer = createViewer(canvas, () => {});
  try {
    const display = { ...look, values: { ...look.values, ...request.values } };
    const sourceQuality = item.hasInspectionMaps
      ? textureQualityFor(quality, viewer.maxTextureSize)
      : undefined;
    const built = await buildPreview(
      installed,
      look.key,
      display,
      undefined,
      sourceQuality,
      request.geometryQuality,
    );
    const summary = measure(built, sourceQuality === "ultra");
    const options = {
      light: request.light ?? "studio",
      rotate: false,
      grid: false,
      wireframe: false,
      isolate: false,
      intensity: 1,
      quality,
      context,
    } as const;
    viewer.setOptions(options);
    viewer.setModel({ ...built, stage: stageFor(built, item) }, true);
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => {
        resolve();
      }),
    );
    await viewer.draw();
    const scene = EngineStore.LastCreatedScene,
      active = scene?.activeCamera;
    if (!(active instanceof ArcRotateCamera) || !scene)
      throw Error("Missing native renderer camera");
    let expected: { eye: Vector3; target: Vector3 } | undefined;
    if (camera) {
      const [x, y, z, a, b, c, fov] = camera;
      const eye = new Vector3(x, y, z),
        target = new Vector3(a, b, c);
      const distance = Vector3.Distance(eye, target);
      active.lowerRadiusLimit = 0.01;
      active.minZ = distance > 90 ? Math.max(1, distance * 0.001) : 0.025;
      active.fov = fov;
      active.setTarget(target);
      active.setPosition(eye);
      expected = { eye, target };
    }
    await viewer.draw();
    const frame = await viewer.draw();
    if (
      expected &&
      (Vector3.Distance(active.position, expected.eye) > 0.001 ||
        Vector3.Distance(active.target, expected.target) > 0.001)
    )
      throw Error("The active Babylon camera did not hold the requested pose");
    const probe = document.createElement("canvas");
    probe.width = 64;
    probe.height = 36;
    const ctx = probe.getContext("2d");
    if (!ctx) throw Error("No native framebuffer evidence");
    ctx.drawImage(frame, 0, 0, probe.width, probe.height);
    const pixels = ctx.getImageData(0, 0, probe.width, probe.height).data;
    let min = 255,
      max = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const luma =
        0.21 * Number(pixels[i]) + 0.72 * Number(pixels[i + 1]) + 0.07 * Number(pixels[i + 2]);
      min = Math.min(min, luma);
      max = Math.max(max, luma);
    }
    if (max - min < 12) throw Error("Near-uniform native viewport: " + key);
    const effective = viewer.reviewStats();
    if (effective.quality !== quality || effective.context !== context)
      throw Error("The native renderer did not honor the requested quality or context");
    return {
      // Lossless review evidence is available for pixel-level comparisons.
      encoded: (request.file.endsWith(".png")
        ? frame.toDataURL("image/png")
        : frame.toDataURL("image/jpeg", 0.94)
      ).split(",")[1],
      summary,
      geometryDraws: built.meshes.length,
      effective,
      visibleLights: scene.lights.filter((light) => light.isEnabled()).length,
      camera: [...active.position.asArray(), ...active.target.asArray(), active.fov],
      request: {
        quality,
        geometryQuality: request.geometryQuality,
        context,
        values: request.values,
        preset,
      },
    };
  } finally {
    viewer.dispose();
  }
}
