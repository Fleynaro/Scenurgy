import { canonicalJson, freezeData } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { pinnedTangent } from "./pinned-tangent";
import { baseFinish, decodeLevel, limits } from "./spec";
import type { LevelIntent, Passage, Room } from "./spec";
import { cell, conflict, epsilon, offset, point, seat, slab, slices, tau } from "./spatial";
import type { Cell, Run, Slice, Volume } from "./spatial";

export interface LevelPlan {
  readonly seed: number;
  readonly rooms: readonly Cell[];
  readonly links: readonly Run[];
  readonly trials: number;
}
/** @param seed - Global address. @param label - Stable domain-separated ID.
 * @returns A reproducible fraction in [0,1); no mutable cursor to shift on
 * rollback, omitted detail or a different enumeration order. */
export function fraction(seed: number, label: string) {
  let n = seed | 0;
  for (let i = 0; i < label.length; i++) n = Math.imul(n ^ label.charCodeAt(i), 16777619);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
const order = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
/** @param req - Admitted aggregate and pins. @param seed - Variation address.
 * @returns Named and derived volumes and connected obligations. Join components
 * (not only isolated nodes) before spatial solving. Counts are total; they
 * never add extra rooms to a fully specified graph without a demand. */
function expand(req: LevelIntent, seed: number) {
  const named = [...(req.rooms ?? [])].sort(order),
    links = [...(req.links ?? [])].sort(order);
  const count = req.count ?? Math.max(named.length || 5, req.decks ?? 1);
  const min = typeof count === "number" ? count : Math.max(count[0], named.length, req.decks ?? 1);
  const max = typeof count === "number" ? count : count[1];
  if (min > max || max < named.length || max < (req.decks ?? 1))
    throw new RangeError("Inconsistent room or deck count");
  const size = min + Math.floor(fraction(seed, "population") * (max - min + 1));
  const rooms: Room[] = [...named];
  for (let i = rooms.length; i < size; i++) rooms.push({ id: "auto." + String(i) });
  const group = new Map(rooms.map(({ id }) => [id, id]));
  const join = (a: string, b: string) => {
    const old = group.get(b);
    for (const [id, g] of group) if (g === old) group.set(id, group.get(a) ?? a);
  };
  for (const { from, to } of links) join(from, to);
  // The requested number of storeys partitions the population, not an
  // origin-based Y snapping rule. The search checks the final distinct heights.
  const countDeck = req.decks ?? 1,
    step = req.storey ?? 5;
  const deck = (i: number) => Math.floor((i * countDeck) / rooms.length);
  const extra = new Set<string>();
  for (const [i, node] of rooms.entries()) {
    if (i === 0 || group.get(node.id) === group.get(rooms[0]?.id ?? "")) continue;
    const split = deck(i) !== deck(i - 1);
    const fan = !split && fraction(seed, "fan/" + node.id) < (req.branching ?? 0.48);
    const options = rooms.slice(0, i).filter((_, j) => deck(j) === deck(i - 1));
    const prev = fan
      ? options[Math.floor(fraction(seed, "root/" + node.id) * options.length)]
      : rooms[i - 1];
    if (!prev) throw new RangeError("Disconnected room group");
    const id = "join." + String(i);
    const signed = fraction(seed, "curve/" + node.id) * 2 - 1;
    links.push({
      id,
      from: prev.id,
      to: node.id,
      ...(split ? { rise: step, stairs: true } : {}),
      ...(req.curvature !== undefined && !split
        ? { turn: Math.round(signed * 85 * req.curvature) }
        : {}),
    });
    extra.add(id);
    join(prev.id, node.id);
  }
  if (links.length > 48) throw new RangeError("Passage budget exceeded");
  const volumes = new Map<string, Volume>();
  for (const node of rooms) {
    const shape =
      node.shape ??
      (node.depth !== undefined && node.width !== undefined && node.width !== node.depth
        ? "box"
        : fraction(seed, "shape/" + node.id) < (req.roundness ?? 0.38)
          ? "round"
          : "box");
    const outgoing = links.filter((p) => p.from === node.id || p.to === node.id);
    const span = Math.max(
      req.width ?? 3.8,
      ...outgoing.map((e) => (e.to === node.id ? (e.endWidth ?? e.width ?? 0) : (e.width ?? 0))),
    );
    const soffit = Math.max(
      req.height ?? 3.2,
      ...outgoing.map((e) => (e.to === node.id ? (e.endHeight ?? e.height ?? 0) : (e.height ?? 0))),
    );
    const width =
      node.width ??
      (shape === "round" ? node.depth : undefined) ??
      Math.max(
        span + 2,
        span * Math.min(4, Math.max(2, outgoing.length / 2)) +
          1 +
          Math.floor(fraction(seed, "size/" + node.id) * 4),
      );
    if (width > 52) throw new RangeError("Room width budget exceeded");
    volumes.set(node.id, {
      id: node.id,
      shape,
      width,
      depth: shape === "round" ? width : (node.depth ?? width),
      height: node.height ?? Math.max(soffit + 0.6, 4.2),
      finish: { ...baseFinish, ...req.finish, ...node.finish },
    });
  }
  return { rooms, links, volumes, extra };
}

type Search = { cells: ReadonlyMap<string, Cell>; runs: readonly Run[]; solids: readonly Slice[] };
const near = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= epsilon;
/** @param state - Current provisional assignment. @param p - Directed demand.
 * @param a - Source room. @param b - Target room. @param req - Shared defaults.
 * @param angle - Trial departure radians. @param turn - Trial bend radians.
 * @param start - Any source pin. @param end - Any target pin. @param seed -
 * Stable address. @returns A new reversible node. No mutations escape refusal. */
function fit(
  state: Search,
  p: Passage,
  a: Volume,
  b: Volume,
  req: LevelIntent,
  angle: number,
  turn: number,
  start: Vec3 | undefined,
  end: Vec3 | undefined,
  seed: number,
): Search | undefined {
  const w = p.width ?? req.width ?? 3.8,
    h = p.height ?? req.height ?? 3.2,
    profile = p.profile ?? req.profile ?? "chamfer";
  const w1 = p.endWidth ?? w,
    h1 = p.endHeight ?? h,
    arrival = angle + turn;
  const da = seat(a, angle, w),
    db = seat(b, arrival + Math.PI, w1);
  if (!Number.isFinite(da + db)) return;
  const startPort = start && offset(start, angle, da),
    endPort = end && offset(end, arrival, -db);
  const rise = p.rise ?? (start && end ? end[1] - start[1] : p.stairs ? (req.storey ?? 5) : 0);
  if (Math.abs(rise) > 24 || (!rise && p.stairs)) return;
  // A short rise still needs enough stations for its horizontal arc.
  // Otherwise a single 120° step becomes a chord across the wrong rooms.
  const steps =
    (p.stairs ?? rise !== 0)
      ? Math.max(Math.ceil(Math.abs(rise) / 0.18), Math.ceil(Math.abs(turn) / (tau / 48)))
      : 0;
  // A fixed pair determines the required chord and therefore the arc length.
  // Otherwise leave at least one wall radius plus a 0.9 m inside shoulder,
  // and request 280 mm clear on the innermost tread, not just the axis.
  const radius = Math.max(w, w1) / 2;
  const arc = Math.abs(turn);
  const chordFactor = arc < epsilon ? 1 : (2 * Math.sin(arc / 2)) / arc;
  const pinnedLength =
    startPort && endPort
      ? Math.hypot(startPort[0] - endPort[0], startPort[2] - endPort[2]) / chordFactor
      : undefined;
  const minRun = Math.max(
    1,
    (radius + 0.9) * arc,
    steps ? steps * 0.28 + radius * arc : Math.abs(rise) * 5,
  );
  const length =
    p.run ??
    pinnedLength ??
    Math.max(minRun + 0.5, 7 + Math.floor(fraction(seed, "run/" + p.id) * 6));
  if (
    length < minRun - epsilon ||
    length > 120 ||
    Math.max(Math.abs(w - w1), Math.abs(h - h1)) > length * 2
  )
    return;
  if (!endPort && !startPort) return;
  const source =
    startPort ?? point(endPort ?? [0, 0, 0], arrival + Math.PI, -turn, length, -rise, 1);
  const target = point(source, angle, turn, length, rise, 1);
  if (endPort && !near(endPort, target)) return;
  const A = start ?? offset(source, angle, -da),
    B = end ?? offset(target, arrival, db);
  const pa = { via: p.id, yaw: angle, at: source, width: w, height: h, profile };
  const pb = {
    via: p.id,
    yaw: arrival + Math.PI,
    at: target,
    width: w1,
    height: h1,
    profile: p.endProfile ?? profile,
  };
  const left = cell(A, a, [...(state.cells.get(a.id)?.ports ?? []), pa]),
    right = cell(B, b, [...(state.cells.get(b.id)?.ports ?? []), pb]);
  if (!left || !right || conflict(slab(left), slab(right))) return;
  const cells = new Map(state.cells);
  cells.set(a.id, left);
  cells.set(b.id, right);
  const run: Run = {
    id: p.id,
    from: a.id,
    to: b.id,
    a: pa,
    b: pb,
    turn,
    length,
    steps,
    door: p.door ?? "none",
    open: p.open ?? true,
    finish: { ...baseFinish, ...req.finish, ...p.finish },
  };
  const pieces = slices(run);
  for (const node of [left, right]) {
    if (state.cells.has(node.id)) continue;
    const box = slab(node);
    if (state.solids.some((s) => conflict(s, box))) return;
    for (const prior of state.cells.values()) if (conflict(slab(prior), box)) return;
  }
  for (const segment of pieces) {
    if (state.solids.some((other) => conflict(segment, other))) return;
    for (const node of cells.values()) if (conflict(slab(node), segment)) return;
  }
  return { cells, runs: [...state.runs, run], solids: [...state.solids, ...pieces] };
}
/** @param request - Sparse declaration, snapshotted before any decision.
 * @param worldSeed - Host-derived 32-bit variation. @param budget - Maximum
 * bounded trials (caller can only lower the hard cap). @returns Certified
 * non-overlapping shell footprints, or a refusal; exhaustion is not a proof
 * that the director's general request is geometrically impossible. */
export function planLevel(request: LevelIntent, worldSeed = 0, budget = 1536): LevelPlan {
  const req = decodeLevel(canonicalJson(request, limits));
  if (
    !Number.isSafeInteger(worldSeed) ||
    worldSeed < 0 ||
    worldSeed > 0xffffffff ||
    !Number.isInteger(budget) ||
    budget < 1 ||
    budget > 1536
  )
    throw new RangeError("Invalid planning seed or budget");
  const seed = req.seed ?? worldSeed;
  const { rooms, links, volumes, extra } = expand(req, seed);
  const pins = new Map(rooms.flatMap((r) => (r.at ? [[r.id, r.at] as const] : [])));
  const root = rooms.find((r) => r.at) ?? rooms[0];
  const v = root && volumes.get(root.id);
  if (!v) throw new RangeError("No room");
  const initial = cell(root.at ?? [0, 0, 0], v, []);
  if (!initial) throw new RangeError("Invalid initial room");
  // Only immutable, explicitly pinned pairs may share a geometric retry
  // between branches. Other rooms can move on every recursive visit.
  const pinned = new Map<string, number | undefined>();
  let trials = 0;
  function visit(state: Search, remaining: readonly Passage[]): Search | undefined {
    // Count measured floor elevations, never flight count. A hand-authored
    // rise can already fulfil one or more requested deck transitions.
    const ys = new Set(Array.from(state.cells.values(), (c) => Math.round(c.at[1] * 1e5)));
    if (req.decks !== undefined && ys.size > req.decks) return;
    if (!remaining.length) {
      if (req.decks !== undefined && ys.size !== req.decks) return;
      return state;
    }
    // Fix constrained edges first. A free heading of a previously placed
    // passage can still be reconsidered when a later pinned loop fails.
    const rank = (p: Passage) =>
      Number(p.bearing !== undefined) * 4 +
      Number(state.cells.has(p.from) && state.cells.has(p.to)) * 2 +
      Number(!extra.has(p.id));
    const p = remaining
      .filter((x) => state.cells.has(x.from) || state.cells.has(x.to))
      .sort((a, b) => rank(b) - rank(a) || order(a, b))[0];
    if (!p) return;
    const a = volumes.get(p.from),
      b = volumes.get(p.to);
    if (!a || !b) return;
    const A = state.cells.get(p.from)?.at ?? pins.get(p.from),
      B = state.cells.get(p.to)?.at ?? pins.get(p.to);
    const turn = ((p.turn ?? 0) * tau) / 360;
    const candidates: number[] = [];
    if (p.bearing !== undefined) candidates.push((p.bearing * tau) / 360);
    else if (A && B) {
      // Two pinned *centres* are not generally collinear with the chord
      // when entry and exit seat offsets differ. Converge the tangent first.
      let heading = Math.atan2(B[2] - A[2], B[0] - A[0]) - turn / 2;
      for (let i = 0; i < 24; i++) {
        const da = seat(a, heading, p.width ?? req.width ?? 3.8),
          db = seat(b, heading + turn, p.endWidth ?? p.width ?? req.width ?? 3.8);
        if (!Number.isFinite(da + db)) break;
        const corrected = Math.atan2(B[2] - A[2], B[0] - A[0]);
        const delta = Math.hypot(B[0] - A[0], B[2] - A[2]);
        if (!delta) break;
        heading =
          corrected -
          Math.asin(Math.max(-1, Math.min(1, ((db - da) * Math.sin(turn / 2)) / delta))) -
          turn / 2;
      }
      candidates.push(heading);
      if (turn && pins.has(p.from) && pins.has(p.to)) {
        if (!pinned.has(p.id)) {
          const width = p.width ?? req.width ?? 3.8;
          pinned.set(
            p.id,
            pinnedTangent(
              { room: a, at: A, width },
              { room: b, at: B, width: p.endWidth ?? width },
              turn,
              p.run,
              heading,
            ),
          );
        }
        const retry = pinned.get(p.id);
        if (retry !== undefined) candidates.push(retry);
      }
    } else {
      const phase = Math.floor(fraction(seed, "bearing/" + p.id) * 4);
      // Orthogonal growth first, then diagonals and intermediate headings;
      // explicit bearings remain continuous and are never quantized here.
      for (const sector of [0, 2, 1, 3, 4, 6, 5, 7, 8, 10, 9, 11, 12, 14, 13, 15]) {
        const k =
          sector < 4 ? sector * 4 : sector < 8 ? (sector - 4) * 4 + 2 : (sector - 8) * 2 + 1;
        candidates.push(((k + 4 * phase) * tau) / 16);
      }
    }
    let choices: Passage[] = [p];
    if (extra.has(p.id) && req.decks !== undefined) {
      // Only generated obligations can change. A pinned pair determines
      // its own elevation, while a free edge may stay on the current floor
      // or create the missing one. Prefer advancing on the schedule supplied
      // by expand(), but backtrack between elevation and bearing together.
      const horizontal: Passage = {
        id: p.id,
        from: p.from,
        to: p.to,
        ...(p.turn === undefined ? {} : { turn: p.turn }),
      };
      choices = [horizontal];
      const debt = req.decks - ys.size;
      if (debt > 0 && (!A || !B)) {
        const step = req.storey ?? 5;
        const floor = A?.[1] ?? B?.[1] ?? 0;
        const heights = [
          step,
          -step,
          ...Array.from(ys, (y) => y / 1e5 + step - floor),
          ...Array.from(ys, (y) => y / 1e5 - step - floor),
        ];
        const change = heights.find(
          (d) => Math.abs(d) <= 24 && !ys.has(Math.round((floor + d) * 1e5)),
        );
        if (change !== undefined) {
          const climb = { ...horizontal, rise: A ? change : -change, stairs: true };
          // If every remaining edge must introduce a new deck, staying
          // horizontal can only consume trials and lead to a dead end.
          choices =
            debt === remaining.length
              ? [climb]
              : p.stairs
                ? [climb, horizontal]
                : [horizontal, climb];
        }
      }
    }
    for (const angle of candidates)
      for (const choice of choices) {
        if (++trials > budget) throw new RangeError("Level search budget exhausted");
        const next = fit(state, choice, a, b, req, angle, turn, A, B, seed);
        if (next) {
          const solved = visit(
            next,
            remaining.filter((x) => x !== p),
          );
          if (solved) return solved;
        }
      }
    return undefined;
  }
  const result = visit({ cells: new Map([[v.id, initial]]), runs: [], solids: [] }, links);
  if (!result) throw new RangeError("No verified level layout in the supported search");
  const cells = Array.from(result.cells.values()).sort(order);
  if (
    cells.some((c) =>
      c.outline.some(
        (p) => Math.max(Math.abs(p[0]), Math.abs(p[1]), Math.abs(c.at[1]) + c.height) > 1024,
      ),
    )
  )
    throw new RangeError("Level exceeds local frame");
  return freezeData({ seed, rooms: cells, links: [...result.runs].sort(order), trials });
}
