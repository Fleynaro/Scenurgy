import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { cladPost, readStockBox } from "./building-stock";
import {
  breachStock,
  stockDistance,
  subtractStock,
  type Breach,
  type StockBox,
} from "./structural";

/** Lost tributary region. Its X axis follows the failed bearing line. */
export interface LostSpan extends StockBox {
  /** First supported deck previously resting on this line, metres. */
  readonly deck: number;
  /** A severed upright releases its own stock and trim, without an inferred deck failure. */
  readonly upright?: true;
}
type Member = StockBox & { role: string; stock: string };
const bears = new Set(["ExteriorWall", "WallPier", "BearingWall", "Column"]);
const plates = new Set(["FloorSlab", "RoofDeck", "WingSlab", "Deck"]);

/** @param b - True measured prism. @param yaw - Bearing line angle in local space.
 * @returns Projected half-radii and centre coordinates along and across the line. */
function project(b: StockBox, yaw: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const a = Math.abs(Math.cos(b.yaw - yaw)),
    d = Math.abs(Math.sin(b.yaw - yaw));
  const x = b.x * c - b.z * s,
    z = b.x * s + b.z * c;
  const w = a * b.halfWidth + d * b.halfLength,
    l = a * b.halfLength + d * b.halfWidth;
  return { x, z, w, l };
}

/** @param input - Current occurrence, before this strike.
 * @param hit - Local blast position. @param signal - Worker lifetime.
 * @returns A newly unbridged bay with real overhead load, if found.
 * Only measured uprights cut by this strike can nominate a bearing plane.
 * Thin coatings, balcony lips and non-bearing partitions never carry it.
 * The span limit is a gameplay approximation to bending demand (load times
 * span squared). Heavier stacks shorten the allowable unsupported length. */
export function failedSpan(
  input: readonly GalleryMesh[],
  hit: Breach,
  signal?: AbortSignal,
): LostSpan | undefined {
  const walls: Member[] = [],
    decks: StockBox[] = [];
  let origin: Member | undefined,
    distance = 0.46,
    work = 0,
    top = -Infinity;
  const [hx, y, hz] = hit.point;
  for (const mesh of input) {
    signal?.throwIfAborted();
    for (const r of mesh.surfaces ?? []) {
      const role = r.partType?.split(":")[1];
      if (!role || (!bears.has(role) && !plates.has(role)) || r.indexCount % 36) continue;
      if (
        r.firstIndex < 0 ||
        r.indexCount <= 0 ||
        r.firstIndex + r.indexCount > mesh.indices.length
      )
        throw RangeError("Invalid load interval");
      for (let j = 0; j < r.indexCount; j += 36) {
        if (++work > 50000) throw RangeError("Building support budget exceeded");
        const box = readStockBox(mesh, r.firstIndex + j);
        if (!box) continue;
        top = Math.max(top, box.yMax);
        if (plates.has(role)) {
          // Trim and suspended balcony edges cannot supply the interior reaction.
          if (
            box.yMax > y + 0.12 &&
            box.yMax - box.yMin >= 0.085 &&
            Math.min(box.halfLength, box.halfWidth) > 0.75
          )
            decks.push(box);
          continue;
        }
        const stock = r.substance?.split(":")[1] ?? "unknown";
        if (stock === "glass" || Math.min(box.halfLength, box.halfWidth) < 0.048) continue;
        const wall = { ...box, role, stock };
        walls.push(wall);
        if (box.yMin > y || box.yMax < y) continue;
        const d = stockDistance(box, hit.point);
        if (d < distance) {
          origin = wall;
          distance = d;
        }
      }
    }
  }
  if (!origin || !decks.length) return;
  const yaw = origin.yaw + (origin.halfLength > origin.halfWidth ? Math.PI / 2 : 0);
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    u = hx * c - hz * s,
    v = project(origin, yaw).z;
  let west = Infinity,
    east = -Infinity,
    left = -Infinity,
    right = Infinity;
  for (const wall of walls) {
    const b = project(wall, yaw);
    if (Math.abs(b.z - v) > b.l + 0.06) continue;
    west = Math.min(west, b.x - b.w);
    east = Math.max(east, b.x + b.w);
    if (wall.yMin > y || wall.yMax < y) continue;
    // Solve at the struck cross-section. Residual pier widths below 16 cm
    // cannot stop progressive loss, but a crossing shear wall always can.
    for (const piece of breachStock(wall, hit)) {
      if (piece.yMin > y || piece.yMax < y) continue;
      const q = project(piece, yaw);
      if (q.w < 0.08 || Math.abs(q.z - v) > q.l + 0.06) continue;
      if (q.x + q.w <= u) left = Math.max(left, q.x + q.w);
      else if (q.x - q.w >= u) right = Math.min(right, q.x - q.w);
      else return;
    }
  }
  left = Math.max(left, west);
  right = Math.min(right, east);
  const span = right - left;
  if (!(span > 4.1 && u >= left && u <= right)) return;
  let deck = Infinity,
    below = 0,
    above = 0;
  const levels = new Set<number>();
  for (const slab of decks) {
    const q = project(slab, yaw);
    if (q.x + q.w <= left || q.x - q.w >= right || Math.abs(q.z - v) > q.l + 0.42) continue;
    levels.add(Math.round(slab.yMax * 5));
    deck = Math.min(deck, slab.yMin);
    below = Math.max(below, v - q.z + q.l);
    above = Math.max(above, q.z + q.l - v);
  }
  if (!levels.size || deck - y > 5.5) return;
  const limit = Math.max(4.1, 5.75 / Math.sqrt(1 + 0.16 * (levels.size - 1)));
  if (span < limit) return;
  // The surviving interior half continues to bridge to the other facade.
  // A second bearing line intercepts the failed strip before the opposite wall.
  const hand = above >= below ? 1 : -1;
  let depth = Math.min(Math.max(above, below) * 0.5, span * 0.93, 6.8);
  for (const wall of walls) {
    if (wall.yMin > y || wall.yMax < y) continue;
    const q = project(wall, yaw),
      reach = hand * (q.z - v) - q.l;
    if (reach > 0.5 && q.x - q.w < u && q.x + q.w > u) depth = Math.min(depth, reach);
  }
  if (depth < 0.75) return;
  const along = (left + right) / 2,
    across = v + (hand * (depth - 2.1)) / 2;
  return {
    x: along * c + across * s,
    z: across * c - along * s,
    yaw,
    halfWidth: span / 2,
    halfLength: (depth + 2.1) / 2,
    yMin: y - 0.18,
    yMax: top + 4,
    deck,
  };
}

/** @param span - Unsupported volume. @param point - Local sample.
 * @returns Whether a decorative centroid should fall with the frame. */
export function inSpan(span: LostSpan, point: Vec3) {
  return stockDistance(span, point) < 0.00001;
}

/** @param piece - Surviving local member after the small blast.
 * @param span - Released region. @param emit - Receives actual detached
 * intersections in their original frame for bounded debris selection.
 * @returns Closed remaining stock. Orthogonal frames admit exact rectangular
 * subtraction. Oblique trim releases only at its centroid to avoid severing
 * adjacent angled wings using a projected bounding rectangle. */
export function releaseSpan<T extends Member>(
  piece: T,
  span: LostSpan,
  emit: (piece: T) => void,
): readonly T[] {
  if (
    piece.yMax <= span.yMin ||
    piece.yMin >= span.yMax ||
    piece.role === "Foundation" ||
    piece.role === "Footing"
  )
    return [piece];
  if (Math.abs(Math.sin(2 * (piece.yaw - span.yaw))) > 0.0001) {
    if (!inSpan(span, [piece.x, (piece.yMin + piece.yMax) / 2, piece.z])) return [piece];
    emit(piece);
    return [];
  }
  const q = project(span, piece.yaw),
    p = project(piece, piece.yaw);
  const x0 = Math.max(p.x - p.w, q.x - q.w),
    x1 = Math.min(p.x + p.w, q.x + q.w);
  const z0 = Math.max(p.z - p.l, q.z - q.l),
    z1 = Math.min(p.z + p.l, q.z + q.l);
  if (x1 - x0 < 0.0001 || z1 - z0 < 0.0001) return [piece];
  const c = Math.cos(piece.yaw),
    s = Math.sin(piece.yaw),
    x = (x0 + x1) / 2,
    z = (z0 + z1) / 2;
  emit({
    ...piece,
    x: x * c + z * s,
    z: z * c - x * s,
    halfWidth: (x1 - x0) / 2,
    halfLength: (z1 - z0) / 2,
    yMin: Math.max(piece.yMin, span.yMin),
    yMax: Math.min(piece.yMax, span.yMax),
  });
  if (piece.stock === "glass") return [];
  return subtractStock(
    piece,
    [span.x, (span.yMin + span.yMax) / 2, span.z],
    [q.w, (span.yMax - span.yMin) / 2, q.l],
    0.06,
  );
}

/** @param input - Unmodified material batches. @param hit - Local blast.
 * @param signal - Worker cancellation. @returns The nearest severed column,
 * with its cap allowance. The test uses a complete gap in the projected
 * surviving vertical intervals. A corner chip leaves a continuous path
 * through the post. A base shot can sever the foot just below the shaft.
 * A full deck failure, when detected separately, takes precedence. */
export function failedPost(
  input: readonly GalleryMesh[],
  hit: Breach,
  signal?: AbortSignal,
): LostSpan | undefined {
  let nearest = Infinity,
    post: LostSpan | undefined;
  for (const mesh of input) {
    signal?.throwIfAborted();
    for (const r of mesh.surfaces ?? []) {
      if (r.partType?.split(":")[1] !== "Column") continue;
      const clad = cladPost(mesh, r.firstIndex, r.indexCount);
      if (!clad && r.indexCount % 36) continue;
      const end = r.firstIndex + (clad ? 36 : r.indexCount);
      for (let i = r.firstIndex; i < end; i += 36) {
        const box = clad ?? readStockBox(mesh, i);
        if (!box) continue;
        const d = stockDistance(box, hit.point),
          w = Math.max(box.halfWidth, box.halfLength);
        if (d >= hit.radius || d >= nearest || box.yMax - box.yMin < 2 * w) continue;
        const cut = breachStock(
          { ...box, role: "Column", stock: r.substance?.split(":")[1] ?? "unknown" },
          hit,
        );
        let level = box.yMin;
        for (const piece of [...cut].sort((a, b) => a.yMin - b.yMin)) {
          if (piece.yMin - level > 1e-5) break;
          level = Math.max(piece.yMax, level);
        }
        if (level >= box.yMax - 1e-5) continue;
        // The core is inscribed inside the smallest section. Bound the
        // detached finish by its axis and height, never by the entire facade.
        nearest = d;
        post = {
          ...box,
          deck: box.yMax,
          upright: true,
          yMin: box.yMin - 0.01,
          yMax: box.yMax + (clad ? 3.4 : 2) * w,
          halfWidth: w * (clad ? 2.45 : 1.55),
          halfLength: w * (clad ? 2.45 : 1.55),
        };
      }
    }
  }
  return post;
}
