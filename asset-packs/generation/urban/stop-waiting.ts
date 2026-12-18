import type {
  Asset,
  Context,
  Lod,
  ResolveRequest,
  Resolved,
  Values,
  XZ,
} from "../contracts";

type Side = -1 | 1;
type Rect = Readonly<{
  left: number;
  right: number;
  back: number;
  front: number;
}>;
type Vertex = readonly [x: number, y: number, z: number];
type Face = readonly [Vertex, Vertex, Vertex];
type StopLot = Readonly<{
  id: string;
  at: XZ;
  yaw: number;
  context: Context;
  kerbReach: number;
  /** Existing graded residential arrangement is not a public platform. */
  bench?: object;
}>;
type StopSlot = Readonly<{
  id: string;
  at: XZ;
  width: number;
  depth: number;
  turn?: number;
  options: readonly Readonly<{ classId: string; params?: Values }>[];
  streetside?: NonNullable<ResolveRequest["streetside"]>;
}>;
type ResolveStop<S extends StopSlot> = (
  slot: S,
  level: Lod,
) => Promise<Resolved>;
type Footing = Readonly<{
  offset: (origin: XZ, yaw: number, x: number, z: number) => XZ;
  relative: (origin: XZ, yaw: number, point: XZ) => XZ;
  grade: (point: XZ) => number;
}>;

const clear = 1.2;
const head = 1.9;
const setback = 0.12;
const tolerance = 0.0001;

/** The supported stock uses its original grade as origin and +Z towards
 * the street. This module does not interpret another registered canopy's
 * pivots, moving panels, dimensions or frame styles. */
function nativeOrientation(asset: Asset): boolean {
  const a = asset.anchor;
  return (
    Math.abs(asset.frontYaw ?? 0) <= tolerance &&
    (!a || Math.max(Math.abs(a.x), Math.abs(a.y), Math.abs(a.z)) <= tolerance)
  );
}

/** Read the real indexed construction in its native metre chart. */
function* faces(asset: Asset): Generator<Face> {
  for (const m of asset.meshes) {
    const vertex = (k: number): Vertex => {
      const j = 3 * Number(m.indices[k]);
      return [
        Number(m.positions[j]),
        Number(m.positions[j + 1]),
        Number(m.positions[j + 2]),
      ];
    };
    for (let i = 0; i < m.indices.length; i += 3)
      yield [vertex(i), vertex(i + 1), vertex(i + 2)];
  }
}

/** A conservative blockage query: only a physical triangle's envelope can
 * disqualify the protected area. Sloping bolted trim may cause a false
 * refusal, but never a false clearance for a column or pane. */
function blocked(mesh: readonly Face[], area: Rect): boolean {
  return mesh.some(
    (f) =>
      Math.max(...f.map((p) => p[0])) > area.left + tolerance &&
      Math.min(...f.map((p) => p[0])) < area.right - tolerance &&
      Math.max(...f.map((p) => p[2])) > area.back + tolerance &&
      Math.min(...f.map((p) => p[2])) < area.front - tolerance &&
      Math.min(...f.map((p) => p[1])) < head &&
      Math.max(...f.map((p) => p[1])) > tolerance,
  );
}

/** A vertical sky ray must meet the actual eave above the waiting rectangle.
 * The signed tests are 2D parts of the three projected edges, not a check
 * against a nominal (possibly missing) roof AABB. */
function overhead(f: Face, x: number, z: number): boolean {
  if (Math.min(...f.map((p) => p[1])) < head) return false;
  const [a, b, c] = f;
  const side = (p: Vertex, q: Vertex) =>
    (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]);
  const area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
  if (Math.abs(area) < 1e-9) return false;
  const sign = Math.sign(area);
  return (
    sign * side(a, b) >= -1e-7 &&
    sign * side(b, c) >= -1e-7 &&
    sign * side(c, a) >= -1e-7
  );
}

/** Fit the retained seat beside one approach-facing open end. Distances
 * are metres: orient the signed transverse axis so positive points at the
 * screened end, and keep the existing along-road anchor unchanged.
 * @param roof - The resolved canopy with its desired end already mirrored.
 * @param seat - The actual unchanged native seating capacity and geometry.
 * @param closed - Signed transverse side of the existing frontage furthest
 * from its entrance-side approach, not a random draw.
 * @returns Measured seat displacement and protected floor rectangle. No
 * replacement is offered for narrow/short or unrecognised stock. */
export function fitWaitingBay(
  roof: Asset | undefined,
  seat: Asset | undefined,
  closed: Side,
) {
  if (
    !roof ||
    !seat ||
    roof.providerId !== "streetscape.shelter" ||
    seat.providerId !== "streetscape.waiting-seats" ||
    !nativeOrientation(roof) ||
    !nativeOrientation(seat) ||
    roof.params.left !== closed < 0 ||
    roof.params.right !== closed > 0 ||
    roof.params.leanRail !== false ||
    roof.params.back !== true
  )
    return;
  const span = (Number(roof.params.bays) * Number(roof.params.pitch)) / 2,
    depth = Number(roof.params.depth),
    inset = Math.max(setback, 0.88 * Number(roof.params.gauge) + 0.035);
  if (
    !Number.isFinite(span + depth + inset) ||
    depth < clear + 0.2 - tolerance ||
    span <= inset ||
    span <= clear / 2 + inset
  )
    return;
  const edge = span - inset;
  // A 100 mm inset at both ends clears the real rear glazing/frame even
  // when its side is mirrored. An 80 mm guard separates bags from seats.
  const start = -edge;
  const finish = start + clear;
  const back = -clear / 2,
    front = clear / 2;
  const bounds = (last: number) => ({
    left: Math.min(closed * start, closed * finish),
    right: Math.max(closed * start, closed * finish),
    back,
    front: last,
  });
  const outer = Math.max(seat.min.x * closed, seat.max.x * closed),
    inner = Math.min(seat.min.x * closed, seat.max.x * closed);
  const shift = Math.max(
    0,
    Math.ceil((finish + 0.08 - inner - 1e-8) * 1000) / 1000,
  );
  // Preserve the support width and ordinary centred stock where there is no
  // real 100 mm clearance at the screened end or no reason to move a seat.
  if (
    shift <= 0.01 ||
    shift + outer > edge - 0.1 + tolerance ||
    seat.min.z < back - tolerance ||
    seat.max.z > front + tolerance
  )
    return;
  const mesh = [...faces(roof)];
  const area = bounds(front);
  // Carry the same clear opening another third of a metre outside the
  // canopy. The existing public apron takes over from that open mouth.
  if (blocked(mesh, bounds(front + 0.3))) return;
  const high = mesh.filter((f) => f.every((p) => p[1] >= head));
  for (let i = 0; i <= 6; i++)
    for (let j = 0; j <= 6; j++) {
      const x = area.left + (clear * i) / 6,
        z = area.back + (clear * j) / 6;
      if (!high.some((f) => overhead(f, x, z))) return;
    }
  return { shift: closed * shift, area };
}

/** Install the two existing fittings together only after an actual native
 * fit, no road/cut modifications. The planner changes the seat's position
 * before owner selection, preserving deterministic results across page seams. */
export async function planWaitingBay<S extends StopSlot>(
  lot: StopLot,
  slots: readonly S[],
  level: Lod,
  resolve: ResolveStop<S>,
  { offset, relative, grade }: Footing,
) {
  if (
    lot.context.region !== "russia" ||
    (lot.context.era && lot.context.era !== "modern") ||
    lot.bench ||
    lot.kerbReach <= 0
  )
    return;
  const roof = slots.find(
      (s) => s.id === lot.id + ":platform" && s.streetside === "platform",
    ),
    seat = slots.find(
      (s) => s.id === lot.id + ":waiting" && s.streetside === "platform",
    ),
    marker = slots.find(
      (s) => s.id === lot.id + ":stop" && s.streetside === "platform",
    ),
    pad = slots.find(
      (s) =>
        s.id === lot.id + ":paving" &&
        s.options[0]?.classId === "public-paving",
    );
  const first = roof?.options[0];
  if (
    !roof ||
    !seat ||
    !marker ||
    !pad ||
    roof.depth < 1.8 ||
    !first ||
    first.classId !== "shelter" ||
    seat.options[0]?.classId !== "bench" ||
    marker.options[0]?.params?.symbol !== "bus-stop" ||
    Math.hypot(roof.at.x - seat.at.x, roof.at.z - seat.at.z) > tolerance
  )
    return;
  const axis = relative(lot.at, lot.yaw, roof.at).x;
  if (Math.abs(axis) < 0.5) return;
  const closed: Side = axis > 0 ? 1 : -1;
  // Open towards the same lot's protected entry-side approach rather than
  // its outer edge. The upstream marker stays on the original address.
  const mirrored = {
    ...roof,
    options: [
      {
        ...first,
        params: { ...first.params, left: closed < 0, right: closed > 0 },
      },
    ],
  };
  const [cover, seating] = await Promise.all([
    resolve(mirrored, 1),
    resolve(seat, 1),
  ]);
  if (cover.issue || seating.issue) return;
  const valid = fitWaitingBay(cover.asset, seating.asset, closed);
  if (!valid) return;
  const moved = { ...seat, at: offset(seat.at, lot.yaw, valid.shift, 0) };
  // Only rearrange an already reserved public pavement. Probe the four
  // bearing corners of the moved bench and the full reserved approach,
  // rather than trusting a single elevation at the shelter anchor.
  const y = grade(roof.at);
  const supported = (p: XZ) => {
    const local = relative(pad.at, lot.yaw, p);
    return (
      Math.abs(local.x) <= pad.width / 2 - 0.02 &&
      Math.abs(local.z) <= pad.depth / 2 - 0.02 &&
      Math.abs(grade(p) - y) <= 0.005
    );
  };
  const { left, right, back, front } = valid.area;
  for (const x of [left, (left + right) / 2, right])
    for (const z of [back, 0, front, front + 0.3])
      if (!supported(offset(roof.at, lot.yaw, x, z))) return;
  for (const x of [seating.asset.min.x, seating.asset.max.x])
    for (const z of [seating.asset.min.z, seating.asset.max.z])
      if (!supported(offset(moved.at, lot.yaw, x, z))) return;
  const [coverAtLOD, seatAtLOD] =
    level === 1
      ? [cover, seating]
      : await Promise.all([resolve(mirrored, level), resolve(seat, level)]);
  if (
    coverAtLOD.issue ||
    seatAtLOD.issue ||
    coverAtLOD.asset.providerId !== cover.asset.providerId ||
    seatAtLOD.asset.providerId !== seating.asset.providerId ||
    seatAtLOD.asset.params.places !== seating.asset.params.places
  )
    return;
  return {
    roof: mirrored,
    seat: moved,
    shelterAsset: coverAtLOD.asset,
    seatAsset: seatAtLOD.asset,
  };
}


/** Admit the complete neighbourhood replacement before any of its pieces
 * can be drawn independently. A hand-edited or incompatible offer still
 * has the original waiting bay; there is no orphan canopy or empty sign. */
export async function certifyBoardingBay<S extends StopSlot>(
  lot: StopLot,
  retained: readonly S[],
  fitting: { readonly slots: readonly S[]; readonly clearAxis: number },
  level: Lod,
  resolve: ResolveStop<S>,
  { offset, relative, grade }: Footing,
) {
  const roof = fitting.slots.find(s => s.id === lot.id + ":platform");
  const pad = retained.find(s => s.id === lot.id + ":paving" && s.options[0]?.classId === "public-paving");
  if (!roof || !pad || lot.bench || lot.kerbReach <= 0 ||
      ![":waiting", ":stop"].every(role => retained.some(s => s.id === lot.id + role))) return;
  const y = grade(roof.at);
  const onApron = (p: XZ) => {
    const q = relative(pad.at, lot.yaw, p);
    return Math.abs(q.x) <= pad.width / 2 - .02 &&
      Math.abs(q.z) <= pad.depth / 2 - .02 &&
      Math.abs(grade(p) - y) <= .005;
  };
  const inner: Rect = { left: fitting.clearAxis - clear / 2, right: fitting.clearAxis + clear / 2,
    back: -clear / 2, front: clear / 2 };
  const entry = { ...inner, front: inner.front + .35 };
  for (const x of [inner.left, fitting.clearAxis, inner.right])
    for (const z of [inner.back, 0, inner.front, entry.front])
      if (!onApron(offset(roof.at, lot.yaw, x, z))) return;
  const stock: Readonly<Record<string, string>> = {
    shelter: "streetscape.shelter", bench: "streetscape.waiting-seats",
    "traffic-sign": "streetscape.traffic-sign", "litter-bin": "streetscape.litter-bin",
  };
  const checked = await Promise.all(fitting.slots.map(async slot => {
    const mid = await resolve(slot, 1);
    const other = level === 1 ? mid : await resolve(slot, level);
    const expected = stock[slot.options[0]?.classId ?? ""];
    if (!expected || mid.issue || other.issue || mid.asset.providerId !== expected ||
        other.asset.providerId !== expected || !nativeOrientation(mid.asset) || !nativeOrientation(other.asset))
      return;
    const turn = slot.turn ?? 0;
    const axis = relative(roof.at, lot.yaw, slot.at);
    for (const asset of [mid.asset, other.asset])
      for (const x of [asset.min.x, asset.max.x])
        for (const z of [asset.min.z, asset.max.z]) {
          const local = offset({ x: 0, z: 0 }, turn, x, z);
          if (Math.abs(local.x) > slot.width / 2 + tolerance ||
              Math.abs(local.z) > slot.depth / 2 + tolerance ||
              !onApron(offset(slot.at, lot.yaw + turn, x, z))) return;
        }
    const point = ([x, h, z]: Vertex): Vertex => {
      const local = offset(axis, turn, x, z);
      return [local.x, h, local.z];
    };
    const triangles = Array.from(faces(mid.asset), ([a, b, c]): Face => [point(a), point(b), point(c)]);
    if (blocked(triangles, entry)) return;
    if (slot === roof) {
      const high = triangles.filter(f => f.every(p => p[1] >= head));
      for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++)
        if (!high.some(f => overhead(f, inner.left + clear * i / 6, inner.back + clear * j / 6)))
          return;
    }
    return { slot, asset: other.asset };
  }));
  return checked.every(p => p !== undefined) ? checked : undefined;
}

