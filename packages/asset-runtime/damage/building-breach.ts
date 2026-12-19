import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { failedPost, failedSpan, inSpan, releaseSpan, type LostSpan } from "./span";
import { readPane, shatters } from "./glazing";
import { cladPost, readStockBox } from "./building-stock";
import { breachStock, type Breach, type StockBox } from "./structural";

// Ornament standing on a failed post has no independent bearing. Do not
// propagate this loss horizontally across a lintel or canopy.
const mouldings = new Set(["Capital", "Abacus", "Volute", "Fillet", "CapitalLeaf"]);
type Surface = NonNullable<GalleryMesh["surfaces"]>[number];
/** A replacement schedule for one occurrence. All distances are building local. */
export interface BuildingDelta {
  /** Native material batches retaining surviving semantic ranges. */ readonly meshes: readonly GalleryMesh[];
  /** Number of touched members before subdivision. */ readonly changed: number;
  /** Number of brittle panes lost to this hit. */ readonly panes: number;
  /** A bearing failure supplies clipped debris instead of blast witnesses. */
  readonly span?: LostSpan;
  /** Closed pieces available to a bounded debris presenter. */ readonly debris: readonly (StockBox & {
    readonly stock: string;
  })[];
}

/** @param mesh - Geometry with a measured construction interval.
 * @param begin - First index. @param count - Number of consecutive indices.
 * @param hit - Local contact. @param span - Optional released tributary region. @returns Whether the centre of a decorative
 * sheet lies in the blast. Never promotes a sheet to supporting volume. */
function loose(mesh: GalleryMesh, begin: number, count: number, hit: Breach, span?: LostSpan) {
  let x = 0,
    y = 0,
    z = 0;
  for (let j = begin; j < begin + count; j++) {
    const k = 3 * Number(mesh.indices[j]);
    x += Number(mesh.positions[k]);
    y += Number(mesh.positions[k + 1]);
    z += Number(mesh.positions[k + 2]);
  }
  if (span && inSpan(span, [x / count, y / count, z / count])) return true;
  return (
    Math.hypot(x / count - hit.point[0], y / count - hit.point[1], z / count - hit.point[2]) <
    hit.radius
  );
}

/** One bounded output per material. Copy surviving faces by vertex index,
 * splitting vertices only across newly disjoint boxes. */
class Repack {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];
  private readonly surfaces: Surface[] = [];
  /** @param mesh - Immutable input, kept only while this material is rebuilt. */
  constructor(private readonly mesh: GalleryMesh) {}
  /** @returns Number of indices already emitted. */
  get cursor() {
    return this.indices.length;
  }
  /** @param range - Source semantic owner. @param start - Output cursor before processing its pieces.
   * @returns Nothing. Completely absent parts lose their pick intervals. */
  close(range: Surface, start: number) {
    if (this.cursor > start)
      this.surfaces.push({ ...range, firstIndex: start, indexCount: this.cursor - start });
  }
  /** @param first - Source interval start. @param count - Source interval length.
   * @param replacement - New box, if a cut occurred. @param source - Original box.
   * @returns Nothing. An affine transform in member axes preserves all hard
   * normals, winding, finish identity and the six-quad contact convention. */
  emit(first: number, count: number, replacement?: StockBox, source?: StockBox) {
    const { indices, positions: p, normals, colors } = this.mesh;
    const remap = new Map<number, number>();
    const c = Math.cos(source?.yaw ?? 0),
      s = Math.sin(source?.yaw ?? 0);
    for (let j = first; j < first + count; j++) {
      const v = Number(indices[j]);
      let k = remap.get(v);
      if (k === undefined) {
        k = this.positions.length / 3;
        if (k >= 180000 || this.indices.length >= 540000)
          throw RangeError("Building cut budget exceeded");
        remap.set(v, k);
        let x = Number(p[3 * v]),
          y = Number(p[3 * v + 1]),
          z = Number(p[3 * v + 2]);
        if (replacement && source) {
          const dx = x - source.x,
            dz = z - source.z;
          const u = ((dx * c - dz * s) * replacement.halfWidth) / source.halfWidth;
          const t = ((dx * s + dz * c) * replacement.halfLength) / source.halfLength;
          x = replacement.x + u * c + t * s;
          z = replacement.z + t * c - u * s;
          y = y > (source.yMax + source.yMin) / 2 ? replacement.yMax : replacement.yMin;
        }
        this.positions.push(x, y, z);
        if (normals)
          this.normals.push(
            Number(normals[3 * v]),
            Number(normals[3 * v + 1]),
            Number(normals[3 * v + 2]),
          );
        if (colors)
          this.colors.push(
            Number(colors[4 * v]),
            Number(colors[4 * v + 1]),
            Number(colors[4 * v + 2]),
            Number(colors[4 * v + 3]),
          );
      }
      this.indices.push(k);
    }
  }
  /** @returns Owned transferable stock, omitting a completely destroyed batch. */
  pack(): GalleryMesh | undefined {
    if (!this.cursor) return;
    const Indices = this.positions.length > 65535 * 3 ? Uint32Array : Uint16Array;
    return {
      ...this.mesh,
      positions: new Float32Array(this.positions),
      indices: new Indices(this.indices),
      ...(this.mesh.normals && { normals: new Float32Array(this.normals) }),
      ...(this.mesh.colors && { colors: new Float32Array(this.colors) }),
      surfaces: this.surfaces,
    };
  }
}

/** @param input - Current native unwrapped building batches in local metres.
 * @param hit - Explosion centre and nominal radius. @param signal - Worker lifetime.
 * @returns A complete candidate. The original packets stay usable on any failure.
 * Only edited draws are repacked. Decorative sheets use centroid release and
 * never leave a second contact over a measured void. */
export function breachBuilding(
  input: readonly GalleryMesh[],
  hit: Breach,
  signal?: AbortSignal,
): BuildingDelta {
  if (!hit.point.every(Number.isFinite) || !(hit.radius > 0 && hit.radius <= 8))
    throw RangeError("Invalid breach");
  const bay = failedSpan(input, hit, signal);
  const post = failedPost(input, hit, signal);
  const span = bay ?? post;
  let changed = 0,
    panes = 0,
    work = 0,
    bytes = 0;
  const meshes: GalleryMesh[] = [],
    debris: (StockBox & { stock: string })[] = [];
  // Prefer substantial falling members over hundreds of tiny decorative
  // chips. Periodic reduction bounds memory independently of storey count.
  /** @param b - Detached prism. @returns Quarter-volume ranking for visual selection. */
  const mass = (b: StockBox) => b.halfWidth * b.halfLength * (b.yMax - b.yMin);
  /** Bound only the moving presentation, never the number of cuts applied. */
  function reduce() {
    debris.sort((a, b) => mass(b) - mass(a));
    debris.length = Math.min(48, debris.length);
  }
  /** @param piece - Actual intersection. Glass uses its own shard presenter. */
  function release(piece: StockBox & { stock: string }) {
    if (mass(piece) < 0.001 || piece.stock === "glass") return;
    debris.push(piece);
    if (debris.length >= 96) reduce();
  }
  for (const mesh of input) {
    signal?.throwIfAborted();
    if (!mesh.surfaces || mesh.surfaceMap) throw RangeError("Unbound or mapped building stock");
    const edits = new Map<
      number,
      { count: number; source?: StockBox; rest: readonly StockBox[] }
    >();
    let cursor = 0;
    for (const r of mesh.surfaces) {
      if (
        r.firstIndex !== cursor ||
        r.indexCount <= 0 ||
        r.indexCount % 3 ||
        cursor + r.indexCount > mesh.indices.length
      )
        throw RangeError("Invalid building range");
      const role = r.partType?.split(":")[1] ?? "Detail",
        stock = r.substance?.split(":")[1] ?? "unknown";
      const sleeve = role === "Column" ? cladPost(mesh, cursor, r.indexCount) : undefined;
      const stride = sleeve || r.indexCount % 36 ? r.indexCount : 36;
      const end = cursor + r.indexCount;
      for (; cursor < end; cursor += stride) {
        if (++work > 50000) throw RangeError("Building member budget exceeded");
        const source = sleeve ?? (stride === 36 ? readStockBox(mesh, cursor) : undefined);
        if (post && mouldings.has(role) && loose(mesh, cursor, stride, hit, post)) {
          if (source) release({ ...source, stock });
          edits.set(cursor, { count: stride, rest: [] });
          continue;
        }
        // A rounded shaft includes its closed heart and a continuous
        // skin under one address. Release both, or preserve both. Applying
        // independent 36-index cuts to the skin corrupts the curved faces.
        if (source && role === "Column") {
          const centre = [source.x, (source.yMin + source.yMax) / 2, source.z] as const;
          const detached = post && Math.abs(source.yMax - post.deck) < 1e-4 && inSpan(post, centre);
          if (detached || (sleeve && bay && inSpan(bay, centre))) {
            release({ ...source, stock });
            edits.set(cursor, { count: stride, rest: [] });
            continue;
          }
          if (sleeve) continue;
        }
        if (!source) {
          const sheet =
            stride === 6 && (stock === "glass" || role === "WindowFrame" || role === "Spandrel");
          if (
            (sheet && shatters(readPane(mesh, cursor), hit.point, hit.radius)) ||
            loose(mesh, cursor, stride, hit, bay)
          ) {
            if (sheet && stock === "glass") panes++;
            edits.set(cursor, { count: stride, rest: [] });
          }
          continue;
        }
        const member = { ...source, role, stock };
        const local = breachStock(member, hit);
        const rest = bay ? local.flatMap((piece) => releaseSpan(piece, bay, release)) : local;
        if (rest.length === 1 && rest[0] === member) continue;
        if (stock === "glass") panes++;
        if (!span && debris.length < 48) debris.push({ ...source, stock });
        edits.set(cursor, { count: stride, source, rest });
      }
    }
    if (cursor !== mesh.indices.length) throw RangeError("Incomplete building stock");
    changed += edits.size;
    if (!edits.size) {
      meshes.push(mesh);
      continue;
    }
    const writer = new Repack(mesh);
    for (const r of mesh.surfaces) {
      const first = writer.cursor,
        end = r.firstIndex + r.indexCount,
        stride =
          r.indexCount % 36 ||
          (r.partType?.split(":")[1] === "Column" && cladPost(mesh, r.firstIndex, r.indexCount))
            ? r.indexCount
            : 36;
      for (let j = r.firstIndex; j < end; j += stride) {
        const cut = edits.get(j);
        if (!cut) writer.emit(j, stride);
        else for (const piece of cut.rest) writer.emit(j, cut.count, piece, cut.source);
      }
      writer.close(r, first);
    }
    const next = writer.pack();
    if (next) {
      bytes +=
        next.indices.byteLength +
        next.positions.byteLength +
        (next.normals?.byteLength ?? 0) +
        (next.colors?.byteLength ?? 0);
      if (bytes > 12 * 1024 * 1024) throw RangeError("Building remnant budget exceeded");
      meshes.push(next);
    }
  }
  if (span) reduce();
  return { changed, panes, meshes, debris, ...(span && { span }) };
}
