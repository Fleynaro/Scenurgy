import type {
  EquipmentBody,
  GalleryBuilder,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { rigBuffers } from "@scenurgy/asset-sdk";

/** Diagnostic receipt on a successful fit, not a saved appearance or a claim
 * that the old rendered geometry can stand in for a changed garment. */
export interface WardrobeReceipt {
  readonly actor: string;
  readonly reused: boolean;
  readonly storageBytes: number;
  readonly copiedBytes: number;
}

interface Resident {
  readonly key: string;
  readonly builder: GalleryBuilder;
  readonly build: GalleryBuilder["equipmentBody"];
  readonly values: GalleryValues;
  readonly body: EquipmentBody;
  readonly storageBytes: number;
  readonly buffers: ReadonlySet<ArrayBuffer>;
}

/** One installed, opt-in neutral body. Bound backing allocations, not just
 * visible triangle streams: sleeves may share a slice of a larger buffer,
 * and the face masked by a helmet is needed when the helmet comes off.
 * Plain descriptors are bounded separately, without pretending that the
 * JS engine has a predictable per-object heap layout.
 * @param body - Neutral worker-owned body, after a successful fit.
 * @param values - Complete body settings retained with this actor.
 * @returns Its unique backing bytes, or no admission for non-plain/oversize
 * providers. A declined body still works via the ordinary one-shot path. */
function inventory(body: EquipmentBody, values: GalleryValues) {
  const seen = new Set<object>();
  const buffers = new Set<ArrayBuffer>();
  let storageBytes = 0,
    entries = 0,
    text = 0;
  function visit(value: unknown, depth: number): boolean {
    if (++entries > 32768 || depth > 32) return false;
    if (typeof value === "string") return (text += value.length) <= 262144;
    if (typeof value === "function" || typeof value === "symbol") return false;
    if (!value || typeof value !== "object" || seen.has(value)) return true;
    seen.add(value);
    if (ArrayBuffer.isView(value)) return visit(value.buffer, depth + 1);
    if (value instanceof ArrayBuffer) {
      if (!value.byteLength) return false;
      storageBytes += value.byteLength;
      buffers.add(value);
      return storageBytes <= 8 * 1024 * 1024;
    }
    const prototype: unknown = Object.getPrototypeOf(value);
    if (Array.isArray(value)) {
      if (value.length > 32768) return false;
    } else if (prototype !== Object.prototype && prototype !== null) return false;
    for (const key of Object.keys(value)) {
      text += key.length;
      if (text > 262144 || !visit(Reflect.get(value, key), depth + 1)) return false;
    }
    return true;
  }
  return visit(values, 0) && visit(body, 0) ? { buffers, storageBytes } : undefined;
}

/** @param a - Immutable admitted parameters. @param b - Freshly checked request.
 * @returns Exact equality including seed, ancestry, detail levels and any
 * future rig controls. LOD alone does not change a character's stable ID. */
function sameValues(a: GalleryValues, b: GalleryValues) {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => Object.hasOwn(b, k) && Object.is(a[k], b[k]))
  );
}

/** One editor worker, one neutral actor. Never cache posed results, recipes,
 * fitted garment buffers or a rendering context. Every change still runs the
 * normal slot, clearance, masking and deformation checks for the entire look. */
export class RetainedWardrobe {
  private resident: Resident | undefined;
  private revision = 0;
  private readonly receipts = new WeakMap<
    GalleryModel,
    { actor: string; reused: boolean; storageBytes: number; buffers: ReadonlySet<ArrayBuffer> }
  >();

  clear() {
    this.resident = undefined;
    this.revision++;
  }

  /** @param key - Exact registry key including the pack.
   * @param builder - Installed body provider; swapping its implementation
   * invalidates the previous entry even if the card key did not change.
   * @param values - Strictly admitted body controls, never the outfit.
   * @param compose - Same fit procedure as the uncached path.
   * @returns A new view over the original rig with current clothing. */
  async fit(
    key: string,
    builder: GalleryBuilder,
    values: GalleryValues,
    compose: (body: EquipmentBody) => GalleryModel,
  ) {
    if (!builder.equipmentBody) throw Error("Missing equipment body");
    if (!builder.retainEquipmentBody) {
      this.clear();
      return compose(await builder.equipmentBody(values));
    }
    const previous = this.resident;
    const reused =
      previous &&
      previous.key === key &&
      previous.builder === builder &&
      previous.build === builder.equipmentBody &&
      sameValues(previous.values, values) &&
      [...previous.buffers].every((b) => b.byteLength > 0);
    if (!reused) this.clear();
    const revision = this.revision;
    const body = reused ? previous.body : await builder.equipmentBody(values);
    const model = compose(body);
    // A cancelled or superseded preparation cannot evict a newer actor.
    if (revision !== this.revision) return model;
    const allocation = reused ? previous : inventory(body, values);
    if (allocation) {
      const { buffers, storageBytes } = allocation;
      this.resident = {
        builder,
        build: builder.equipmentBody,
        key,
        values: { ...values },
        body,
        buffers,
        storageBytes,
      };
      this.receipts.set(model, {
        actor: body.target.instanceId,
        reused: !!reused,
        storageBytes,
        buffers,
      });
    }
    return model;
  }

  /** Preserve transfer ownership of newly fitted streams, but let structured
   * clone copy shared body buffers. A single detached rig stream can invalidate
   * all subsequent refits. Include the original model when partitioning made
   * a fresh envelope, and charge each copied backing allocation once.
   * @param original - Successful unpartitioned fit.
   * @param model - Validated worker output.
   * @returns Transfer list and optional accounting for this job only. */
  delivery(original: GalleryModel, model: GalleryModel) {
    const buffers = rigBuffers(model.rig, model.meshes, 64 * 1024 * 1024);
    for (const mesh of model.meshes)
      for (const array of [
        mesh.indices,
        mesh.positions,
        mesh.normals,
        mesh.colors,
        mesh.flow,
        mesh.surfaceMap?.rgba,
        mesh.surfaceMap?.physical?.normal,
        mesh.surfaceMap?.physical?.roughMetal,
        mesh.surfaceMap?.uv,
      ])
        if (array?.buffer instanceof ArrayBuffer) buffers.add(array.buffer);
    const fit = this.receipts.get(original);
    // An earlier, superseded result (or a secondary projection) may still
    // alias an allocation in the current actor. Protect that actor even
    // when this result has no matching receipt of its own.
    if (this.resident && this.resident.buffers !== fit?.buffers)
      for (const backing of this.resident.buffers) buffers.delete(backing);
    if (!fit) return { transfer: Array.from(buffers) };
    let copiedBytes = 0;
    for (const buffer of fit.buffers) if (buffers.delete(buffer)) copiedBytes += buffer.byteLength;
    const { actor, reused, storageBytes } = fit;
    const receipt: WardrobeReceipt = { actor, reused, storageBytes, copiedBytes };
    return { transfer: Array.from(buffers), receipt };
  }
}
