import {
  createGalleryDamageSession,
  type GalleryDamageSession,
  type FractureHit,
} from "@scenurgy/asset-runtime";
import {validCellId,validSpatialPlan} from "./spatial-plan";
import { bodyBalance } from "./range/balance";
import { installation } from "../assets/installed-packs";
import { Telemetry } from "@scenurgy/telemetry";
import { RetainedWardrobe } from "./retained-wardrobe";
import type { GalleryBuilder, GalleryGeometryQuality, GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { buildPreview, discoverWardrobe, type WardrobeModule } from "./wardrobe-registry";
import { bindMechanisms } from "./interactions/partition";
import { checkedValues,discover, measure } from "./catalog";
import type { Output, Task } from "./jobs";
import { columns, rows, frames } from "./jobs";
import { isViewingQuality, stageFor } from "./rendering/quality";
import { createThumbnail } from "./rendering/thumbnail";

// A trusted module beside a pack opts it into preview. The player and World registries
// never import this glob or receive gallery presets.
const wardrobe = new RetainedWardrobe();
const installed = discoverWardrobe(
  discover(
    import.meta.glob<{ default: readonly GalleryBuilder[] }>("../../../asset-packs/*/gallery.ts"),
    // Only Vite development serves raw dependency graphs. Production chunks
    // already coalesce their files and must not fetch extra preload modules.
    import.meta.env.DEV ? import.meta.glob("../../../asset-packs/*/gallery.preload.ts") : undefined,
  ),
  import.meta.glob<WardrobeModule>("../../../asset-packs/*/wearables.ts"),
);
/** Validate the primitive across the serialized worker boundary. */
function validGeometryQuality(value: unknown): value is GalleryGeometryQuality {
  return value === "eco" || value === "standard" || value === "high" || value === "ultra";
}
const telemetry = new Telemetry("scenurgy.gallery.worker", false);
const scope = self as unknown as DedicatedWorkerGlobalScope;

// GallerySession serializes requests; this is one worker-local scratch copy,
// never a second pool or a mutation of the displayed model or signed World.
// A late close from a cancelled preview must not release a newer one.
let range:
  | {
      epoch: number;
      damage: GalleryDamageSession;
      balance: ReturnType<typeof bodyBalance>;
      hit: FractureHit | undefined;
    }
  | undefined;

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

/** @param mesh - Surviving or separated batch in the worker.
 * @returns Geometry using the already uploaded source material. Never send
 * shared atlas bytes per section or transfer the worker's live stock. */
function resident(mesh: GalleryMesh): GalleryMesh {
  return mesh.surfaceMap
    ? { ...mesh, surfaceMap: { ...mesh.surfaceMap, rgba: new Uint8Array(0) } }
    : mesh;
}

/** @param task - A single bounded build. The owner serializes requests and drops stale replies. */
async function run(task: Task): Promise<void> {
  const send = (result: Output, transfer: Transferable[] = []) => {
    scope.postMessage({ ...result, token: task.token }, transfer);
  };
  try {
    if (task.kind === "range.close") {
      if (range?.epoch === task.epoch) range = undefined;
      send({ kind: task.kind });
      return;
    }
    if (
      task.kind === "range.pick" ||
      task.kind === "range.impact" ||
      task.kind === "range.deform"
    ) {
      if (!range || range.epoch !== task.epoch) throw Error("Flight expired. Reopen the range.");
      if (task.kind === "range.pick") {
        range.hit = range.damage.pick(task.origin, task.direction);
        send({ kind: task.kind, hit: range.hit });
      } else {
        const hit = range.hit;
        if (!hit) throw Error("No pending contact.");
        range.hit = undefined;
        // The same pick and revision cover both tools. Never reconstruct the
        // intact model here: a later cut must see the already bent surface.
        const delta =
          task.kind === "range.deform"
            ? range.damage.deform(hit, task.intensity, task.areaScale)
            : range.damage.impact(hit, task.intensity, task.radiusScale);
        // Clone only changed geometry. Transferring the current indices would
        // detach the survivor tree used by the next pick. Map pixels are already
        // resident on the GPU; only the UV coordinates can have changed.
        const changed = delta.changed.map(({ index, mesh }) => ({
          index,
          mesh: resident(mesh),
        }));
        const detached = delta.detached?.map((group) => ({
          ...group,
          meshes: group.meshes.map(resident),
        }));
        send({
          kind: task.kind,
          response: range.balance(delta, hit, task.intensity),
          delta: { ...delta, changed, ...(detached ? { detached } : {}) },
        });
      }
      return;
    }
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
    if (task.kind==="cell" || task.kind==="build" && task.streaming===true) {
      const builder=registry.builders.get(task.key),spatial=builder?.spatial;
      if(!builder||!spatial||task.outfit.length)throw Error("This asset does not support spatial inspection.");
      const values=checkedValues(builder,task.values);
      if(task.kind==="cell"){
        if(!validCellId(task.cellId)||!(["near","mid","far"] as const).includes(task.lod))throw Error("Invalid game cell.");
        const start=performance.now(),model=await spatial.cell(values,task.cellId,task.lod);let bytes=0;const transfer:Transferable[]=[];
        if(model.meshes.length){measure(model);for(const b of new Set(model.meshes.flatMap(m=>[m.positions.buffer,m.indices.buffer,...(m.normals?[m.normals.buffer]:[])]))){if(b instanceof ArrayBuffer){transfer.push(b);bytes+=b.byteLength;}}}
        if(bytes>64e6)throw Error("Game cell too large.");send({kind:"cell",model,buildMs:performance.now()-start},transfer);
      }else{const {model,plan}=await spatial.open(values);if(!validSpatialPlan(plan))throw Error("Invalid game grid.");
        send({kind:"build",model:{...model,stage:stageFor(model,builder)},summary:measure(model),spatialPlan:plan});
      }return;
    }
    if (task.kind === "range.open") {
      wardrobe.clear();
      range = undefined;
      const raw = await buildPreview(
        registry, task.key,
        { ...task, values: { ...task.values, destructible: true } },
        undefined,
        isViewingQuality(task.textureQuality) ? task.textureQuality : undefined,
        validGeometryQuality(task.geometryQuality) ? task.geometryQuality : undefined,
      );
      measure(raw, task.textureQuality === "ultra");
      const model = bindMechanisms(raw);
      if (model !== raw) measure(model, task.textureQuality === "ultra");
      // A capable builder may add concealed geometry at the tail. A missed
      // prefix would bind an edited surface to the wrong material or hide
      // the wrong intact draw. Reject it before installing any live session.
      for (const [index, base] of task.prefix.entries()) {
        const draw = model.meshes[index];
        if (
          !draw ||
          draw.part !== base.part ||
          draw.material !== base.material ||
          draw.positions.length !== base.coordinates ||
          draw.indices.length !== base.indices
        )
          throw Error("Damage projection did not preserve the displayed model.");
      }
      const extra = model.meshes.slice(task.prefix.length);
      const damage = createGalleryDamageSession(model);
      if (!model.fracture) throw Error("Missing damage projection.");
      range = {
        epoch: task.token,
        damage,
        balance: bodyBalance(model.fracture, model.meshes, task.supported),
        hit: undefined,
      };
      send({ kind: task.kind, epoch: task.token, scale: damage.scale, extra });
      return;
    }
    // Thumbnails and source projections cannot borrow the interactive
    // actor. Starting a damage session explicitly releases it above.
    const sourceQuality =
      task.kind === "build" &&
      task.projection !== "source" &&
      !task.outfit.length &&
      registry.builders.get(task.key)?.buildInspection &&
      isViewingQuality(task.textureQuality)
        ? task.textureQuality
        : undefined;
    if(task.kind==="cover"||task.kind==="spin"){const card=registry.builders.get(task.key);
      if(card?.spatial){const v=checkedValues(card,card.presets[0]?.values??{}),mini=await card.spatial.cell(v,"overview","far");
        measure(mini);send({kind:task.kind,image:await picture(mini,task.kind==="spin")});return;}}
    const raw = await buildPreview(
      registry,
      task.key,
      task.kind === "build" ? task : undefined,
      task.kind === "build" && task.projection !== "source" ? wardrobe : undefined,
      sourceQuality,
      task.kind === "build" && task.projection !== "source" && validGeometryQuality(task.geometryQuality)
        ? task.geometryQuality
        : undefined,
    );
    const metrics = measure(raw, sourceQuality === "ultra");
    const model = task.kind === "build" && task.projection !== "source" ? bindMechanisms(raw) : raw;
    const summary = raw === model ? metrics : measure(model, sourceQuality === "ultra");
    if (task.kind === "build") {
      const { transfer, receipt } = wardrobe.delivery(raw, model);
      // Reconstruct only the bounded hint. No pack closure or arbitrary
      // service payload can ride the extra stage property to the UI.
      const stage = stageFor(model, registry.builders.get(task.key));
      send(
        {
          kind: "build",
          model: { ...model, stage },
          summary,
          ...(receipt && { fitting: receipt }),
        },
        transfer,
      );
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
