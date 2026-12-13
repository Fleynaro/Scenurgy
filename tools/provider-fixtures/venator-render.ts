import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { EngineStore } from "@babylonjs/core/Engines/engineStore";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import starWars from "@scenurgy/star-wars-pack/gallery";
import { createViewer } from "../../apps/client/gallery/rendering";

/** Camera tuple in metres: eye, target and vertical field of view (radians).
 * @param id - Actual registered Models card, not an alternate build path.
 * @param preset - Preset in its displayed order, zero-based.
 * @param camera - Optional explicit survey or interior viewpoint.
 * @returns Native Babylon JPEG and actual measured packet cost. */
export async function capture(
  id: string,
  preset: number,
  camera?: readonly [number, number, number, number, number, number, number],
) {
  const gallery: readonly GalleryBuilder[] = starWars,
    card = gallery.find((b) => b.id === id),
    values = card?.presets[preset]?.values;
  const canvas = document.querySelector("canvas");
  if (!card || !values || !canvas) throw Error("Unknown registered Models card/preset");
  const model = await card.build(checkedGalleryValues(card, values));
  if (!model.meshes.length) throw Error("Model produced no resident geometry");
  const viewer = createViewer(canvas, () => {});
  try {
    viewer.setOptions({
      light: "studio",
      rotate: false,
      grid: false,
      wireframe: false,
      isolate: false,
      intensity: 1.35,
    });
    viewer.setModel(model, true);
    // The initial ResizeObserver may reframe a pristine camera. Let the
    // canvas size and first shader-ready paint settle before overriding it.
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await viewer.draw();
    let pose: { active: ArcRotateCamera; eye: Vector3; target: Vector3 } | undefined;
    if (camera) {
      const active = EngineStore.LastCreatedScene?.activeCamera;
      if (!(active instanceof ArcRotateCamera)) throw Error("Missing native Models camera");
      const [x, y, z, a, b, c, fov] = camera;
      active.lowerRadiusLimit = 0.01;
      active.fov = fov;
      const eye = new Vector3(x, y, z),
        target = new Vector3(a, b, c);
      const distance = Vector3.Distance(eye, target);
      active.minZ = distance > 90 ? Math.max(1, distance * 0.001) : 0.025;
      active.setTarget(target);
      active.setPosition(eye);
      pose = { active, eye, target };
    }
    await viewer.draw();
    const rendered = await viewer.draw();
    if (
      pose &&
      (Vector3.Distance(pose.active.position, pose.eye) > 0.001 ||
        Vector3.Distance(pose.active.target, pose.target) > 0.001)
    )
      throw Error("Native viewport did not hold the requested camera");
    const proof = document.createElement("canvas");
    proof.width = 64;
    proof.height = 36;
    const context = proof.getContext("2d");
    if (!context) throw Error("Missing pixel readback");
    context.drawImage(rendered, 0, 0, proof.width, proof.height);
    const image = context.getImageData(0, 0, proof.width, proof.height).data;
    let lo = 255,
      hi = 0;
    for (let i = 0; i < image.length; i += 4) {
      const luma =
        0.21 * Number(image[i]) + 0.72 * Number(image[i + 1]) + 0.07 * Number(image[i + 2]);
      lo = Math.min(lo, luma);
      hi = Math.max(hi, luma);
    }
    if (hi - lo < 12) throw Error("Near-uniform viewport: " + id);
    return {
      jpeg: rendered.toDataURL("image/jpeg", 0.93).split(",")[1],
      triangles: model.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0),
      draws: model.meshes.length,
      facts: model.facts,
    };
  } finally {
    viewer.dispose();
  }
}
