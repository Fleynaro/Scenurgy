import { installation } from "../composition/installed-packs";
import { Telemetry } from "@scenurgy/telemetry";
import { rigBuffers } from "@scenurgy/asset-sdk";
import type { GalleryBuilder, GalleryModel } from "@scenurgy/asset-sdk";
import { buildPreview, discoverWardrobe, type WardrobeModule } from "./wardrobe-registry";
import { discover, measure } from "./catalog";
import type { Output, Task } from "./jobs";
import { columns, rows, frames } from "./jobs";
import { stageFor } from "./rendering/quality";
import { createThumbnail } from "./rendering/thumbnail";

// A trusted module beside a pack opts it into preview. The player and World registries
// never import this glob or receive gallery presets.
const installed = discoverWardrobe(
  discover(
    import.meta.glob<{ default: readonly GalleryBuilder[] }>("../../../asset-packs/*/gallery.ts"),
  ),
  import.meta.glob<WardrobeModule>("../../../asset-packs/*/wearables.ts"),
);
const telemetry = new Telemetry("scenurgy.gallery.worker", false);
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
    if (task.kind === "motion") {
      const span = telemetry.start(
        "motion.bake",
        {
          "motion.provider": task.provider,
          "motion.version": task.version,
          "motion.frames": task.count,
          "motion.seed": task.request.seed,
        },
        telemetry.extract(task.trace ?? {}),
      );
      let done = false;
      try {
        const provider = (await installation.motions()).find(
          (p) => p.id === task.provider && p.version === task.version,
        );
        if (!provider || !Number.isInteger(task.count) || task.count < 0 || task.count > 181)
          throw Error("Invalid motion bake");
        telemetry.log("debug", "motion.compile", span);
        const program = provider.compile(task.rig, task.request);
        const frames = Array.from({ length: task.count }, (_, i) => program.sample(i / 30));
        span.setAttribute(
          "motion.diagnostics",
          frames.reduce((n, f) => n + f.diagnostics.length, 0),
        );
        telemetry.log("trace", "motion.bake.complete", span);
        send({ kind: "motion", frames });
        done = true;
      } finally {
        telemetry.finish(span, done ? "ok" : "error");
      }
      return;
    }
    const registry = await installed;
    if (task.kind === "catalog") {
      send({ kind: "catalog", catalog: registry.catalog });
      return;
    }
    const model = await buildPreview(registry, task.key, task.kind === "build" ? task : undefined);
    const summary = measure(model);
    if (task.kind === "build") {
      const buffers = rigBuffers(model.rig, model.meshes, 64 * 1024 * 1024);
      for (const mesh of model.meshes)
        for (const array of [
          mesh.indices,
          mesh.positions,
          mesh.normals,
          mesh.colors,
          mesh.flow,
          mesh.surfaceMap?.rgba,
          mesh.surfaceMap?.uv,
        ])
          if (array?.buffer instanceof ArrayBuffer) buffers.add(array.buffer);
      // Reconstruct only the bounded hint. No pack closure or arbitrary
      // service payload can ride the extra stage property to the UI.
      const stage = stageFor(model, registry.builders.get(task.key));
      send({ kind: "build", model: { ...model, stage }, summary }, Array.from(buffers));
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
