import type { SiteStackFitOut, SiteOpenStack } from "@scenurgy/settlement-pack/fit-out";
import { sitePedestrian } from "@scenurgy/settlement-pack";
import type { SiteStockFrame, SiteStyle } from "@scenurgy/settlement-pack";
import type { Vec3 } from "@scenurgy/contracts";
import { partitions, slabPort } from "./fit-out";
import { fraction } from "../plan/search";
import { chamber } from "../shell/room";
import { corridor } from "../shell/corridor";
import { Skin } from "../shell/surface";
import { cell, conflict, epsilon, slices, type Socket, type Run, type Cell } from "../plan/spatial";
import { matchPassageEndpoint } from "../plan/connection";
import { lining } from "./plan";
import { project } from "./project";
import { readStack } from "./read-stack";

/** A well is a permission to remove material, not a staircase. This provider
 * keeps a clear skirt beside the glazing and a central aisle at the opposite
 * side. Choose the well independently of tier and decoration. */
export interface Slot {
  readonly side: number;
  readonly inner: number;
  readonly outer: number;
  readonly axis: number;
  readonly span: number;
  readonly halfRun: number;
  readonly head: number;
  /** Absent means the historical continuous link geometry. */
  readonly steps?: number;
}

/** @param h - Host-owned entrance and empty vertical volumes.
 * @param steps - Optional fixed count of real risers per floor.
 * @returns Geometrically possible *bands*, before any meshes are made.
 * The actual Site controller samples two half-steps and lifts the lower
 * spherical cap by r(sec(theta)-1). Reserve that extra lift at each ramp
 * break. Using the bare maxGrade would fail both flat-to-ramp transitions. */
export function bands(h: Omit<SiteOpenStack, "ownership">, steps?: number): Slot[] {
  const { storeys, wells, halfWidth: X, halfDepth: Z } = h;
  if (
    storeys.length < 2 ||
    storeys.length > 8 ||
    wells.length < 1 ||
    wells.length > 8 ||
    storeys[0]?.[0] !== h.entry.pose.position[1] ||
    storeys[0][1] !== h.height
  )
    throw RangeError("Unbound storey schedule");
  let longest = 0,
    head = 2.38;
  for (const [i, [y, clear]] of storeys.entries()) {
    if (!Number.isFinite(y + clear) || clear < 2.62 || clear > 6)
      throw RangeError("Unusable internal height");
    const next = storeys[i + 1];
    if (next) {
      const rise = next[0] - y;
      if (rise < clear + 0.06 || rise > clear + 0.62) throw RangeError("No inter-storey bearing");
      longest = Math.max(longest, rise);
    }
    head = Math.min(head, clear - 0.25);
  }
  const { stepMetres, maxGrade, radius, skinMetres } = sitePedestrian;
  const grade = Math.min(maxGrade, 0.265);
  const lift = radius * (Math.hypot(grade, 1) - 1);
  if (lift >= skinMetres || lift + (grade * stepMetres) / 2 >= (maxGrade * stepMetres) / 2)
    throw RangeError("Insufficient cap clearance");
  // Discrete contacts need a different lease, not a relaxed grade.
  // Keep 2R+G close to a normal stride, with a floor on G so the next
  // nosing cannot enter the capsule at its 3 mm planted inset.
  if (steps && (steps < 2 || steps > 32 || longest / steps > 0.2 || !Number.isInteger(steps)))
    throw RangeError("Unsupported stair count");
  const halfRun = steps
    ? (steps * Math.max(0.32, Math.min(0.37, 0.67 - (2 * longest) / steps))) / 2
    : longest / (2 * grade);
  if (Z - halfRun < 2.04) throw RangeError("No level receiving landing");
  const choices: Slot[] = [];
  for (const [lo, hi] of wells) {
    const inner = Math.min(Math.abs(lo), Math.abs(hi)),
      outer = Math.max(Math.abs(lo), Math.abs(hi));
    if (
      !Number.isFinite(lo + hi) ||
      lo >= hi ||
      lo * hi <= 0 ||
      X - outer < 1.44 ||
      inner < 2.25 ||
      hi - lo < 2 ||
      hi - lo > 4
    )
      continue;
    choices.push({
      ...(steps && { steps }),
      inner,
      outer,
      axis: (lo + hi) / 2,
      side: Math.sign(lo),
      span: hi - lo,
      halfRun,
      head,
    });
  }
  return choices;
}

const bearing = Math.PI / 2;

/** @param frame - Reused stock address, no additional lot or pose.
 * @param h - Authoritative host section. @param well - One feasible band.
 * @param entry - Normalized SDK socket. @param style - The resolved local axes.
 * @param seed - Stable subseed for module-level surface choices.
 * Each tier is authored as the complement of the same continuous opening.
 * The two landings are level panels, never a solid slab drawn through a link. */
function fit(
  frame: SiteStockFrame,
  h: SiteOpenStack,
  well: Slot,
  entry: Socket,
  style: SiteStyle,
  seed: number,
) {
  const { side, inner: a, outer: b, axis, span, halfRun: d, head } = well,
    { halfWidth: X, halfDepth: Z, storeys } = h;
  const finish = {
    ...lining(style, seed),
    windows: 0,
    passageWindows: 0,
    trim: 0.065,
    courses: 0,
    dado: 0,
    overhead: 0,
    lamps: 1,
  };
  const lod = frame.fine ? 1 : 2;
  const links = flights(well, storeys, finish);
  const skin = (prefix: string) => new Skin(prefix, finish, lod, seed);
  const top = storeys.at(-1);
  if (!top) throw RangeError("Missing bearing");
  const roof = top[0] + top[1];
  const shaft = skin("well");
  for (const [i, x] of [side * a, side * b].entries()) {
    shaft.quad(
      "flank" + String(i),
      "wall",
      [x, entry.at[1], -d],
      [x, entry.at[1], d],
      [x, roof, d],
      [x, roof, -d],
      true,
    );
  }
  // This lid closes only the empty well, not the floor-to-floor passage.
  shaft.quad(
    "lid",
    "wall",
    [side * a, roof, -d],
    [side * b, roof, -d],
    [side * b, roof, d],
    [side * a, roof, d],
    true,
  );
  for (const [i, [y, height]] of storeys.entries()) {
    const name = (key: string) => (i ? "f" + String(i) + "." + key : key);
    const room = (
      id: string,
      x: number,
      z: number,
      w: number,
      l: number,
      ports: Socket[],
      owns: Parameters<typeof chamber>[2],
    ): Cell => {
      const module = cell(
        [x, y, z],
        { id, shape: "box", width: w, depth: l, height, finish },
        ports,
      );
      if (!module) throw RangeError("No room for well or landing");
      const part = skin("cell." + id);
      chamber(part, module, owns);
      // The room's real floor fans are the upper and lower stance.
      // Mark those contacts without adding a coplanar landing or ramp.
      const count = well.steps;
      const name =
        count && i && id === "in" + String(i)
          ? "stride." + String(i - 1) + ".tread." + String(count)
          : count && i + 1 < storeys.length && id === "out" + String(i)
            ? "stride." + String(i) + ".origin"
            : undefined;
      project(
        frame,
        part,
        name ? (slot) => (slot === "cell." + id + ".floor.deck" ? { name } : undefined) : undefined,
      );
      return module;
    };
    const edge = (sign: number) => (p: Vec3, q: Vec3) =>
      Math.abs(p[2] - sign * d) < epsilon && Math.abs(q[2] - sign * d) < epsilon;
    const cross: Socket = {
      via: "room",
      profile: style.period > 0.55 ? "square" : "arch",
      width: 1.92,
      height: head,
      at: [-side * a, y, 0],
      yaw: side > 0 ? Math.PI : 0,
    };
    const ends: Socket[] = [];
    for (const sign of [1, -1]) {
      const front = sign === 1,
        link = front ? links[i] : links[i - 1];
      const z = (sign * (Z + d)) / 2;
      const corePort: Socket = {
        via: front ? "front" : "rear",
        profile: "square",
        width: 2.05,
        height: head,
        yaw: sign * bearing,
        at: [0, y, sign * d],
      };
      ends.push(corePort);
      const portals = [{ ...corePort, yaw: -corePort.yaw }];
      if (front && !i) portals.push(entry);
      room(name(front ? "front" : "rear"), 0, z, 2 * a, Z - d, portals, () => false);
      const id = (front ? "out" : "in") + String(i);
      const sockets: Socket[] = link
        ? [
            {
              via: link.id,
              profile: "square",
              width: span - 0.58,
              height: head,
              at: [axis, y, sign * d],
              yaw: -sign * bearing,
            },
          ]
        : [];
      const landing = room(id, axis, z, span, Z - d, sockets, edge(sign));
      if (link) {
        const actual = landing.ports[0];
        if (
          !actual ||
          matchPassageEndpoint(actual, link) !== (front ? 0 : 1) ||
          (front ? link.from : link.to) !== id
        )
          throw RangeError("Unpaired landing");
      }
      const upper = storeys[i + 1];
      if (upper)
        shaft.quad(
          name(front ? "fore" : "aft"),
          "wall",
          [side * a, y + height, sign * d],
          [side * b, y + height, sign * d],
          [side * b, upper[0], sign * d],
          [side * a, upper[0], sign * d],
          true,
        );
    }
    // The core owns the wing partition. Leave its other longitudinal edge
    // to the riser wall; the shell already owns the outermost four faces.
    room(
      name("core"),
      0,
      0,
      2 * a,
      2 * d,
      [...ends, cross],
      (p, q) => Math.abs(p[0] - side * a) > epsilon || Math.abs(q[0] - side * a) > epsilon,
    );
    room(
      name("wing"),
      (-side * (X + a)) / 2,
      0,
      X - a,
      2 * Z,
      [{ ...cross, yaw: side > 0 ? 0 : Math.PI }],
      () => false,
    );
    room(name("aisle"), (side * (X + b)) / 2, 0, X - b, 2 * Z, [], () => false);
  }
  project(frame, shaft);
  projectFlights(frame, links, seed);
}

/** @param frame - One native receiving stock owner. @param links - Already
 * fitted vertical runs, in ascending plate order. @param seed - Finish seed.
 * This is the same indexed detail and slot policy for an empty shell or
 * a building that owns each deck and lends its end patches. */
export function projectFlights(frame: SiteStockFrame, links: readonly Run[], seed: number) {
  const lod = frame.fine ? 1 : 2;
  for (const [i, link] of links.entries()) {
    const part = new Skin("link." + link.id, link.finish, lod, seed);
    corridor(part, link, true);
    project(
      frame,
      part,
      link.steps
        ? (slot) => {
            // These are the same structural, visible surfaces made by corridor,
            // not painted navigation labels on a second floor stream.
            const match = /^link\.rise\d+\.bay\.(\d+)\.(tread|riser)\.(deck|rib)$/u.exec(slot);
            if (!match) return;
            // These two edges share a concave corner. In a windowless
            // shaft the projected landing must still be readable looking
            // down, where only the horizontal surfaces can be seen.
            return {
              name: "stride." + String(i) + "." + String(match[2]) + "." + String(match[1]),
              recessed: match[2] === "tread" ? 2 : 1,
            };
          }
        : undefined,
    );
  }
}

/** Native continuous links, not decorative treads on a hidden ramp. */
export const vertical: SiteStackFitOut = {
  contract: "open-stack/v1",
  provider: "levels:vertical",
  version: "1.0.0",
  interior: partitions.interior,
  build(frame, h, style, seed) {
    const entry = slabPort(h),
      options = bands(h);
    const band = options[Math.floor(fraction(seed, "well.side") * options.length)];
    if (!band) throw RangeError("No compatible well");
    fit(frame, h, band, entry, style, seed);
  },
  verify(h, mesh) {
    slabPort(h);
    return readStack(h, bands(h), mesh);
  },
};

/** @param count - Panel count supported by the native corridor and
 * resident. A separate aggregate check applies to all the placed flights. */
export function requireRisers(count: number) {
  if (!Number.isSafeInteger(count) || count < 17 || count > 24)
    throw RangeError("Unsupported stair count");
}

/** @param count - Exact steps per storey, also debited against the
 * shared resident's maximum of 64 steps. The count enters the wire pin.
 * @returns A separate provider over the same native floor slots.
 * Existing open stacks continue to supply inclines. */
export function stepped(count = 18): SiteStackFitOut {
  requireRisers(count);
  return {
    ...vertical,
    provider: "levels:steps",
    version: "1.0.0",
    stepsPerStorey: count,
    build(frame, h, style, seed) {
      const options = bands(h, count);
      const band = options[Math.floor(fraction(seed, "well.side") * options.length)];
      if (!band) throw RangeError("No compatible stair well");
      fit(frame, h, band, slabPort(h), style, seed);
    },
    verify(h, mesh) {
      slabPort(h);
      return readStack(h, bands(h, count), mesh);
    },
  };
}

/** @param well - One admitted longitudinal clear strip.
 * @param storeys - Walking datums and soffits from the host.
 * @param finish - Low-level panels for all connecting sweeps.
 * @returns Real, collision-checked native links. Neither the deck owner
 * nor the number of rooms affects this geometric operation. */
export function flights(well: Slot, storeys: SiteOpenStack["storeys"], finish: Run["finish"]) {
  const { axis, span, halfRun: d, head } = well;
  const links: Run[] = [];
  for (const [i, [y]] of storeys.entries()) {
    const next = storeys[i + 1];
    if (!next) continue;
    const id = "rise" + String(i);
    const start: Socket = {
      via: id,
      width: span - 0.58,
      height: head,
      profile: "square",
      yaw: -bearing,
      at: [axis, y, d],
    };
    const end: Socket = { ...start, yaw: bearing, at: [axis, next[0], -d] };
    const leg: Run = {
      id,
      from: "out" + String(i),
      to: "in" + String(i + 1),
      a: start,
      b: end,
      length: 2 * d,
      turn: 0,
      steps: well.steps ?? 0,
      open: true,
      door: "none",
      finish: { ...finish, bay: 1.76, ...(well.steps && { ribs: 0, trim: 0.04, lamps: 0 }) },
    };
    // Test the actual native swept sections. The shell may supply unequal
    // storey heights; hitting the next flight must refuse the whole fit.
    const previous = links.at(-1);
    if (previous) {
      const prior = slices(previous);
      if (slices(leg).some((section) => prior.some((f) => conflict(section, f))))
        throw RangeError("Vertical runs interfere");
    }
    links.push(leg);
  }
  return links;
}
