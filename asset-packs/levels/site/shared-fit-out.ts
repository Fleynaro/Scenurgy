import type {
  SiteFittedDeck,
  SiteCoreCut,
  SiteDeckStack,
  SiteSharedFitOut,
} from "@scenurgy/settlement-pack/fit-out";
import { slabPort } from "./fit-out";
import { bands, flights, requireRisers, projectFlights } from "./stack-fit-out";
import { lining } from "./plan";
import { project } from "./project";
import { readShared } from "./read-shared";
import { Skin } from "../shell/surface";
import { opening, gate } from "../shell/opening";
import { gateSchedule, unitName, unitPort, verifyGates, type CellGate } from "./private-doors";
export type { CellGate } from "./private-doors";
import { cell, type Socket } from "../plan/spatial";
import { matchPassageEndpoint } from "../plan/connection";

/** @param h - Host-owned floorplates and bearing stations. @param cut -
 * Exact accepted aperture, absent for the original request.
 * @returns A legal vertical section, without allocating a single triangle.
 * Both aisles must allow a turn clear of the trim at the room entrances.
 * The opposite bank cannot touch the well, even at glazing stations. */
function seat(h: SiteDeckStack, cut?: SiteCoreCut) {
  slabPort(h);
  const [L, R] = h.banks;
  if (
    !Object.is(h.ownership, "host-decks") ||
    h.surfaces.length !== h.storeys.length ||
    h.surfaces[0] !== h.approach[0]?.[0] ||
    new Set(h.surfaces).size !== h.storeys.length ||
    h.stations.length > 5 ||
    !(L <= -1.9 && R >= 1.9 && L >= -h.halfWidth + 3 && R <= h.halfWidth - 3)
  )
    throw RangeError("No paired cell banks");
  const stops = [...h.stations, h.halfDepth];
  if (stops.some((z, i) => !Number.isFinite(z) || z - (stops[i - 1] ?? -h.halfDepth) < 3))
    throw RangeError("No backed partition");
  if (
    h.seat &&
    (h.seat.insetM !== 0.29 ||
      h.seat.ends.length !== h.storeys.length ||
      h.seat.ends.some((end) => !(end >= h.halfDepth && end <= h.halfDepth + 2)))
  )
    throw RangeError("Inconsistent landing grant");
  for (const band of bands(h, h.seat?.count)) {
    const x0 = band.axis - band.span / 2,
      x1 = band.axis + band.span / 2;
    if (x0 - L < 1.8 || R - x1 < 1.8) continue;
    const match = h.wells.find(([a, b]) => Math.abs(a - x0) + Math.abs(b - x1) < 1e-8);
    if (!match) continue;
    // Preserve the exact granted X coordinates. Reconstructing them from
    // a centre and half width can miss the strict host edge by one ULP.
    const aperture: SiteCoreCut = [match[0], match[1], -band.halfRun, band.halfRun];
    if (!cut || (Object.is(cut.length, 4) && aperture.every((n, i) => n === cut[i])))
      return { band, aperture };
  }
  throw RangeError("No matching opening");
}

/** The host cuts an exact well and retains every deck and soffit. Levels
 * owns only joining surfaces, circulation walls and unit partitions.
 * Its sockets run from one real shared landing to the next, not from a
 * second set of floors that happens to overlap the host's solid slab. */
export const commonAccess: SiteSharedFitOut = {
  contract: "deck-stack/v1",
  provider: "levels:commonAccess",
  version: "1.0.0",
  reserve(h) {
    return seat(h).aperture;
  },
  build(frame, h, cut, style, seed) {
    const { band } = seat(h, cut);
    const { span, head, axis, halfRun: d } = band;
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
    const links = flights(band, h.storeys, finish),
      lod = frame.fine ? 1 : 2;
    const stops = [-h.halfDepth, ...h.stations, h.halfDepth];
    for (const [i, [y, clear]] of h.storeys.entries()) {
      const skin = new Skin("common.f" + String(i), finish, lod, seed);
      // Stop each enclosing wall at the host's soffit. The slab cutter
      // supplies its own reveal between this soffit and the next floor.
      for (const [j, x] of [cut[0], cut[1]].entries())
        skin.quad(
          "flank" + String(j),
          "wall",
          [x, y, -d],
          [x, y, d],
          [x, y + clear, d],
          [x, y + clear, -d],
          true,
        );
      for (const sign of [-1, 1]) {
        const front = sign === 1,
          link = front ? links[i] : links[i - 1];
        const z = sign * d;
        const x = axis + (sign * span) / 2,
          X = axis - (sign * span) / 2;
        if (!link) {
          // At ground there is no flight in from below. At the very top
          // there is no flight out. Never leave either well end unguarded.
          skin.quad(
            "cap" + (front ? "Front" : "Rear"),
            "wall",
            [x, y, z],
            [X, y, z],
            [X, y + clear, z],
            [x, y + clear, z],
            true,
          );
          continue;
        }
        const landing: Socket = {
          via: link.id,
          yaw: (-sign * Math.PI) / 2,
          width: span - 0.58,
          height: head,
          at: [axis, y, z],
          profile: "square",
        };
        if (matchPassageEndpoint(landing, link) !== (front ? 0 : 1))
          throw RangeError("Unpaired landing");
        // The jamb is seen from the landing, looking in towards the ramp.
        opening(skin, landing, [X, y, z], [x, y, z], clear);
      }
      for (const [bank, x] of h.banks.entries()) {
        const sign = Math.sign(x),
          end = sign * h.halfWidth;
        for (let j = 0; j < stops.length - 1; j++) {
          const a = stops[j],
            b = stops[j + 1];
          if (a === undefined || b === undefined) throw RangeError("Missing room extent");
          const id = "b" + String(bank) + "u" + String(j),
            z = (a + b) / 2;
          const port = unitPort(x, y, z, head, id, style);
          const unit = cell(
            [(x + end) / 2, y, z],
            { id, shape: "box", width: Math.abs(end - x), depth: b - a, height: clear, finish },
            [port],
          );
          if (!unit) throw RangeError("Unseated cell");
          opening(skin, port, [x, y, sign < 0 ? a : b], [x, y, sign < 0 ? b : a], unit.height);
          // The cell on the +Z side owns the shared cross partition.
          if (j)
            skin.quad(
              id + ".divider",
              "wall",
              [x, y, a],
              [end, y, a],
              [end, y + clear, a],
              [x, y + clear, a],
              true,
            );
        }
      }
      project(frame, skin);
    }
    projectFlights(frame, links, seed);
  },
  verify(h, cut, mesh) {
    return readShared(h, seat(h, cut).band, mesh);
  },
};

/** The local address is independent of the well's handedness, global
 * heading and detail level. One-based floors ascend from the street,
 * banks use signed host-local X, and units count from the rear toward
 * the entrance. The top and gate are the original slots, not new faces. */
export const privateCells: SiteFittedDeck = {
  ...commonAccess,
  version: "1.1.0",
  locate(h, address) {
    const key = /^([1-9])\.(left|right)\.([1-9])$/u.exec(address);
    if (!key) return;
    const i = Number(key[1]) - 1,
      bank = key[2] === "left" ? 0 : 1,
      j = Number(key[3]) - 1;
    const stops = [-h.halfDepth, ...h.stations, h.halfDepth];
    const from = stops[j],
      to = stops[j + 1],
      surface = h.surfaces[i],
      storey = h.storeys[i];
    if (from === undefined || to === undefined || !surface || !storey) return;
    const x = h.banks[bank],
      end = (bank ? 1 : -1) * h.halfWidth;
    return {
      family: "private.deck",
      surface,
      region: [Math.min(x, end), from, Math.max(x, end), to],
      elevation: storey[0],
      along: "x",
      gate: {
        slot:
          "common.f" + String(i) + ".socket.b" + String(bank) + "u" + String(j) + ".transom.wall",
        rise: seat(h).band.head,
        edge: bank ? "min" : "max",
      },
    };
  },
};

/** @param count - Uniform riser count for each occupied plate pair.
 * @returns An independent common-core provider. The plate owner grants
 * actual SDK landing faces; Levels closes just the first tread's footprint
 * in the ground finish and supplies the remaining steps through the void. */
export function steppedCells(count = 18): SiteFittedDeck {
  // Share the empty-shell supplier's range and count validation, but
  // the host agreement here is strictly a retained deck, never a shell.
  requireRisers(count);
  const valid = (h: SiteDeckStack) => h.seat?.count === count && h.seat.insetM === 0.29;
  return {
    ...privateCells,
    provider: "levels:stepCells",
    version: "1.0.0",
    stepSeat: Object.freeze({ count, insetM: 0.29 }),
    locate(h, address) {
      return valid(h) ? privateCells.locate(h, address) : undefined;
    },
    reserve(h) {
      if (!valid(h)) throw RangeError("Missing native stair panels");
      return commonAccess.reserve(h);
    },
    build(frame, h, cut, style, seed) {
      if (!valid(h)) throw RangeError("Changed landing grant");
      commonAccess.build(frame, h, cut, style, seed);
    },
    verify(h, cut, mesh) {
      return valid(h) && commonAccess.verify(h, cut, mesh);
    },
  };
}

/** @param entries - Explicit, static private-door requirements. Empty
 * selects the stricter panel verification without adding a single gate.
 * @param count - Actual risers per storey.
 * @returns Opt-in, installation-bound schedule. The same host keeps all
 * of its floors and private cells. A shut room is not advertised to any
 * independent furnishing that requires a clear service aisle. */
export function gatedCells(entries: readonly CellGate[], count = 18): SiteFittedDeck {
  const parent = steppedCells(count);
  const { selected, pin } = gateSchedule(entries);
  const ready = (h: SiteDeckStack) =>
    [...selected.keys()].every((name) => !!parent.locate(h, name));
  return {
    ...parent,
    provider: "levels:gatedCells",
    nativeSlotPin: pin,
    locate(h, address) {
      return selected.get(address)?.open === false ? undefined : parent.locate(h, address);
    },
    reserve(h) {
      if (!ready(h)) throw RangeError("Missing private door");
      return parent.reserve(h);
    },
    build(frame, h, cut, style, seed) {
      parent.build(frame, h, cut, style, seed);
      const { head } = seat(h, cut).band;
      const finish = lining(style, seed);
      for (const [i, [y]] of h.storeys.entries()) {
        for (const [bank, x] of h.banks.entries()) {
          for (let j = 0; j <= h.stations.length; j++) {
            const setting = selected.get(unitName(i, bank, j));
            if (!setting) continue;
            const z = ((h.stations[j - 1] ?? -h.halfDepth) + (h.stations[j] ?? h.halfDepth)) / 2;
            const id = "b" + String(bank) + "u" + String(j);
            const skin = new Skin(
              "common.f" + String(i) + ".socket." + id,
              finish,
              frame.fine ? 1 : 2,
              seed,
            );
            gate(skin, unitPort(x, y, z, head, id, style), setting.door, setting.open, true);
            project(frame, skin);
          }
        }
      }
    },
    verify(h, cut, mesh, style) {
      if (!style || h.seat?.count !== count || h.seat.insetM !== 0.29 || !ready(h)) return false;
      const { band } = seat(h, cut);
      return (
        readShared(h, band, mesh, selected) && verifyGates(h, band.head, selected, style, mesh)
      );
    },
  };
}
