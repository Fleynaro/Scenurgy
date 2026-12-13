import { freezeData } from "@scenurgy/contracts";
import { meshLimits } from "@scenurgy/generation/routes/mesh";
import { planLevel } from "../plan/search";
import type { LevelIntent } from "../plan/spec";
import { cell, conflict, slab, slices, type Socket } from "../plan/spatial";
import { matchPassageEndpoint } from "../plan/connection";
import { nativeStorey, stairCount } from "./plan";

/** Reserve enough length for the actual resident risers rather than the
 * sparser stair accepted by standalone Levels. This is *not* a demand to
 * quantize the steps to the external, level transfer's half-mm grid. */
export const residentFlight = Object.freeze({
  rise: nativeStorey,
  count: stairCount,
  minimumRun: stairCount * 0.28,
});

export interface RaisedTerminal {
  /** Existing dead end reached from below by an independent named flight. */
  readonly room: string;
  /** New passage identity, distinct from every internal room and run. */
  readonly via: string;
  readonly axis: "x" | "z";
  readonly direction: -1 | 1;
  /** Clear rectangular opening, in metres. */
  readonly width: number;
  readonly height: number;
}

// Half-mm decimal ticks alone are insufficient: 4.001 m loses exactness
// on Float32 upload. A representable dyadic rational times 2,000 =
// 2^4 * 125 can be an integer only on a sixteenth-of-a-metre grid.
// Check both operations instead of trying to round a delivered floor.
function exact(m: number) {
  return Math.fround(m) === m && Number.isSafeInteger(m * meshLimits.ticksPerMetre);
}

/** Plan a native, optional *candidate*, not a new exterior grant in World.
 * The ordinary plan remains closed. Only the detached returned chamber
 * has the new opening. Keep the closed version until the other provider
 * has proved its mate and both final streams clear the entire transfer.
 *
 * @param request - Ordinary level intent. The wall must be on an actual
 * rectangular landing reached by a straight, open resident flight.
 * @param gate - The requested name, exit normal and clear dimensions;
 * no caller-supplied position or assertion of walkability.
 * @param seed - Immutable variation address for modules.
 * @param budget - The ordinary placement allowance, spent once.
 * @returns A closed fitted plan and its substitutable landing. Exactness
 * is a prerequisite, not evidence about furniture, trim or a receiving
 * body. A caller must still measure the final draw and contact triangles. */
export function planRaisedTerminal(
  request: LevelIntent,
  gate: RaisedTerminal,
  seed = 0,
  budget = 1536,
) {
  const { room, via, axis, direction, width, height } = gate;
  if (
    typeof via !== "string" ||
    typeof room !== "string" ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,23}$/u.test(via) ||
    /[\r\n]/u.test(via) ||
    !["x", "z"].includes(axis) ||
    ![1, -1].includes(direction) ||
    !Number.isFinite(width) ||
    !(width >= 2 && width <= 9 && height >= 2.3 && height <= 7 && exact(width / 2) && exact(height))
  )
    throw RangeError("Invalid external aperture");
  const source = planLevel(request, seed, budget);
  const terminal = source.rooms.find((c) => c.id === room),
    incoming = terminal?.ports[0];
  if (
    !terminal ||
    terminal.shape !== "box" ||
    terminal.ports.length !== 1 ||
    !incoming ||
    source.rooms.some((c) => c.id === via) ||
    source.links.some((r) => r.id === via)
  )
    throw RangeError("Expected a fresh opening on a rectangular dead end");
  const run = source.links.find((r) => r.id === incoming.via);
  if (
    !run ||
    run.to !== room ||
    matchPassageEndpoint(incoming, run) !== 1 ||
    !run.steps ||
    run.turn !== 0 ||
    (!run.open && run.door !== "none") ||
    run.b.at[1] !== terminal.at[1] ||
    run.b.at[1] - run.a.at[1] !== nativeStorey ||
    run.length < residentFlight.minimumRun
  )
    throw RangeError("Missing full resident flight");

  // A cardinal normal also has an exact zero component. Evaluating
  // cos(π/2) would introduce an off-grid residue at the origin.
  const [x, y, z] = terminal.at;
  const socket: Socket = {
    via,
    width,
    height,
    profile: "square",
    yaw: axis === "x" ? (direction === 1 ? 0 : Math.PI) : (direction * Math.PI) / 2,
    at:
      axis === "x"
        ? [x + (direction * terminal.width) / 2, y, z]
        : [x, y, z + (direction * terminal.depth) / 2],
  };
  if (
    !terminal.at.every(exact) ||
    !terminal.outline.every((p) => p.every(exact)) ||
    !socket.at.every(exact)
  )
    throw RangeError("Off-grid landing fan");
  const opened = cell(terminal.at, terminal, [incoming, socket]);
  if (
    !opened ||
    opened.outline.length !== terminal.outline.length ||
    opened.outline.some(
      ([a, b], i) => a !== terminal.outline[i]?.[0] || b !== terminal.outline[i]?.[1],
    )
  )
    throw RangeError("Occupied or clipped landing edge");

  // The ordinary fitter used its standalone station count. Re-check the
  // placed volumes at the native count: even a straight flight can cross
  // another module above or below it. Never shorten or tilt a top plate.
  const flight = { ...run, steps: stairCount };
  const occupied = [
    ...source.rooms.map(slab),
    ...source.links.filter((r) => r !== run).flatMap(slices),
  ];
  if (slices(flight).some((piece) => occupied.some((other) => conflict(piece, other))))
    throw RangeError("Resident flight clearance");
  const sealed = { ...source, links: source.links.map((r) => (r === run ? flight : r)) };
  return freezeData({ sealed, opened, socket });
}
