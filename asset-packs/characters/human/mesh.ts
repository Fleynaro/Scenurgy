import { parseLocalId } from "@scenurgy/contracts";
import type { GeometryBatch, RigJoint, SurfaceRange, VertexMorph } from "@scenurgy/asset-sdk";

/** Absolute XYZ metres in right-handed bind space, or a dimensionless RGB multiplier. */
export type V = readonly [number, number, number];
/** One rigid assignment or a smooth blend of up to four bone influences. */
export type Skin = string | readonly (readonly [string, number])[];
/** Optional skin pigment in bind space. Explicit tints, e.g. the facial
 * complexion, take precedence. Clothing uses independent material streams.
 * @param at - Asset coordinates in metres. @param skin - Joint influences.
 * @returns Linear RGB multipliers for one vertex of exposed skin. */
export type Pigment = (at: V, skin: Skin) => V;
/** Ordered, decreasing tessellation. */
export type Level = 0 | 1 | 2;
/** Additive vertex offsets in metres, addressed by facial coefficient name. */
type Offsets = Readonly<Record<string, V>>;
/** No geometry is allocated for a declaration until that representation is requested. */
type Draw = (m: Mesh, lod: Level) => void;
/** Position and hierarchy are shared by all LODs, even for an omitted fine surface. */
interface Component {
  /** Stable occurrence. */ readonly id: string;
  /** Local semantic type. */ readonly type: string;
  /** Logical parent, null at root. */ readonly parent: string | null;
  /** Absolute reference point. */ readonly at: V;
  /** Absent for hierarchy-only nodes. */ readonly surface?: {
    /** Shared palette key. */ readonly paint: string;
    /** Coarsest representation still drawing this part. */ readonly last: Level;
    /** Pure section emitter. */ readonly draw: Draw;
  };
}

/** The caller owns a fresh draft for each preparation and materialization.
 * No renderer handles, mutable rig state or cached work cross jobs. */
export class Draft {
  /** @param fibres - Finishes whose near grid follows a growth direction.
   * Empty by default so historical providers keep their original mapping.
   * @param pigment - Optional default colour field for exposed skin.
   * @param legacyRig - Restore palette and weights from the exact retained pin. */
  constructor(
    private readonly fibres: readonly string[] = [],
    private readonly pigment?: Pigment,
    public readonly legacyRig = false,
  ) {}
  /** Construction order, independent of material batching. */
  readonly parts: Component[] = [];
  /** Absolute rest pose, with parents always preceding children. */
  readonly joints: RigJoint[] = [];
  /** Bone number used by every material in this build. */
  private readonly bones = new Map<string, number>();

  /** @param id - Joint key. @param parent - Previously defined joint or null.
   * @param at - Rotation centre in asset space. */
  joint(id: string, parent: string | null, at: V): void {
    const index = parent === null ? -1 : this.bones.get(parent);
    if (index === undefined || this.bones.has(id)) throw Error("Invalid joint " + id);
    this.bones.set(id, this.joints.length);
    this.joints.push({ id, parent: index, at });
  }
  /** @param id - Group name. @param type - Vocabulary term.
   * @param parent - Owner. @param at - Semantic datum. No phantom surface. */
  group(id: string, type: string, parent: string | null, at: V): void {
    this.parts.push({ id, type, parent, at });
  }
  /** @param id - Occurrence name. @param type - Vocabulary term.
   * @param parent - Owning part. @param at - Datum, metres.
   * @param paint - Palette role. @param last - Coarsest visible level.
   * @param draw - Emit once into the shared material stream on demand. */
  part(
    id: string,
    type: string,
    parent: string | null,
    at: V,
    paint: string,
    last: Level,
    draw: Draw,
  ): void {
    this.parts.push({ id, type, parent, at, surface: { paint, last, draw } });
  }
  /** @param level - Requested detail. @param signal - Worker cancellation.
   * @returns One contiguous draw per finish with a complete range partition. */
  render(level: Level, signal: AbortSignal): GeometryBatch[] {
    const streams = new Map<string, Mesh>();
    for (const { surface, id } of this.parts) {
      signal.throwIfAborted();
      if (!surface || surface.last < level) continue;
      const { paint, draw } = surface;
      let m = streams.get(paint);
      if (!m) {
        m = new Mesh(
          this.bones,
          level === 0 && this.fibres.includes(paint),
          paint === "skin" ? this.pigment : undefined,
        );
        streams.set(paint, m);
      }
      draw(m, level);
      m.end(id);
    }
    return Array.from(streams, ([paint, m]) => m.finish(paint));
  }
}

/** @param data - Packed stream. @param index - Scalar offset.
 * @returns An existing component, never implicit zero on a bad reference. */
function read(data: ArrayLike<number>, index: number): number {
  const value = data[index];
  if (value === undefined) throw Error("Invalid human mesh index");
  return value;
}

/** Geometry and deformation writer for one material. We round positions
 * before computing areas so that the CPU and uploaded topology agree. */
export class Mesh {
  /** Bind positions, RGB multipliers, joint indices and weights. */
  private readonly xyz: number[] = [];
  private readonly rgba: number[] = [];
  private readonly joints: number[] = [];
  private readonly weights: number[] = [];
  /** Accumulated area-weighted normals and triangle indices. */
  private readonly normal: number[] = [];
  private readonly indices: number[] = [];
  /** Track tint usage to omit constant white buffers. */
  private tinted = false;
  /** Only explicit anatomical joins participate in position welding. */
  private readonly seams = new Map<string, number>();
  /** Sparse channel builders in monotonically increasing vertex order. */
  private readonly offsets = new Map<string, { vertices: number[]; deltas: number[] }>();
  /** Exact inspection and ray ownership of emitted triangles. */
  private readonly ranges: SurfaceRange[] = [];
  private first = 0;
  /** UV in grid intervals, first writer owns the orientation at welded edges. */
  private readonly flow?: number[];
  /** @param bones - Immutable binding shared by all draws.
   * @param combed - Enable a root-to-tip chart for near fibres only.
   * @param pigment - Default tint, evaluated only when creating a new vertex. */
  constructor(
    private readonly bones: ReadonlyMap<string, number>,
    combed = false,
    private readonly pigment?: Pigment,
    public readonly legacyRig = false,
  ) {
    if (combed) this.flow = [];
  }

  /** @param pos - Bind point. @param skin - Bone weights.
   * @param morphs - Local offsets. @param tint - Linear colour factors.
   * @returns Shared vertex at an intentional join. The first section owns
   * the seam's skin and expression so adjacent sections cannot pull apart. */
  weld(pos: V, skin: Skin = "head", morphs: Offsets = {}, tint?: V): number {
    const key = pos.map(Math.fround).join(",");
    const found = this.seams.get(key);
    if (found !== undefined) return found;
    const index = this.vertex(pos, skin, morphs, tint);
    this.seams.set(key, index);
    return index;
  }

  /** @param pos - Asset position. @param skin - Joint weights.
   * @param morphs - Metre offsets, one per affected channel.
   * @param tint - Linear material multiplier.
   * @returns Batch-local index. Keep neutral vertices out of sparse streams. */
  vertex(
    pos: V,
    skin: Skin = "head",
    morphs: Offsets = {},
    tint: V = this.pigment?.(pos, skin) ?? [1, 1, 1],
  ): number {
    const index = this.xyz.length / 3;
    this.xyz.push(Math.fround(pos[0]), Math.fround(pos[1]), Math.fround(pos[2]));
    this.normal.push(0, 0, 0);
    this.rgba.push(...tint, 1);
    this.flow?.push(NaN, NaN);
    this.tinted ||= tint.some((v) => v !== 1);
    const influences: Exclude<Skin, string> = typeof skin === "string" ? [[skin, 1]] : skin;
    if (influences.length > 4) throw Error("Too many joint weights");
    for (const [name, w] of influences) {
      const joint = this.bones.get(name);
      if (joint === undefined) throw Error("Unbound joint " + name);
      this.joints.push(joint);
      this.weights.push(w);
    }
    for (let i = influences.length; i < 4; i++) {
      this.joints.push(0);
      this.weights.push(0);
    }
    for (const [name, d] of Object.entries(morphs)) {
      if (d[0] === 0 && d[1] === 0 && d[2] === 0) continue;
      let stream = this.offsets.get(name);
      if (!stream) {
        stream = { vertices: [], deltas: [] };
        this.offsets.set(name, stream);
      }
      stream.vertices.push(index);
      stream.deltas.push(...d);
    }
    return index;
  }

  /** @param a - First corner. @param b - Second. @param c - Third.
   * The right-handed cross product points outwards and has length twice
   * the triangle area. Accumulating before normalization gives larger
   * panels appropriate weight near small bevels and tapered features. */
  tri(a: number, b: number, c: number): void {
    const p = this.xyz;
    const ax = read(p, 3 * a),
      ay = read(p, 3 * a + 1),
      az = read(p, 3 * a + 2);
    const bx = read(p, 3 * b) - ax,
      by = read(p, 3 * b + 1) - ay,
      bz = read(p, 3 * b + 2) - az;
    const cx = read(p, 3 * c) - ax,
      cy = read(p, 3 * c + 1) - ay,
      cz = read(p, 3 * c + 2) - az;
    const x = by * cz - bz * cy,
      y = bz * cx - bx * cz,
      z = bx * cy - by * cx;
    // A pole or either corner of a closing eyelid can collapse one half
    // of a quad. Never emit a zero-area primitive or assign it a hit ID.
    if (x === 0 && y === 0 && z === 0) return;
    this.indices.push(a, b, c);
    for (const i of [3 * a, 3 * b, 3 * c]) {
      this.normal[i] = read(this.normal, i) + x;
      this.normal[i + 1] = read(this.normal, i + 1) + y;
      this.normal[i + 2] = read(this.normal, i + 2) + z;
    }
  }
  /** @param a - First corner. @param b - Second. @param c - Third.
   * @param d - Last. Both triangles retain the caller's winding. */
  quad(a: number, b: number, c: number, d: number): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }
  /** @param uSteps - Number of horizontal intervals. @param vSteps - Vertical intervals.
   * @param sample - Emit one vertex at normalized chart coordinates.
   * @param wrapU - Reuse the seam for periodic sections. @param flip - Reverse
   * the default du cross dv orientation after reflection. Only two rows live. */
  grid(
    uSteps: number,
    vSteps: number,
    sample: (u: number, v: number) => number,
    wrapU = false,
    flip = false,
  ): void {
    const columns = wrapU ? uSteps : uSteps + 1;
    let prev: number[] = [];
    for (let j = 0; j <= vSteps; j++) {
      const row = Array.from({ length: columns }, (_, i) => {
        const index = sample(i / uSteps, j / vSteps);
        // u spans the lock width, v runs along its length. Preserve the
        // first chart at shared returns and poles. A periodic seam spans
        // the full chart, so the shader's derivative filter fades it out.
        if (this.flow && Number.isNaN(this.flow[2 * index])) {
          this.flow[2 * index] = i;
          this.flow[2 * index + 1] = j;
        }
        return index;
      });
      if (j > 0)
        for (let i = 0; i < uSteps; i++) {
          const k = (i + 1) % columns;
          const a = read(prev, i),
            b = read(prev, k),
            c = read(row, k),
            d = read(row, i);
          if (flip) this.quad(a, d, c, b);
          else this.quad(a, b, c, d);
        }
      prev = row;
    }
  }
  /** @param at - Centre. @param radii - Half axes.
   * @param segments - Number of meridians. @param rows - Polar intervals.
   * @param skin - Shared joint influences. @param morphs - Optional offsets
   * evaluated on the actual sample. Latitude climbs from bottom to top. */
  ellipsoid(
    at: V,
    radii: V,
    segments: number,
    rows: number,
    skin: Skin = "head",
    morphs?: (pos: V) => Offsets,
  ): void {
    const poles = new Map<number, number>();
    this.grid(
      segments,
      rows,
      (u, v) => {
        const pole = poles.get(v);
        if (pole !== undefined) return pole;
        const a = u * 2 * Math.PI,
          b = (v - 0.5) * Math.PI,
          r = Math.cos(b);
        const p: V = [
          at[0] + radii[0] * r * Math.sin(a),
          at[1] + radii[1] * Math.sin(b),
          at[2] + radii[2] * r * Math.cos(a),
        ];
        const i = this.vertex(p, skin, morphs?.(p));
        if (v === 0 || v === 1) poles.set(v, i);
        return i;
      },
      true,
    );
  }
  /** @param id - Source part. Close its exact range even when neighbouring
   * parts use the same dye. Empty declarations violate exact LOD coverage. */
  end(id: string): void {
    const indexCount = this.indices.length - this.first;
    if (!indexCount) throw Error("Missing human surface " + id);
    this.ranges.push({
      slot: parseLocalId(id, "/characters/slot"),
      firstIndex: this.first,
      indexCount,
    });
    this.first = this.indices.length;
  }

  /** @param paint - Finish key. @returns Transfer-owned streams.
   * If an acute crease lies beyond a shared vertex's tangent plane, that
   * small triangle needs a hard edge. Split its corners with identical
   * skin/tint/deltas and its true facet normal, preserving the original
   * orientation and topology in place of reversing faces to fit normals. */
  finish(paint: string): GeometryBatch {
    const n = this.normal;
    for (let k = 0; k < n.length; k += 3) {
      const size = Math.hypot(read(n, k), read(n, k + 1), read(n, k + 2));
      if (!size) {
        n[k + 1] = 1;
        continue;
      }
      for (let j = k; j < k + 3; j++) n[j] = Math.fround(read(n, j) / size);
    }
    this.splitCreases();
    const morphs: VertexMorph[] = Array.from(this.offsets, ([name, stream]) => {
      const [channel, modulator] = name.split("_");
      return {
        channel: channel ?? name,
        ...(modulator ? { modulator } : {}),
        vertices: new Uint32Array(stream.vertices),
        deltas: new Float32Array(stream.deltas),
      };
    });
    const Index = this.xyz.length / 3 > 65535 ? Uint32Array : Uint16Array;
    return {
      id: parseLocalId(paint, "/characters/paint"),
      positions: new Float32Array(this.xyz),
      normals: new Float32Array(this.normal),
      indices: new Index(this.indices),
      mapping: this.flow
        ? { kind: "uv0", uv: new Float32Array(this.flow) }
        : { kind: "triplanar", metresPerUnit: 1 },
      surfaces: this.ranges,
      ...(this.tinted ? { colors: new Float32Array(this.rgba) } : {}),
      skin: {
        indices: new Float32Array(this.joints),
        weights: new Float32Array(this.weights),
        morphs,
      },
    };
  }
  /** Split only triangles which straddle a sharp crease. The sparse streams
   * are sorted, so copying one corner costs logarithmic time per channel. */
  private splitCreases(): void {
    const p = this.xyz,
      n = this.normal;
    for (let i = 0; i < this.indices.length; i += 3) {
      const a = 3 * read(this.indices, i),
        b = 3 * read(this.indices, i + 1),
        c = 3 * read(this.indices, i + 2);
      const x = read(p, b) - read(p, a),
        y = read(p, b + 1) - read(p, a + 1),
        z = read(p, b + 2) - read(p, a + 2);
      const u = read(p, c) - read(p, a),
        v = read(p, c + 1) - read(p, a + 1),
        w = read(p, c + 2) - read(p, a + 2);
      const nx = y * w - z * v,
        ny = z * u - x * w,
        nz = x * v - y * u;
      const sum = (j: number) => read(n, a + j) + read(n, b + j) + read(n, c + j);
      const length = Math.hypot(nx, ny, nz);
      if (nx * sum(0) + ny * sum(1) + nz * sum(2) > length * 0.00001) continue;
      for (let j = i; j < i + 3; j++) {
        const old = read(this.indices, j),
          fresh = p.length / 3;
        this.indices[j] = fresh;
        p.push(...p.slice(3 * old, 3 * old + 3));
        if (this.flow) this.flow.push(...this.flow.slice(2 * old, 2 * old + 2));
        n.push(nx / length, ny / length, nz / length);
        for (const data of [this.joints, this.weights, this.rgba])
          data.push(...data.slice(4 * old, 4 * old + 4));
        for (const { vertices, deltas } of this.offsets.values()) {
          let l = 0,
            r = vertices.length;
          while (l < r) {
            const mid = (l + r) >>> 1;
            if (read(vertices, mid) < old) l = mid + 1;
            else r = mid;
          }
          if (vertices[l] === old) {
            vertices.push(fresh);
            deltas.push(...deltas.slice(3 * l, 3 * l + 3));
          }
        }
      }
    }
  }
}
