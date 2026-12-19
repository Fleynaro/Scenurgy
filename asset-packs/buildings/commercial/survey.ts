import { gymPlan } from "./gym";
import { gymnasium } from "./athletics";
import { marketPlan } from "./passage";
import { tradingHall } from "./market";
import { placeGalleryMotion } from "../houses/gallery-motion";
import { ContractFault } from "@scenurgy/contracts";
import { Draft, type V } from "../houses/draft";
import { edges, type Point } from "../apartments/massing";
import { offset, hull, type Bearing } from "../apartments/slab";
import { facade } from "./facade";
import { crown } from "./roof";
import { floorPlan, interior, slab, deck } from "./interior";
import { towers } from "./massing";
import { connect } from "./links";
import type { Commercial } from "./parameters";

/** Functional labels are attached to occupied and closed shells alike.
 * Recognising use in an observation remains the responsibility of vision.
 * Never infer access or a particular tenant solely from an exterior hit. */
export const wingTypes = {
  office: "OfficeWing",
  bank: "BankBranch",
  mall: "ShoppingCentre",
  shop: "RetailUnit",
  hotel: "HotelWing",
  civic: "AdministrationWing",
  museum: "MuseumWing",
  market: "MarketHall",
  station: "StationHall",
  library: "LibraryWing",
  exhibition: "ExhibitionHall",
  theatre: "TheatreWing",
  laboratory: "LaboratoryWing",
  sports: "SportsHall",
  // The exact purpose stays on the construction recipe. Keep the
  // generic assembly class rather than mutating the legacy manifest.
  clinic: "CommercialWing",
  community: "CommercialWing",
} as const satisfies Record<Commercial["purpose"], string>;

/** @param target - Site draft. @param local - One complete tower before siting.
 * @param x - Translation in metres. The geometry, assembly datums and contacts
 * translate together. Pure translation leaves sheet normals and yaw unchanged. */
function attach(target: Draft, local: Draft, x: number) {
  const shift = ([u, y, z]: V): V => [u + x, y, z];
  placeGalleryMotion(target, local, [x, 0, 0]);
  for (const [id, g] of local.groups)
    target.group(id, g.type, shift(g.position), g.parent, g.windowUse);
  for (const s of local.shapes)
    target.shapes.push(
      x ? { ...s, center: shift(s.center), ...(s.points && { points: s.points.map(shift) }) } : s,
    );
}

/** @param p - Physical and stylistic influences. @param i - Zero-based storey.
 * @returns Extra projection beyond the outside skin, metres. Clerestory courses,
 * sun ledges and alternating technology bands each have their own repetition.
 * These are additive art-direction dimensions. The relief cap keeps opposite
 * eaves within the five metre minimum gap even when all influences are active. */
function relief(p: Commercial, i: number) {
  if (!i) return 0.08;
  const rhythm = i % 2 === 0 ? 1 : 0.42;
  const classical =
    0.21 * p.roman + 0.26 * p.renaissance + 0.31 * p.baroque + 0.18 * p.neoclassical;
  const deep = 0.17 * p.medieval + 0.16 * p.gothic + 0.25 * p.oriental + 0.43 * p.japanese;
  const courses =
    0.19 * p.artNouveau +
    0.23 * p.artDeco +
    0.085 * p.industrial +
    0.22 * p.constructivism +
    0.35 * p.streamline;
  const shade = 0.33 * p.brutalism + 0.06 * p.modern + 0.52 * p.tropical + 0.41 * p.eco;
  const service =
    0.14 * p.highTech + 0.28 * p.scifi + 0.21 * p.parametric * (1 + Math.sin(i * 0.82));
  return Math.min(
    2.25,
    p.ledge + p.terraces * 0.94 + classical + deep * rhythm + courses + shade + service * rhythm,
  );
}

/** @param ring - Directed polygon. @param j - Edge index. @param stops - Partition termini.
 * @returns Wall stations within a tenth of a millimetre of the line. At a corner
 * both edges must exclude the junction. All projections use the same inner skin. */
function contacts(ring: readonly Point[], j: number, stops: readonly Point[]) {
  const a = ring[j] as Point,
    b = ring[(j + 1) % ring.length] as Point;
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    len = Math.hypot(dx, dz);
  return stops.flatMap(([x, z]) => {
    const u = ((x - a[0]) * dx + (z - a[1]) * dz) / len;
    const n = ((z - a[1]) * dx - (x - a[0]) * dz) / len;
    return Math.abs(n) < 0.0001 && u >= 0 && u <= len ? [u] : [];
  });
}

/** @param p - Complete validated program. @param seed - Derived unsigned variation.
 * @param level - Single requested level. @param cut - Workbench only, last visible
 * floor counted from one, zero for the real building. @param signal - Job fence.
 * @param exterior - Optionally simplify *closed* upper walls to the same
 * aperture-aware facing used at a distance. Keep the street level and dock
 * geometry volumetric, the exact floor plates, and the original design controls.
 * @returns One CPU stock schedule with matching physical and placement evidence.
 * Build the envelope from the same reservations at every level. Only Near emits
 * room bodies and perforated decks. No hidden edit changes the authoritative recipe. */
export function survey(
  p: Commercial,
  seed: number,
  level: number,
  cut = 0,
  signal?: AbortSignal,
  exterior?: "upper-surface/v1",
  interactive = false,
) {
  const gym = gymPlan(p);
  if (gym) return gymnasium(p, seed, level, cut, interactive, gym);
  const plan = marketPlan(p);
  if (plan) return tradingHall(p, seed, level, cut, interactive, plan);
  const surface = exterior !== undefined && !p.interior && level === 1;
  const site = towers(p),
    d = new Draft(level, seed, interactive);
  const entries: { id: string; position: V; yaw: number }[] = [],
    bearings: Bearing[] = [];
  // Charge actual perimeter at a nominal three metres per bay. In particular,
  // a return on a deep civic block can cost more than many narrow upper floors.
  let count = 0,
    area = 0;
  for (const w of site)
    for (const ring of w.rings)
      for (const [a, b] of edges(ring)) count += Math.hypot(a[0] - b[0], a[1] - b[1]) / 3;
  const ceiling = p.interior && !level ? Math.min(cut, p.floors) : 0;
  for (const [k, w] of site.entries()) {
    const local = new Draft(level, seed, interactive),
      records: Bearing[] = [],
      q = w.p;
    local.group(w.id, "CommercialWing", [0, 0, 0], "building");
    local.group(w.id + ".use", wingTypes[p.purpose], [0, 0, 0], w.id);
    for (const [i, ring] of w.rings.entries()) {
      signal?.throwIfAborted();
      if (ceiling && i >= ceiling) break;
      const parent = w.id + ".f" + String(i),
        y = i * q.storeyHeight;
      local.group(parent, "Storey", [0, y, 0], w.id + ".use");
      const plan = floorPlan(q, i, ring, w.core);
      const last = w.rings[i - 1];
      // The union deck covers both the room above and the ceiling below even
      // with simultaneous twist and taper. Convex closure also supports corners.
      const footprint = offset(
        last ? hull([...last, ...ring]) : ring,
        q.wallThickness + relief(q, i),
      );
      slab(local, q, parent, i, footprint, level ? [] : plan.holes, records);
      // Programmable cove lights sit in the deck fascia, below the walking
      // plane. One seed decision per course keeps the lighting coherent around
      // corners. Rebuilding a neighbouring tower cannot shift the sequence.
      const load = q.lighting * (1 - q.abandonment);
      if (
        i &&
        level < 2 &&
        local.random(parent + ".power") < load * Math.max(q.technology, q.scifi)
      ) {
        const rise = y - 0.04,
          section = 0.018 + 0.045 * load;
        for (const [j, [a, b]] of edges(footprint).entries()) {
          local.beam(
            parent + ".strip" + String(j),
            "LightStrip",
            "light",
            [a[0], rise, a[1]],
            [b[0], rise, b[1]],
            section,
            0.092,
            { parent },
          );
        }
      }
      if (i && q.terraces > 0 && level < 2) {
        const eave = offset(footprint, -0.04);
        for (const [j, [a, b]] of edges(eave).entries()) {
          // Fascia-mounted rails must not become a wall across the bridge socket.
          // The edge strip is below walking elevation, including on docking levels.
          local.beam(
            parent + ".edge" + String(j),
            "TerraceFascia",
            q.technology > 0.65 ? "accent" : "panel",
            [a[0], y - deck / 2, a[1]],
            [b[0], y - deck / 2, b[1]],
            0.1 + 0.09 * q.terraces,
            0.14,
            { parent },
          );
        }
      }
      for (const [j, [a, b]] of edges(ring).entries()) {
        area += (a[1] * b[0] - b[1] * a[0]) / 2;
        const street = !i && a[1] === b[1] && a[0] < 0 && b[0] > 0;
        const joins = a[0] === b[0] && a[1] * b[1] < 0 && (a[0] > 0 ? w.right : w.left).has(i);
        if (street)
          entries.push({ id: w.id + ".entry", position: [w.x, 0, a[1] + q.wallThickness], yaw: 0 });
        facade(local, q, {
          parent,
          id: parent + ".e" + String(j),
          a,
          b,
          floor: i,
          count,
          contacts: contacts(ring, j, plan.stops),
          ...(surface && i > 0 && !joins && { surfaceOnly: true as const }),
          ...(street && { entrance: -a[0] }),
          ...(joins && { passage: Math.abs(a[1]) }),
        });
      }
      if (level === 0 && q.interior) interior(local, q, parent, plan);
      if (i === q.floors - 1 && (!ceiling || ceiling > q.floors)) {
        const id = w.id + ".roof";
        local.group(id, "Roof", [0, q.floors * q.storeyHeight, 0], w.id);
        slab(
          local,
          q,
          id,
          q.floors,
          offset(ring, q.wallThickness),
          plan.atrium ? [plan.atrium] : [],
          records,
        );
        crown(local, q, id, ring, plan.atrium);
      }
      if (d.shapes.length + local.shapes.length > 48000)
        throw new ContractFault(
          "BudgetExceeded",
          "/commercial",
          "Detailed construction exceeds the worker stock budget",
        );
    }
    attach(d, local, w.x);
    for (const r of records)
      bearings.push({ ...r, center: [r.center[0] + w.x, r.center[1], r.center[2]] });
    const next = site[k + 1];
    if (next) area += connect(d, w, next, ceiling);
  }
  if (entries.length !== site.length) throw Error("Missing public entry");
  return { d, entries, bearings, area };
}
