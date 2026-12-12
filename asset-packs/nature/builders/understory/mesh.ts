import { parseLocalId } from "@scenurgy/contracts";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import type { SurfaceRange } from "@scenurgy/asset-sdk";
import { sat } from "../tree/growth/arbor";

export const levels = [0, 1, 2, 3] as const;
/** Inspection, close, middle distance and silhouette. Not part of a shape. */
export type Level = (typeof levels)[number];
/** @param key - Stable part address within a single specimen. */
export const local = (key: string) => parseLocalId(key, "/understory");

/** A recognisable occurrence, not a material draw. The same IDs are used by
 * the recipe, the single draw's partitions and every surviving level. */
export interface Feature {
  /** Feature-local key in the parent's asset frame. */ readonly slot: LocalId;
  /** Concrete semantic class (e.g. Culm, Spike). */ readonly role: string;
  /** Logical parent, not the previously emitted mesh. */ readonly parent: string | undefined;
  /** Physical medium, distinct from the visual finish. */ readonly medium: string;
  /** Surface treatment / material role. */ readonly look: string;
}

/** @param n - Number of packed vertices. @returns Index bytes for a triangle.
 * An index of 65535 can be treated as primitive restart in WebGL2. */
const indexStride = (n: number) => (n < 65536 ? 6 : 12);

/** Count-only walk. Emission and preparation share the *same* control flow;
 * no vertex/normal buffers exist for a tier the caller did not request. */
export class Schedule {
  /** Exact coverage in emission order. */ readonly features: Feature[] = [];
  /** Number of positions, normals and colours, in tuples. */ vertices = 0;
  /** Indexed triangles, not the number of vertices. */ triangles = 0;
  /** @returns Exact transferred geometry bytes. No texture/instance charges here. */
  get bytes() {
    return 40 * this.vertices + indexStride(this.vertices) * this.triangles;
  }
}

/** Exactly sized output for one shared dielectric draw. Positions are rounded
 * once, at the same boundary used by a consuming worker. */
export class Mesh {
  /** Metres in common asset XYZ axes. */ readonly positions: Float32Array;
  /** Outward / upper unit normals. */ readonly normals: Float32Array;
  /** Linear RGBA multipliers. */ readonly colors: Float32Array;
  /** Triangles. */ readonly indices: Uint16Array | Uint32Array;
  /** Exact partition sizes, relative to this batch. */ readonly surfaces: SurfaceRange[] = [];
  /** Next unused tuple. */ private n = 0;
  /** Next unused individual index. */ private offset = 0;

  /** @param s - Admitted exact schedule, checked before allocating. */
  constructor(s: Schedule) {
    this.positions = new Float32Array(3 * s.vertices);
    this.normals = new Float32Array(3 * s.vertices);
    this.colors = new Float32Array(4 * s.vertices);
    this.indices =
      indexStride(s.vertices) === 6
        ? new Uint16Array(3 * s.triangles)
        : new Uint32Array(3 * s.triangles);
  }

  /** @param p - Local position. @param n - Unit normal. @param colour - Linear albedo.
   * @param light - Local pigment gradient (not a camera light). @returns Vertex index. */
  vertex(p: Vec3, n: Vec3, colour: Vec3, light = 1) {
    const i = this.n++;
    this.positions.set(p, 3 * i);
    this.normals.set(n, 3 * i);
    for (const k of [0, 1, 2] as const) this.colors[4 * i + k] = sat(colour[k] * light);
    this.colors[4 * i + 3] = 1;
    return i;
  }

  /** @param a - First index. @param b - Second. @param c - Third.
   * Ring caps and curled leaves have opposite local orientations. Choose
   * winding against the intended surface normal using the actual Float32
   * inputs. A collapsed face is a failed construction, not an absent bud. */
  triangle(a: number, b: number, c: number) {
    const d = (i: number, k: number) =>
      Number(this.positions[i * 3 + k]) - Number(this.positions[a * 3 + k]);
    const n = (k: number) =>
      Number(this.normals[3 * a + k]) +
      Number(this.normals[3 * b + k]) +
      Number(this.normals[3 * c + k]);
    const alignment =
      (d(b, 1) * d(c, 2) - d(b, 2) * d(c, 1)) * n(0) +
      (d(b, 2) * d(c, 0) - d(b, 0) * d(c, 2)) * n(1) +
      (d(b, 0) * d(c, 1) - d(b, 1) * d(c, 0)) * n(2);
    if (!Number.isFinite(alignment) || alignment === 0) throw Error("Collapsed understory face");
    this.indices[this.offset++] = a;
    this.indices[this.offset++] = alignment > 0 ? b : c;
    this.indices[this.offset++] = alignment > 0 ? c : b;
  }

  /** @param key - Surface ID. @param draw - Contiguous body of its writer. */
  part(key: LocalId, draw: (m: Mesh) => void) {
    const firstIndex = this.offset;
    draw(this);
    this.surfaces.push({ slot: key, firstIndex, indexCount: this.offset - firstIndex });
  }

  /** @returns The batch, not an entire level bank. A colour field is vertex
   * sampled; triplanar mapping specifies a one-metre future finish scale. */
  finish() {
    if (this.n * 3 !== this.positions.length || this.offset !== this.indices.length)
      throw Error("Understory schedule mismatch");
    return {
      id: local("understory"),
      indices: this.indices,
      positions: this.positions,
      normals: this.normals,
      colors: this.colors,
      surfaces: this.surfaces,
      mapping: { kind: "triplanar", metresPerUnit: 1 },
    } as const;
  }
}

/** One walk either counts or writes; the path never knows a preset name. */
export class Pass {
  /** @param level - Requested tier. @param target - Count table or exact writer. */
  constructor(
    readonly level: Level,
    private readonly target: Schedule | Mesh,
  ) {}

  /** @param name - Stable address. @param role - Class. @param parent - Owner.
   * @param medium - Substance. @param look - Finish. @param body - Primitive(s). */
  part(
    name: string,
    role: string,
    parent: string | undefined,
    medium: string,
    look: string,
    body: () => void,
  ) {
    const slot = local(name);
    if (this.target instanceof Schedule) {
      this.target.features.push({ slot, role, parent, medium, look });
      body();
    } else this.target.part(slot, body);
  }

  /** @param vertices - Exact vertex tuples. @param triangles - Face count.
   * @param body - Deferred mesh-only work; never run during preparation. */
  emit(vertices: number, triangles: number, body: (m: Mesh) => void) {
    if (this.target instanceof Schedule) {
      this.target.vertices += vertices;
      this.target.triangles += triangles;
    } else body(this.target);
  }
}
