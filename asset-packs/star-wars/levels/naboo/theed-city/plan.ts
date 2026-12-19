import {
  baseFinish,
  matchPassageEndpoint,
  passageAttachment,
  type Run,
  type Socket,
} from "@scenurgy/levels-pack";
import { Jig } from "../theed-palace/interiors/kit/stock";
import { resolveTheed, variation, type TheedControls } from "./controls";

/** +Z is the local walking direction, +Y up; a frame is at the centre of
 * the entry edge, not the bounding-box centre. Absolute positions in metres. */
export type Piece =
  | "terrace"
  | "bridge"
  | "compass"
  | "gate"
  | "gallery"
  | "flight"
  | "plaza"
  | "overlook";
export interface Module {
  readonly id: string;
  readonly kind: Piece;
  readonly entry: Jig;
  readonly exit: Jig;
  readonly length: number;
  readonly rise: number;
  readonly steps: number;
  readonly radius: number;
  readonly controls: TheedControls;
  readonly turn: number;
  readonly spur: boolean;
}
/** A list, not an assembly singleton. Each occurrence may have a different
 * recipe and an independent pivot. Clear width and height are shared until
 * a physical taper is introduced, so incompatible neighbors are refused. */
export interface Station {
  readonly kind: Piece;
  readonly id: string;
  readonly controls?: Partial<TheedControls>;
}
export type Route = readonly Station[];
export const OCTANT = Math.PI / 4;
/** Number of risers is rounded up so every tread is identical and no last
 * partial step appears. The octagon is sized by its shortest clear face,
 * not by a loose circumscribed circle. */
export function placePiece(
  kind: Piece,
  c: TheedControls,
  entry = new Jig(),
  turn = 0,
  id: string = kind,
  spur = false,
): Module {
  const steps = kind === "flight" ? Math.ceil(c.rise / c.riser - 1e-9) : 0;
  const radius = (c.width / 2 + 1.48) / Math.tan(OCTANT / 2);
  const length = {
    terrace: c.run,
    bridge: c.bridge,
    compass: radius * 2,
    gate: 4.9,
    gallery: c.pitch * c.bays + 1.6,
    flight: steps * c.tread + 2,
    plaza: c.run,
    overlook: 7.5,
  }[kind];
  const rise = steps ? c.rise : 0;
  const center = entry.move(0, 0, radius);
  const exit =
    kind === "compass"
      ? new Jig(center.at, entry.yaw + turn * OCTANT).move(0, 0, radius)
      : entry.move(0, rise, length);
  return { kind, id, entry, exit, length, steps, rise, radius, controls: c, turn, spur };
}
/** One native Levels frame per *physical* mouth. Relations are not created
 * by a proximity search: this prevents nearby exits on two levels welding. */
export function mouth(c: TheedControls, via: string, f: Jig, forward: boolean): Socket {
  return {
    at: f.at,
    yaw: Math.PI / 2 - f.yaw + (forward ? 0 : Math.PI),
    width: c.width,
    height: c.head,
    profile: "square",
    via,
  };
}
/** An exact joint needs no extra sweep. A straight link also exposes its
 * standard Levels Run so an ordinary passage can replace it if desired. */
export function connect(a: Socket, b: Socket) {
  const dx = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]);
  if (
    dx > 1e-4 ||
    Math.abs(Math.cos(a.yaw - b.yaw) + 1) > 1e-10 ||
    a.profile !== b.profile ||
    Math.abs(a.width - b.width) > 1e-4 ||
    Math.abs(a.height - b.height) > 1e-4
  )
    throw RangeError("Theed passage mismatch");
  return { from: a.via, to: b.via, at: a.at };
}
/** A side arm uses the octagonal face opposite the direction of the main
 * turn. It is attached to the pivot, not to the last room in build order. */
export function planTheed(input: Partial<TheedControls> = {}, only?: Piece | Route) {
  const c = resolveTheed(input),
    seed = c.seed;
  const turn = c.turn === -2 ? Math.floor(variation(seed, 0) * 3) - 1 : c.turn;
  const early = c.ascentFirst < 0 ? variation(seed, 1) < 0.5 : Boolean(c.ascentFirst);
  const spur = c.spur < 0 ? variation(seed, 2) < 0.5 : Boolean(c.spur);
  const solo = typeof only === "string";
  const order: Piece[] = solo
    ? [only]
    : [
        "terrace",
        "bridge",
        "compass",
        "gate",
        ...(early ? (["flight", "gallery"] as const) : (["gallery", "flight"] as const)),
        "plaza",
      ];
  const sequence: Route = only && !solo ? only : order.map((kind) => ({ kind, id: kind }));
  if (!sequence.length || sequence.length > 24)
    throw RangeError("Expected between 1 and 24 stations");
  const seen = new Set<string>(["quarter", "basin", "skyline"]);
  const claim = (name: string) => {
    if (!/^[a-z][a-z0-9-]{0,29}$/.test(name) || seen.has(name))
      throw RangeError("Invalid or duplicate station: " + name);
    seen.add(name);
  };
  const pieces: Module[] = [],
    joints: ReturnType<typeof connect>[] = [],
    runs: Run[] = [],
    sockets: Socket[] = [];
  const add = (m: Module, prev?: Socket) => {
    claim(m.id);
    const a = mouth(m.controls, m.id + ".entry", m.entry, false),
      b = mouth(m.controls, m.id + ".exit", m.exit, true);
    if (prev) joints.push(connect(prev, a));
    sockets.push(a, b);
    pieces.push(m);
    if (m.kind === "gallery" || m.kind === "bridge" || m.kind === "flight" || m.kind === "gate") {
      // Run endpoints store the neighbouring rooms' outward frames.
      const run: Run = {
        id: m.id,
        from: a.via,
        to: b.via,
        a: mouth(m.controls, a.via, m.entry, true),
        b: mouth(m.controls, b.via, m.exit, false),
        length: m.length,
        steps: m.steps,
        turn: 0,
        finish: baseFinish,
        door: "none",
        open: true,
      };
      matchPassageEndpoint(mouth(m.controls, a.via, m.entry, true), run);
      matchPassageEndpoint(mouth(m.controls, b.via, m.exit, false), run);
      runs.push(run);
    }
    return b;
  };
  let tail: Socket | undefined;
  let frame = new Jig();
  for (const [i, { kind, id, controls }] of sequence.entries()) {
    const local = controls ? resolveTheed({ ...c, ...controls }) : c;
    if (
      local.harbor !== c.harbor ||
      local.drop !== c.drop ||
      local.district !== c.district ||
      local.lod !== c.lod ||
      local.phase !== c.phase ||
      local.lamps !== c.lamps ||
      local.stone !== c.stone ||
      local.trim !== c.trim ||
      local.roof !== c.roof ||
      local.tile !== c.tile ||
      local.banner !== c.banner ||
      local.pool !== c.pool ||
      local.patina !== c.patina ||
      local.polish !== c.polish
    )
      throw RangeError("Use the route palette, light and LOD");
    const angle =
      local.turn === -2
        ? controls
          ? Math.floor(variation(local.seed, 40 + i) * 3) - 1
          : turn
        : local.turn;
    const side = kind === "compass" && !solo && (local.spur < 0 ? spur : Boolean(local.spur));
    const m = placePiece(kind, local, frame, angle, id, side);
    tail = add(m, tail);
    frame = m.exit;
    if (m.spur) {
      const flank = new Jig(
        m.entry.move(0, 0, m.radius).at,
        m.entry.yaw + (angle < 0 ? 1 : -1) * 2 * OCTANT,
      ).move(0, 0, m.radius);
      const branch = mouth(local, m.id + ".side", flank, true);
      sockets.push(branch);
      add(placePiece("overlook", local, flank, 0, only ? m.id + "-spur" : "overlook"), branch);
    }
  }
  const attachments = sockets.map((s) => passageAttachment("quarter", "joint." + s.via, s));
  return {
    c,
    coast: !solo && !!c.harbor,
    pieces,
    joints,
    runs,
    sockets,
    attachments,
    turn,
    early,
    spur: pieces.some((m) => m.spur),
  };
}
export type TheedPlan = ReturnType<typeof planTheed>;
