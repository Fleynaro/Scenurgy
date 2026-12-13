import type { BoundedGraph } from "@scenurgy/contracts";
import { swingTo } from "./turn";
import { fraction } from "../plan/search";
import type { Passage, Profile, Room } from "../plan/spec";

/** The lower and upper cuts are identified by the proved graph split,
 * not by input edge order. Heights are structural rises in metres. */
export type TierPitches = readonly [lowerM: number, upperM: number];

/** Graph IDs live in a namespace disjoint from the automatic service core,
 * street entrance, and arrival throat. Preserve user identities in the mesh,
 * not the ordinal of a chosen search branch. */
export const nodeId = (id: string) => "n_" + id;
export const edgeId = (id: string) => "e_" + id;
type Edge = BoundedGraph["edges"][number];
type Station = readonly [number, number];

/** Solved discrete obligations, prior to actual chamber and portal fitting. */
export interface Arrangement {
  readonly root: string;
  readonly order: readonly string[];
  readonly cells: ReadonlyMap<string, Station>;
  readonly edges: readonly Edge[];
  /** First rising edge at the entrance; absent in a flat station fit. */
  readonly primary: Edge | undefined;
  /** Only the opt-in cascading solver assigns a second independent flight. */
  readonly secondary?: Edge;
  /** Single circular terminal, or a two-socket round room in a loop. */
  readonly drum: string;
  readonly through: boolean;
  /** Optional sparse dimensions in local metres. The supplier resolves
   * cardinal or circular seats; no room receives a manufactured pose. */
  readonly footprints?: ReadonlyMap<string, { readonly widthM: number; readonly depthM: number }>;
  /** Optional signed transverse travel in metres by one-cut terminal. */
  readonly deflections?: ReadonlyMap<string, number>;
}
export type TrialProbe = (phase: "trial" | "exhausted") => void;
export type CircuitFit = (
  graph: BoundedGraph,
  seed: number,
  floors: number,
  probe?: TrialProbe,
) => Arrangement;

/** @param graph - Normalized named connectivity. A directed edge is one
 * outward construction dependency, not a one-way door for a pedestrian.
 * @returns One connected, rooted tree. Decline impossible sockets, cycles,
 * detached components and overlong part paths instead of deleting edges. */
export function rooted(graph: BoundedGraph) {
  const key = /^[A-Za-z][A-Za-z0-9_-]{0,19}$/u;
  if (
    !graph.directed ||
    graph.nodes.length < 3 ||
    graph.nodes.length > 8 ||
    graph.edges.length !== graph.nodes.length - 1
  )
    return;
  const outgoing = new Map(graph.nodes.map((id) => [id, [] as Edge[]]));
  const incoming = new Set<string>();
  for (const e of graph.edges) {
    const row = outgoing.get(e.from);
    if (!row || row.length === 3 || !outgoing.has(e.to) || !key.test(e.id) || incoming.has(e.to))
      return;
    row.push(e);
    incoming.add(e.to);
  }
  const root = graph.nodes.find((id) => !incoming.has(id));
  if (!root || (outgoing.get(root)?.length ?? 0) < 2 || graph.nodes.some((id) => !key.test(id)))
    return;
  const order = [root];
  for (const id of order) for (const e of outgoing.get(id) ?? []) order.push(e.to);
  if (order.length !== graph.nodes.length) return;
  return { root, outgoing, order };
}

/** Port assignment in a compact metric envelope. Seed fixes preference, never
 * legality. A later conflict releases the prior socket *and* its landing.
 * The front row stays behind the reserved central furnishing bay. Opposing
 * cells are separated by >=8 m, leaving >=2.8 m between 5.2 m outer rooms.
 * The first interval is longer when a stair needs 31 real treads.
 * @param tree - Directed tree without collisions in its symbolic names.
 * @param seed - Addressed variation. @param probe - Optional shared trial debit.
 * @returns Named cardinal stations, the
 * primary axial edge and the ordinary connectors in parent-before-child order. */
function embed(tree: NonNullable<ReturnType<typeof rooted>>, seed: number, probe?: TrialProbe) {
  const { root, outgoing, order } = tree;
  const sizes = new Map<string, number>();
  for (const id of [...order].reverse())
    sizes.set(id, 1 + (outgoing.get(id) ?? []).reduce((n, e) => n + (sizes.get(e.to) ?? 0), 0));
  // Lead to the most connected subtree first to avoid spending the through
  // flight on a dead end. No role label or known sequence selects the layout.
  const edges = order.flatMap((id) =>
    [...(outgoing.get(id) ?? [])].sort(
      (a, b) =>
        (sizes.get(b.to) ?? 0) - (sizes.get(a.to) ?? 0) ||
        fraction(seed, "edge/" + a.id) - fraction(seed, "edge/" + b.id),
    ),
  );
  const primary = edges[0];
  if (!primary) throw RangeError("Missing topology");
  const cells = new Map<string, Station>([[root, [0, 0]]]);
  let debt = 512;
  function visit(i: number): boolean {
    const edge = edges[i];
    if (!edge) return true;
    const origin = cells.get(edge.from);
    if (!origin) throw Error("Missing parent");
    const sign = fraction(seed, "side/" + edge.id) < 0.5 ? 1 : -1;
    for (const [dx, dz] of [
      [0, -1],
      [sign, 0],
      [-sign, 0],
      [0, 1],
    ] as const) {
      if (--debt < 0) {
        probe?.("exhausted");
        throw RangeError("Socket trial allowance exhausted");
      }
      probe?.("trial");
      if (i === 0 && dz !== -1) continue;
      const x = origin[0] + dx,
        z = origin[1] + dz;
      if (
        Math.abs(x) > 2 ||
        z > 0 ||
        z < -2 ||
        [...cells.values()].some(([u, v]) => u === x && v === z)
      )
        continue;
      cells.set(edge.to, [x, z]);
      if (visit(i + 1)) return true;
      cells.delete(edge.to);
    }
    return false;
  }
  if (!visit(0)) throw RangeError("No circulation embedding in the admitted lot");
  const leaves = tree.order.filter((id) => !tree.outgoing.get(id)?.length);
  const drum = leaves[Math.floor(fraction(seed, "drum") * leaves.length)];
  if (!drum) throw RangeError("No terminal");
  return { cells, edges, primary, drum, root, order, through: false };
}

/** @param fallback - Optional larger solver retained by the edition.
 * @returns Earlier editions first place the original branching trees,
 * including their seeded portal order and finite trial accounting. */
export function treeFirst(fallback?: CircuitFit): CircuitFit {
  return (graph, seed, floors, probe) => {
    const tree = rooted(graph);
    const pattern = tree ? embed(tree, seed, probe) : fallback?.(graph, seed, floors, probe);
    if (!pattern) throw RangeError("Unsupported component graph");
    return pattern;
  };
}

/** @param graph - Sparse explicit topology, free of placement presets.
 * @param seed - Native planner seed. @param floors - Number of elevations.
 * @param width - Inner sweep width, metres. @param height - Doorway height.
 * @param aperture - Inherited vault shape. @param rise - Actual storey rise.
 * @param close - Optional additional-edge solver, supplied by newer recipe pins only.
 * @param probe - Optional enclosing stock work account.
 * @returns Inputs for the native Levels SAT and portal solver. There is no
 * second shell generator: all wall cuts, adapters, geometry and collision
 * evidence still come from the standard fitted cells and sweeps. */
export function circulation(
  graph: BoundedGraph,
  seed: number,
  floors: number,
  width: number,
  height: number,
  aperture: Profile,
  rise: number | TierPitches,
  close: CircuitFit = treeFirst(),
  probe?: TrialProbe,
) {
  const pattern = close(graph, seed, floors, probe);
  const { cells, edges, primary, root, drum, through } = pattern;
  const round = (id: string) => id === drum || pattern.deflections?.has(id);
  const rooms = pattern.order.map((id): Room => {
    // Two adjacent wall cuts consume less than 90 degrees each if
    // (diameter / 2) / sqrt(2) > the 1.76 m maximum half-width + jamb.
    // A 5.1 m drum still fits inside the original 5.2 m module envelope.
    const pin = pattern.footprints?.get(id);
    const sample = fraction(seed, "size/" + id);
    const diameter = through && id === drum ? 5.1 + sample * 0.1 : 4.6 + sample * 0.6;
    return {
      id: nodeId(id),
      shape: round(id) ? "round" : "box",
      width: pin?.widthM ?? diameter,
      depth: pin?.depthM ?? diameter,
      height: height + 0.85 + fraction(seed, "roof/" + id) * 0.3,
    };
  });
  const radius = (id: string, axial: boolean) => {
    // The approach-normal half-extent of a rectangular module is depth/2
    // on ±Z and width/2 on ±X. Historical footprints and drums are square
    // in plan, so both expressions return the exact original operand.
    const room = rooms.find((r) => r.id === nodeId(id));
    const size = axial ? room?.depth : room?.width;
    if (!size) throw Error("Unknown module");
    // The round terminal is a planar chord cut. Its half-chord includes
    // the same 20 cm of jamb on each side as the shared seat function.
    return round(id) ? Math.sqrt((size / 2) ** 2 - (width / 2 + 0.2) ** 2) : size / 2;
  };
  // Keep a straight, empty apron between the central service aisle and
  // the named lower junction. A branch can never cut a furnishing bay.
  const links: Passage[] = [
    { id: "stem", from: "core", to: nodeId(root), bearing: -90, run: 2.5, profile: aperture },
  ];
  for (const e of edges) {
    const a = cells.get(e.from),
      b = cells.get(e.to);
    if (!a || !b) throw Error("Unmeasured endpoint");
    const climb = (e === primary && floors > 1) || e === pattern.secondary;
    const bearing = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    // Stretch the whole interval, not just the stair, so independent
    // coplanar loops still close on the same sockets after the ascent.
    const gap = a[1] !== b[1] && -Math.max(a[1], b[1]) < floors - 1 ? 14.7 : 8;
    // Give both sockets the same local cross section. A single flat layer
    // of facing over a twisted, short round-to-square adapter can sink into
    // its backing before reaching the next bay. Neighbouring arms still
    // have independent profiles; only a single span must match itself.
    const shift = pattern.deflections?.get(e.to);
    const axial = a[1] !== b[1];
    const origin = radius(e.from, axial),
      destination = radius(e.to, axial);
    const profile =
      round(e.to) || round(e.from)
        ? "round"
        : climb
          ? aperture
          : fraction(seed, "portal/" + e.id) > 0.5
            ? "square"
            : aperture;
    links.push({
      id: edgeId(e.id),
      from: nodeId(e.from),
      to: nodeId(e.to),
      bearing,
      ...(shift !== undefined
        ? swingTo(gap - origin, destination, shift)
        : { run: gap - origin - destination }),
      ...(climb && {
        stairs: true,
        rise: typeof rise === "number" ? rise : rise[e === pattern.secondary ? 1 : 0],
        finish: { overhead: 0 },
      }),
      profile,
      endProfile: profile,
    });
  }
  return { rooms, links };
}

/** @param solve - Existing orthogonal layout search, with its caller-owned
 * trial meter. This adapter never guesses a second placement after a fit.
 * @returns The same stations, branch names and axial spans. All stair
 * landings have to be rectangular: the native stair reader consumes four
 * fan triangles per bearing, whereas the round room is a clipped drum.
 * If that drum would cover the arrival, reassign the *unprescribed profile*
 * to another admissible room; do not move an authored connection. */
export function seatLandings(solve: CircuitFit): CircuitFit {
  return (graph, seed, floors, probe) => {
    const pattern = solve(graph, seed, floors, probe);
    // Each landing owns an independent four-sector contact. In particular,
    // a two-port cell on an intermediate floor may itself be a stair base;
    // port count alone cannot authorize the clipped circular profile there.
    const landing = (id: string) =>
      id === pattern.root ||
      id === pattern.primary?.to ||
      id === pattern.secondary?.from ||
      id === pattern.secondary?.to;
    if (floors === 1 || !landing(pattern.drum)) return pattern;
    const degree = new Map<string, number>();
    for (const { from, to } of pattern.edges) {
      degree.set(from, (degree.get(from) ?? 0) + 1);
      degree.set(to, (degree.get(to) ?? 0) + 1);
    }
    // Match the original leaf-first preference. A two-port drum can
    // carry a through connection in an even loop; rooted small trees
    // always have a spare leaf because at least two arms leave the root.
    // The linear scan uses the same stable order as the admitted graph.
    const spare = (ports: number) =>
      pattern.order.find((id) => !landing(id) && degree.get(id) === ports);
    const drum = spare(1) ?? spare(2);
    if (!drum) throw RangeError("No free circular chamber away from the landing");
    return { ...pattern, drum, through: degree.get(drum) === 2 };
  };
}
