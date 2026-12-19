import type { Draft, Finish, V } from "@scenurgy/buildings-pack/houses/draft";
import { stairStations, planSection, type Section } from "./section";

/** @param d - Worker-owned drawing.
 * @param id - Stable prefix for a single entrance.
 * @param p - Measured space and occupancy rules.
 * @param at - Maps local metres to an axis-aligned section facing either street.
 * @returns Nothing. Rooms, finish strips and structural contacts share a single layout. */
export function installSection(
  d: Draft,
  id: string,
  p: Section,
  at: (x: number, y: number, z: number) => V,
) {
  const stock = planSection(p);
  fitFlights(d, id, p, at);
  for (const m of stock) {
    const parent = id + "." + m.owner,
      part = id + "." + m.id;
    const center = at(...m.center);
    if (!d.groups.has(parent)) {
      const type = m.owner.endsWith(".hall")
        ? "Stairwell"
        : m.owner.endsWith(".flat")
          ? "Apartment"
          : m.owner.endsWith(".shop")
            ? "GroundFloorGrocery"
            : "OfficeSuite";
      d.group(parent, type, center, "building");
    }
    const partition = m.type === "Partition" || m.type === "DoorLintel";
    const finish: Finish = partition ? "worn" : m.type === "Handrail" ? "rail" : "stone";
    d.box(part, m.type, finish, center, m.size, { parent, solid: true });
    if (m.type === "DoorLintel" && d.level < (p.publicHall ? 1 : 2)) {
      // A jamb pair and a head sleeve follow the opening axis. The head
      // itself spans the full thickness so no trim hangs over the clear route.
      const [x, y, z] = center,
        [w, h, t] = m.size,
        alongZ = w < t,
        low = y - h / 2;
      for (const sign of [-1, 1]) {
        d.box(
          part + (sign < 0 ? ".j1" : ".j2"),
          "DoorJamb",
          "wood",
          [
            x + (alongZ ? 0 : (sign * (w - 0.065)) / 2),
            low - 1.04,
            z + (alongZ ? (sign * (t - 0.065)) / 2 : 0),
          ],
          alongZ ? [w + 0.048, 2.08, 0.065] : [0.065, 2.08, t + 0.048],
          { parent: part, solid: true },
        );
      }
      d.box(
        part + ".trim",
        "DoorJamb",
        "wood",
        [x, low + 0.036, z],
        [w + 0.048, 0.072, t + 0.048],
        { parent: part },
      );
    }
    // A paint dado and a timber skirting wrap both sides of each partition.
    // They terminate at the actual door returns. The thin coatings do not
    // change the structural contact plane or the rise of the stairs.
    if (m.type !== "Partition" || d.level === 2 || m.id.endsWith(".divider")) continue;
    // At Mid only the continuous lobby dado survives. All openings and
    // walls remain measured stock even after small trim has been culled.
    const arcade = p.publicHall && (m.id.endsWith(".entry") || m.id.includes("Front"));
    if (p.publicHall && d.level && !arcade) continue;
    const [x, y, z] = center,
      [w, h, t] = m.size;
    const side = w < t,
      base = y - h / 2;
    if (Math.max(w, t) < 0.2) continue;
    for (const sign of [-1, 1]) {
      const suffix = sign < 0 ? ".a" : ".b";
      const publicSide =
        arcade ||
        m.owner.endsWith(".hall") ||
        (m.id.includes(".entry.") && (x - at(0, 0, 0)[0]) * sign < 0);
      const colour = publicSide ? "panel" : "wood";
      const height = publicSide ? 1.06 : 0.095;
      d.box(
        part + suffix + ".base",
        "Skirting",
        colour,
        [
          x + (side ? (sign * (w + 0.014)) / 2 : 0),
          base + height / 2,
          z + (side ? 0 : (sign * (t + 0.014)) / 2),
        ],
        side ? [0.014, height, t] : [w, height, 0.014],
        { parent: part },
      );
      if (!d.level && height > 1)
        d.box(
          part + suffix + ".cap",
          "Skirting",
          "wood",
          [
            x + (side ? (sign * (w + 0.025)) / 2 : 0),
            base + height + 0.02,
            z + (side ? 0 : (sign * (t + 0.025)) / 2),
          ],
          side ? [0.025, 0.04, t] : [w, 0.04, 0.025],
          { parent: part },
        );
    }
  }
}

/** @param d - Current schedule. @param id - Stable section path.
 * @param p - Measured stair module. @param at - Inward chart in asset metres.
 * @returns Nothing. Fit a continuous concrete waist and anchored handrail to each flight. */
function fitFlights(d: Draft, id: string, p: Section, at: (x: number, y: number, z: number) => V) {
  const { steps: n, run, start } = stairStations(Math.max(p.rise, p.groundRise ?? p.rise), p.depth);
  for (let f = 0; f < p.floors - 1; f++) {
    const parent = id + ".f" + String(f + 1) + ".hall";
    const first = p.groundRise ?? p.rise;
    const rise = f === 0 ? first : p.rise,
      base = f === 0 ? 0 : first + (f - 1) * p.rise;
    for (const hand of [-1, 1]) {
      const x = (hand * p.core) / 4,
        y = base + (hand > 0 ? rise / 2 : 0);
      const key = parent + (hand > 0 ? ".return" : ".out");
      // The line through the nosings falls one riser below each leading
      // edge. The waist top meets the treads at their rear bottom corners.
      const point = (u: number, offset: number, across = x) =>
        at(across, y + (u * rise) / 2 + offset, start + run * (hand < 0 ? u : 1 - u));
      const drop = 0.075 * Math.hypot(1, rise / (2 * run));
      d.beam(
        key + ".waist",
        "FloorSlab",
        "stone",
        point(0, -drop),
        point(1, -drop),
        0.15,
        p.core / 2 - 0.09,
        { parent },
      );
      if (d.level === 2) continue;
      const railX = hand * (p.core / 2 - 0.15);
      d.beam(
        key + ".rail",
        "Handrail",
        "wood",
        point(0, 0.94, railX),
        point(1, 0.94, railX),
        0.068,
        0.065,
        { parent },
      );
      for (const k of [0, 1, 2]) {
        const u = (0.5 + (k * (n - 1)) / 2) / n;
        d.beam(
          key + ".mount" + String(k),
          "Handrail",
          "rail",
          point(u, 0.925, railX),
          point(u, 0.925, hand * (p.core / 2 - 0.06)),
          0.04,
          0.04,
          { parent },
        );
      }
    }
  }
}
