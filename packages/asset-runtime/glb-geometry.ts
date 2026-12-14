import { ContractFault } from "@scenurgy/contracts";
import { glbArray, glbIndex, glbRecord, invalidGlb } from "./glb-fields";

/** One packed array window inside the verified BIN chunk. */
interface AccessorWindow {
  /** First data byte relative to the binary payload. */ readonly start: number;
  /** Number of scalar or vector elements. */ readonly count: number;
  /** glTF component enum. */ readonly component: number;
}

/** Temporary import limits, before any geometry is allocated. */
export interface GlbGeometryLimits {
  /** Maximum cumulative decoded position, normal and index bytes. */ readonly bytes: number;
  /** Maximum cumulative decoded reference triangles. */ readonly triangles: number;
}

/** Material-attributed asset-local buffers decoded from one authored primitive. */
export interface GlbPrimitive {
  /** Packed declared node-local positions. */ readonly positions: Float32Array;
  /** Packed declared node-local directions. */ readonly normals: Float32Array;
  /** Triangle indices in glTF winding order. */ readonly indices: Uint16Array | Uint32Array;
  /** Material index retained for the exact design's explicit slot binding. */ readonly material: number;
}

const float32 = 5126;
const unsignedByte = 5121;
const unsignedShort = 5123;
const unsignedInt = 5125;

/** Reads non-interleaved primitive arrays from one pinned embedded buffer. */
export class GlbGeometryReader {
  /** Independently bounded accessor references. */ private readonly accessors: readonly unknown[];
  /** Embedded buffer views. */ private readonly views: readonly unknown[];
  /** Declared logical data bytes, excluding GLB alignment padding. */ private readonly bufferBytes: number;
  /** Bytes charged for owned output arrays even when inputs share a view. */ private bytes = 0;
  /** Triangles charged across the complete import. */ private triangles = 0;

  /**
   * @param metadata - Detached JSON chunk already parsed from verified bytes.
   * @param binary - View onto the original little-endian embedded payload.
   * @param limits - Trusted allocator's cumulative CPU budget.
   */
  public constructor(
    metadata: Readonly<Record<string, unknown>>,
    private readonly binary: DataView,
    private readonly limits: GlbGeometryLimits,
  ) {
    if (![limits.bytes, limits.triangles].every((cap) => Number.isSafeInteger(cap) && cap >= 0))
      throw new RangeError("Invalid authored geometry budget");
    this.accessors = glbArray(metadata.accessors, "/accessors", 8192);
    this.views = glbArray(metadata.bufferViews, "/bufferViews", 8192);
    const [embedded] = glbArray(metadata.buffers, "/buffers", 1);
    const record = glbRecord(embedded, "/buffers/0");
    if (record.uri !== undefined)
      invalidGlb("/buffers/0/uri", "Only the embedded offline buffer is supported");
    this.bufferBytes = glbIndex(record.byteLength, "/buffers/0/byteLength");
    if (this.bufferBytes > binary.byteLength || binary.byteLength - this.bufferBytes > 3)
      invalidGlb("/buffers/0/byteLength", "Embedded buffer length differs from its pinned chunk");
  }

  /**
   * @param value - Authored glTF primitive metadata.
   * @param path - Primitive pointer used in rejection details.
   * @returns Bounded and separately owned geometry arrays.
   */
  public primitive(value: unknown, path: string): GlbPrimitive {
    const row = glbRecord(value, path);
    const attributes = glbRecord(row.attributes, path + "/attributes");
    if (
      (row.mode ?? 4) !== 4 ||
      row.targets !== undefined ||
      row.extensions !== undefined ||
      Object.keys(attributes).some((key) => key !== "POSITION" && key !== "NORMAL")
    )
      invalidGlb(path, "Expected an uncompressed indexed position/normal triangle primitive");
    const p = this.window(attributes.POSITION, "VEC3", [float32], path + "/attributes/POSITION");
    const n = this.window(attributes.NORMAL, "VEC3", [float32], path + "/attributes/NORMAL");
    const i = this.window(
      row.indices,
      "SCALAR",
      [unsignedByte, unsignedShort, unsignedInt],
      path + "/indices",
    );
    const material = glbIndex(row.material, path + "/material");
    if (p.count !== n.count || i.count % 3 !== 0)
      invalidGlb(path, "Attribute counts or triangle topology disagree");
    // Widen byte indices to the engine's smallest supported GPU index type.
    // Charge the copied representation rather than the smaller file span.
    this.bytes += p.count * 24 + i.count * (i.component === unsignedInt ? 4 : 2);
    this.triangles += i.count / 3;
    if (this.bytes > this.limits.bytes || this.triangles > this.limits.triangles)
      throw new ContractFault(
        "BudgetExceeded",
        "/model" + path,
        "Authored geometry exceeds budget",
      );
    return {
      positions: this.vectors(p, path),
      normals: this.vectors(n, path),
      indices: this.indices(i, p.count, path),
      material,
    };
  }

  /**
   * @param index - Metadata reference to an accessor.
   * @param shape - Supported accessor cardinality.
   * @param components - Allowed glTF scalar formats.
   * @param path - Source reference path.
   * @returns Checked packed data range without allocating its arrays.
   */
  private window(
    index: unknown,
    shape: "VEC3" | "SCALAR",
    components: readonly number[],
    path: string,
  ): AccessorWindow {
    const accessor = glbRecord(this.accessors[glbIndex(index, path)], path);
    const component = glbIndex(accessor.componentType, path + "/componentType");
    if (
      accessor.type !== shape ||
      !components.includes(component) ||
      accessor.sparse !== undefined ||
      (accessor.normalized !== undefined && accessor.normalized !== false)
    )
      invalidGlb(path, "Unsupported accessor representation");
    const view = glbRecord(
      this.views[glbIndex(accessor.bufferView, path + "/bufferView")],
      path + "/bufferView",
    );
    const width = component === unsignedByte ? 1 : component === unsignedShort ? 2 : 4;
    const packed = width * (shape === "VEC3" ? 3 : 1);
    if (
      view.buffer !== 0 ||
      view.extensions !== undefined ||
      (view.byteStride !== undefined && view.byteStride !== packed)
    )
      invalidGlb(path, "Expected tightly packed data in the embedded buffer");
    const offset = glbIndex(view.byteOffset ?? 0, path + "/bufferView/byteOffset");
    const size = glbIndex(view.byteLength, path + "/bufferView/byteLength");
    const local = glbIndex(accessor.byteOffset ?? 0, path + "/byteOffset");
    const count = glbIndex(accessor.count, path + "/count");
    // Subtract within checked lengths before multiplying the untrusted count.
    // An accessor must fit its own view as well as the entire BIN payload.
    if (
      offset > this.bufferBytes ||
      size > this.bufferBytes - offset ||
      local > size ||
      offset % width !== 0 ||
      local % width !== 0 ||
      count === 0 ||
      count > Math.floor((size - local) / packed)
    )
      invalidGlb(path, "Accessor exceeds its declared range or alignment");
    return { start: offset + local, count, component };
  }

  /** @param window - Checked packed FLOAT VEC3 accessor. @param path - Source pointer. @returns Finite component array. */
  private vectors(window: AccessorWindow, path: string): Float32Array {
    const result = new Float32Array(window.count * 3);
    for (let i = 0; i < result.length; i++) {
      const value = this.binary.getFloat32(window.start + 4 * i, true);
      if (!Number.isFinite(value)) invalidGlb(path, "Nonfinite authored vertex component");
      result[i] = value;
    }
    return result;
  }

  /**
   * @param window - Checked unsigned SCALAR accessor.
   * @param vertices - Number of position vertices in this primitive.
   * @param path - Source pointer.
   * @returns Index data with every index checked against this primitive.
   */
  private indices(
    window: AccessorWindow,
    vertices: number,
    path: string,
  ): Uint16Array | Uint32Array {
    const width =
      window.component === unsignedByte ? 1 : window.component === unsignedShort ? 2 : 4;
    const result = width === 4 ? new Uint32Array(window.count) : new Uint16Array(window.count);
    for (let i = 0; i < result.length; i++) {
      const at = window.start + width * i;
      const vertex =
        width === 1
          ? this.binary.getUint8(at)
          : width === 2
            ? this.binary.getUint16(at, true)
            : this.binary.getUint32(at, true);
      if (vertex >= vertices) invalidGlb(path, "Triangle index outside its vertex array");
      result[i] = vertex;
    }
    return result;
  }
}
