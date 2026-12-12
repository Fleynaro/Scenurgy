import { rigBuffers } from "@scenurgy/asset-sdk";
import type { GalleryBuilder, GalleryModel } from "@scenurgy/asset-sdk";
import { checkedValues, discover, measure } from "./catalog";
import type { Output, Task } from "./jobs";
import { columns, rows, frames } from "./jobs";
import { createThumbnail } from "./rendering/thumbnail";

// A trusted module beside a pack opts it into preview. The player and World registries
// never import this glob or receive gallery presets.
const installed = discover(
  import.meta.glob<{ default: readonly GalleryBuilder[] }>("../../../asset-packs/*/gallery.ts"),
);
const scope = self as unknown as DedicatedWorkerGlobalScope;

/** @param model - Validated, ephemeral geometry. @param spin - Encode only one initial view
 * unless the user starts scrubbing. @returns Compressed imagery, never a GPU context per card. */
async function picture(model: GalleryModel, spin: boolean): Promise<Blob> {
  const w = spin ? 288 : 384,
    h = spin ? 180 : 240;
  const sheet = new OffscreenCanvas(w * (spin ? columns : 1), h * (spin ? rows : 1));
  const ctx = sheet.getContext("2d");
  if (!ctx) throw Error("Preview canvas unavailable");
  const draw = createThumbnail(model);
  for (let i = 0; i < (spin ? frames : 1); i++) {
    const pixels = draw((Math.PI * 2 * i) / frames, w, h);
    ctx.putImageData(new ImageData(pixels, w, h), (i % columns) * w, Math.floor(i / columns) * h);
  }
  return sheet.convertToBlob({ type: "image/webp", quality: 0.9 });
}

/** @param task - A single bounded build. The owner serializes requests and drops stale replies. */
async function run(task: Task): Promise<void> {
  const send = (result: Output, transfer: Transferable[] = []) => {
    scope.postMessage({ ...result, token: task.token }, transfer);
  };
  try {
    const { builders, catalog } = await installed;
    if (task.kind === "catalog") {
      send({ kind: "catalog", catalog });
      return;
    }
    const item = builders.get(task.key);
    if (!item) throw Error("Builder not installed.");
    const values = checkedValues(
      item,
      task.kind === "build" ? task.values : item.presets[0]?.values,
    );
    const model = await item.build(values);
    const summary = measure(model);
    if (task.kind === "build") {
      const buffers = rigBuffers(model.rig, model.meshes, 64 * 1024 * 1024);
      for (const mesh of model.meshes)
        for (const array of [mesh.indices, mesh.positions, mesh.normals, mesh.colors, mesh.flow])
          if (array?.buffer instanceof ArrayBuffer) buffers.add(array.buffer);
      send({ kind: "build", model, summary }, Array.from(buffers));
    } else send({ kind: task.kind, image: await picture(model, task.kind === "spin") });
  } catch (error) {
    send({
      kind: "error",
      error:
        error instanceof Error
          ? error.message.slice(0, 220)
          : "Builder refused the current inputs.",
    });
  }
}
scope.onmessage = (event: MessageEvent<Task>) => {
  void run(event.data);
};
