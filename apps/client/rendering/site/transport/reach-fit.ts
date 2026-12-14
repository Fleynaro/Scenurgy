import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { obstructs, readFaces, type Face, type WalkBox } from "@scenurgy/generation/routes/mesh";
import type { Cell } from "@scenurgy/settlement-pack";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";
import { inspectRoadPageFit } from "./page-fit";

type Input = Parameters<typeof inspectRoadPageFit>;
type Home = NonNullable<Input[0]>;
type Sheet = Input[2];
type Demand = Input[1] &
  Pick<Home, "size" | "cellSize" | "frame"> & {
    /** Ordered external endpoints. A cut has no terminal identity. */
    readonly fromPort: DurableId;
    readonly toPort: DurableId;
    /** Exact vertical free space above the entire inclined travel surface. */
    readonly headroomMm: number;
  };
type Census = Home & {
  /** Full independently nominated home membership, including this child
   * and any clearance owners. Absence is NOT a claim of empty air. */
  readonly members: readonly DurableId[] | undefined;
};
type Missing = Extract<ReturnType<typeof inspectRoadPageFit>, { kind: "Unknown" }>;
type Refusal =
  | Exclude<ReturnType<typeof inspectRoadPageFit>, { kind: "FitsGeometry" }>
  | { readonly kind: "Rejected"; readonly reason: "Identity" }
  | {
      readonly kind: "Rejected";
      readonly reason: "Obstruction";
      readonly stream: "opaque" | "native";
      readonly owner: DurableId;
    };
type Evidence = {
  readonly kind: "FitsReachGeometry";
  /** One orientation only. This is not a routed trip or an issued road. */
  readonly arc: { readonly from: DurableId; readonly to: DurableId };
  readonly runMm: number;
  readonly riseMm: number;
  /** In travel order, including both endpoints. Never a source of rights. */
  readonly cutsMm: readonly Vec3[];
};

// Local work ceilings, not an enlarged World/transport recipe allowance.
const maxPages = 8,
  maxOwners = 32,
  maxSheetBytes = 5 * 1024 * 1024;
const streams = ["opaque", "native"] as const;
const missing = (reason: Missing["reason"]): Missing => ({ kind: "Unknown", reason });
const identity = (): Refusal => ({ kind: "Rejected", reason: "Identity" });
const basis = (): Refusal => ({ kind: "Rejected", reason: "Basis" });
const pair = (v: readonly number[]) => v.length === 2;
const equal = (a: Cell, b: Cell) => pair(a) && pair(b) && a[0] === b[0] && a[1] === b[1];
const location = (v: readonly number[]) =>
  v.length === 3 &&
  ([0, 1, 2] as const).every((i) => {
    const x = v[i];
    return x !== undefined && Number.isSafeInteger(2 * x) && Math.abs(x) <= 2 ** 49;
  });

interface Piece {
  readonly cell: Cell;
  readonly a: Vec3;
  readonly b: Vec3;
}
interface Path {
  readonly kind: "Path";
  readonly axis: 0 | 2;
  readonly sign: number;
  readonly run: number;
  readonly rise: number;
  readonly pieces: readonly Piece[];
}

/** @param d - One independently requested straight grade, in centred Site mm.
 * @param limit - Decreased work cap. @returns Directed half-mm profile and exact
 * partition, or a bounded refusal. No child can redefine its tangent or rim. */
function partition(d: Demand, limit: number): Path | Refusal {
  const { fromMm: a, toMm: b, cellSize, size, headroomMm } = d;
  if (!d.frame || !d.fromPort || !d.toPort || d.fromPort === d.toPort) return identity();
  if (
    !Number.isSafeInteger(size) ||
    size < 5 ||
    size > 48 ||
    !Number.isSafeInteger(cellSize * 8) ||
    cellSize < 1 ||
    cellSize > 10
  )
    return missing("Phase");
  if (
    !location(a) ||
    !location(b) ||
    Math.abs(a[1]) > 64000 ||
    Math.abs(b[1]) > 64000 ||
    !Number.isSafeInteger(2 * headroomMm) ||
    headroomMm <= 0 ||
    headroomMm > 64000
  )
    return missing("Unsupported");
  const axis = a[0] !== b[0] && a[2] === b[2] ? 0 : a[0] === b[0] && a[2] !== b[2] ? 2 : undefined;
  const rise = 2 * (b[1] - a[1]);
  if (axis === undefined || !rise) return missing("Unsupported");

  // An endpoint exactly on an edge belongs to the page containing the
  // open road interior. Use floor below the origin too; never truncate.
  const pitch = cellSize * 1000,
    base = -size * pitch,
    stride = 2 * frontierSide * pitch;
  const start = 2 * a[axis],
    end = 2 * b[axis],
    sign = Math.sign(end - start),
    run = Math.abs(end - start);
  const first = Math.floor((Math.min(start, end) - base) / stride);
  const last = Math.ceil((Math.max(start, end) - base) / stride) - 1;
  const across = Math.floor((2 * a[axis === 0 ? 2 : 0] - base) / stride);
  if (!Number.isSafeInteger(limit) || last - first + 1 > Math.min(limit, maxPages))
    return missing("BudgetExceeded");
  const pieces: Piece[] = [];
  let previous: Vec3 = [a[0], a[1], a[2]];
  for (let i = 0; i <= last - first; i++) {
    const k = sign > 0 ? first + i : last - i;
    const t = i === last - first ? end : base + (sign > 0 ? k + 1 : k) * stride;
    // run <= 8*160000 and |rise| <= 256000 ticks: every product is exact.
    // A non-lattice intersection cannot be rounded to make a join appear.
    const height = rise * Math.abs(t - start);
    if (height % run !== 0) return missing("Unsupported");
    const h = a[1] + height / run / 2;
    const next: Vec3 = axis === 0 ? [t / 2, h, a[2]] : [a[0], h, t / 2];
    pieces.push({ cell: axis === 0 ? [k, across] : [across, k], a: previous, b: next });
    previous = next;
  }
  return { kind: "Path", axis, sign, run, rise, pieces };
}

/** @param d - Full grade, never reset at a cut.
 * @param path - Bounded profile in half-mm ticks.
 * @param row - A nominated *other* owner in an already checked home basis.
 * @returns A refusal only on missing input, invalid geometry or measured
 * intrusion. Other owners may obstruct but never supply missing pavement. */
function clearance(d: Demand, path: Path, row: Sheet): Refusal | undefined {
  const { axis, sign, run, rise } = path;
  const other = axis === 0 ? 2 : 0;
  const [x, z] = row.basis.origin;
  const offset: Vec3 = [x * 2000 - 2 * d.fromMm[0], -2 * d.fromMm[1], z * 2000 - 2 * d.fromMm[2]];
  const box: WalkBox = {
    min: [0, 0, -d.widthMm],
    max: [run, 2 * d.headroomMm * run, d.widthMm],
    omitUpperX: false,
  };
  // First subtract the two exact origins. Adding a distant translation
  // to each Float32 vertex would lose the tiny intrusion we must reject.
  // Project the whole mesh once, not its page-clipped interior. This also
  // catches overhangs entering an adjacent home and zero-thickness caps.
  const project = (v: Vec3): Vec3 => {
    const along = sign * (offset[axis] + v[axis]);
    return [along, (v[1] + offset[1]) * run - along * rise, v[other] + offset[other]];
  };
  const blocks = (f: Face) => {
    const a = project(f.points[0]),
      b = project(f.points[1]),
      c = project(f.points[2]);
    // The exact clipping predicate only reads points and their bounds;
    // no projected winding or normal is used for collision classification.
    return obstructs(
      {
        ...f,
        points: [a, b, c],
        min: [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.min(a[2], b[2], c[2])],
        max: [Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1]), Math.max(a[2], b[2], c[2])],
      },
      box,
    );
  };
  for (const stream of streams) {
    const faces = readFaces(row[stream], [0, 0, 0], "road-clearance");
    if (faces === "BudgetExceeded") return missing("BudgetExceeded");
    if (faces === "InvalidMesh") return { kind: "Rejected", reason: faces, stream };
    if (faces.some(blocks))
      return { kind: "Rejected", reason: "Obstruction", owner: row.owner, stream };
  }
  return undefined;
}

/** Inspect a single linear cardinal grade across signed, aligned pages.
 * @param d - Requested profile and *only* its two oriented terminal names.
 * @param homes - Independent host census, one home per child, one placement
 * per owner. Withhold when scope/adjacent occupancy is unavailable. This
 * function cannot issue rights or authenticate a caller's census.
 * @param measured - Both actual indexed sheets per owner in its home frame.
 * @param limit - Lower the work ceiling; never promote exhaustion to conflict.
 * @returns Only geometric evidence relative to these owners. No bearing,
 * route, turn, load, live contact, material or publication assertion. */
export function inspectRoadReachFit(
  d: Demand,
  homes: readonly (Census | undefined)[] | undefined,
  measured: readonly Sheet[],
  limit = maxPages,
): Evidence | Refusal {
  if (!homes) return missing("Incomplete");
  const path = partition(d, limit);
  if (path.kind !== "Path") return path;
  if (homes.length > maxPages || measured.length > maxOwners) return missing("BudgetExceeded");
  if (homes.length < path.pieces.length) return missing("Incomplete");
  if (homes.length !== path.pieces.length) return identity();
  const required = new Set<DurableId>();
  for (const home of homes) {
    if (!home?.members) return missing("Incomplete");
    if (
      !pair(home.cell) ||
      home.size !== d.size ||
      home.cellSize !== d.cellSize ||
      home.frame !== d.frame
    )
      return basis();
    if (home.members.length + required.size > maxOwners) return missing("BudgetExceeded");
    if (!home.members.includes(home.owner)) return missing("Incomplete");
    for (const name of home.members) {
      if (!name || required.has(name)) return identity();
      required.add(name);
    }
  }
  let bytes = 0;
  const members = new Map<DurableId, Sheet>();
  for (const row of measured) {
    if (!required.has(row.owner) || members.has(row.owner)) return identity();
    for (const stream of streams) {
      const mesh = row[stream];
      if (!mesh?.positions.length || !mesh.indices.length) return missing("Incomplete");
      bytes += mesh.positions.byteLength + mesh.indices.byteLength;
      if (bytes > maxSheetBytes) return missing("BudgetExceeded");
    }
    members.set(row.owner, row);
  }
  if (required.size !== members.size) return missing("Incomplete");

  const cutsMm: Vec3[] = [];
  const neighbours: Sheet[] = [];
  for (const { cell, a, b } of path.pieces) {
    const home = homes.find((p) => p && equal(p.cell, cell));
    if (!home?.members) return missing("Incomplete");
    const slab = members.get(home.owner);
    if (!slab) return missing("Incomplete");
    // Re-establish the actual entire outward slab (including both caps)
    // independently on both sheets. A matching child report is not evidence.
    const fit = inspectRoadPageFit(home, { ...d, fromMm: a, toMm: b }, slab);
    if (fit.kind !== "FitsGeometry") return fit;
    if (!cutsMm.length) cutsMm.push(a);
    cutsMm.push(b);
    for (const owner of home.members) {
      // The slab's legal floor, side and head tangencies were just proved.
      // Do not manufacture a foreign obstacle out of its own end caps.
      if (owner === home.owner) continue;
      const row = members.get(owner);
      if (!row) return missing("Incomplete");
      if (
        row.frame !== home.frame ||
        !equal(row.cell, cell) ||
        !equal(row.basis.origin, slab.basis.origin) ||
        !equal(row.basis.shift, slab.basis.shift)
      )
        return basis();
      neighbours.push(row);
    }
  }
  for (const row of neighbours) {
    const refused = clearance(d, path, row);
    if (refused) return refused;
  }
  return {
    kind: "FitsReachGeometry",
    arc: { from: d.fromPort, to: d.toPort },
    runMm: path.run / 2,
    riseMm: path.rise / 2,
    cutsMm,
  };
}
