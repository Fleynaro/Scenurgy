import type { Draft, Finish, V } from "../draft";
import { fitWell, flight } from "./flight";

/** Clear plan behind a recessed entrance. All lengths are metres. */
export interface PeriodPlan {
  /** Transverse centre of the ground floor. */ readonly x: number;
  /** Inner face of the entrance. */ readonly front: number;
  /** Clear internal dimensions before jettying. */ readonly width: number;
  /** Rear wall station measured inwards. */ readonly depth: number;
  /** Right door +1, left door -1. */ readonly hand: number;
  /** Occupied level count. */ readonly floors: number;
  /** Constant pitch of upper floor construction lines. */ readonly pitch: number;
  /** Finished ground height above the street. */ readonly grade: number;
  /** Enlargement of upper floors on each side. */ readonly jetty: number;
  /** Top level treatment and ground use. */ readonly use: "house" | "shop" | "inn";
}

/** @param d - Worker-local drawing. @param p - Measured plan.
 * @returns Nothing. Place the stair on the side opposite the entry. A
 * continuous passage links the stair head to every room. Preserve the
 * axis of the well when upper floors project past the lower stonework. */
export function periodRooms(d: Draft, p: PeriodPlan) {
  const half = p.width / 2,
    start = Math.min(1.63, p.depth * 0.266);
  const shaft = p.floors > 1 ? fitWell(p.pitch, p.depth - start - 0.055, 2) : undefined;
  const axis = -half + 1.04;
  const at = (u: number, y: number, t: number): V => [p.x + p.hand * u, y, p.front - t];
  for (let f = 0; f < p.floors; f++) {
    const id = "lodging." + String(f),
      grade = f ? f * p.pitch : p.grade;
    const opts = { parent: id, solid: true };
    const next = (f + 1) * p.pitch,
      h = next - grade - 0.16;
    d.group(id, "Storey", at(0, grade, 0));
    const out = f ? p.jetty : 0,
      edge = half + out,
      deep = p.depth + out;
    const deck = (name: string, a: number, b: number, lo: number, hi: number) => {
      if (!f || hi - lo < 0.001 || b - a < 0.001) return;
      d.box(
        id + name,
        "FloorSlab",
        "wood",
        at((a + b) / 2, grade - 0.08, (lo + hi) / 2),
        [b - a, 0.16, hi - lo],
        opts,
      );
    };
    if (shaft) {
      const end = start + shaft.length;
      deck(".landing", -edge, edge, -out, start);
      deck(".rear", -edge, edge, end, deep);
      deck(".west", -edge, axis - 1, start, end);
      deck(".east", axis + 1, edge, start, end);
      flight(
        d,
        id,
        shaft,
        f + 1 < p.floors ? next - grade : undefined,
        (x, y, z) => at(axis + x, grade + y, start + z),
        true,
      );
    }
    if (f + 1 === p.floors)
      d.box(
        id + ".ceiling",
        "RoofDeck",
        "wood",
        at(0, next - 0.08, p.depth / 2),
        [2 * edge, 0.16, deep + out],
        opts,
      );
    // A narrow plot uses communicating rooms. In a broader house each
    // chamber opens independently onto a common passage. Preserve the
    // commercial room below the private accommodation in shops and inns.
    const aisle = shaft ? axis + 2.08 : -edge + 1.16;
    const chamber = edge - aisle;
    const count = Math.max(1, Math.floor((deep - start) / (p.use === "inn" ? 2.45 : 3.05)));
    const publicFloor = !f && p.use !== "house";
    const privateHall = chamber >= 1.69 && !publicFloor;
    const length = (deep - start) / count;
    /** @param name - Partition address. @param line - Perpendicular station.
     * @param lo - First station. @param hi - Last station.
     * @param along - True for the long aisle wall. @param door - Optional opening axis.
     * @returns Nothing. Keep the 940 mm rough opening free below the timber lintel. */
    const divide = (
      name: string,
      line: number,
      lo: number,
      hi: number,
      along: boolean,
      door?: number,
    ) => {
      const wall = (key: string, a: number, b: number, y: number, rise: number) => {
        if (b - a < 0.001) return;
        const u = (a + b) / 2;
        d.box(
          id + name + key,
          y ? "DoorLintel" : "Partition",
          "plaster",
          at(along ? line : u, grade + y + rise / 2, along ? u : line),
          along ? [0.105, rise, b - a] : [b - a, rise, 0.105],
          opts,
        );
        if (d.level === 2 || y) return;
        d.box(
          id + name + key + ".base",
          "Skirting",
          "beam",
          at(along ? line : u, grade + 0.084, along ? u : line),
          along ? [0.142, 0.168, b - a] : [b - a, 0.168, 0.142],
          { parent: id },
        );
      };
      if (door === undefined) wall(".full", lo, hi, 0, h);
      else {
        wall(".a", lo, door - 0.47, 0, h);
        wall(".b", door + 0.47, hi, 0, h);
        wall(".head", door - 0.47, door + 0.47, 2.01, h - 2.01);
        if (d.level < 2)
          for (const s of [-1, 1]) {
            const u = door + s * 0.47;
            d.box(
              id + name + ".jamb" + String(s),
              "DoorJamb",
              "beam",
              at(along ? line : u, grade + 1.025, along ? u : line),
              along ? [0.156, 2.05, 0.08] : [0.08, 2.05, 0.156],
              opts,
            );
          }
      }
    };
    if (privateHall) {
      divide(".front", start, aisle, edge, false);
      for (let i = 0; i < count; i++) {
        const low = start + i * length;
        if (i) divide(".between" + String(i), low, aisle, edge, false);
        divide(
          ".door" + String(i),
          aisle,
          low,
          low + length,
          true,
          low + length * (0.41 + 0.18 * d.random(id + String(i))),
        );
      }
    } else if (!publicFloor || deep > 6.2) {
      // Keep the smallest return next to the stair unobstructed. A rear
      // chamber has a direct connecting door on the entry side of the well.
      const x0 = shaft ? axis + 1 : -edge,
        mid = (x0 + edge) / 2;
      divide(
        ".chamber",
        start + (deep - start) * (publicFloor ? 0.67 : 0.51),
        x0,
        edge,
        false,
        mid,
      );
    }
    if (d.level < 2)
      for (let k = 1; k < Math.floor(p.depth / 1.26); k++) {
        const t = k * 1.26;
        const a = shaft && t > start - 0.08 && t < start + shaft.length + 0.08 ? axis + 1 : -edge;
        d.box(
          id + ".tie" + String(k),
          "TieBeam",
          "beam",
          at((edge + a) / 2, grade + h - 0.067, t),
          [edge - a, 0.134, 0.127],
          { parent: id },
        );
      }
  }
}

/** @param d - Current schedule. @param id - Facade patch.
 * @param axis - Outward quarter turns from the street.
 * @param origin - World midpoint at grade. @param finish - True bearing stock.
 * @param left - Low tangent. @param right - High tangent.
 * @param low - Sill or floor. @param high - Head or ceiling.
 * @param gauge - Inward thickness.
 * @returns Nothing. Zero-width strips have no geometric representation. */
export function course(
  d: Draft,
  id: string,
  axis: number,
  origin: V,
  finish: Finish,
  left: number,
  right: number,
  low: number,
  high: number,
  gauge: number,
) {
  if (right - left < 1e-5 || high - low < 1e-5) return;
  const x = (left + right) / 2;
  const sign = axis < 2 ? 1 : -1;
  const sideways = axis % 2 === 1;
  d.box(
    id,
    "ExteriorWall",
    finish,
    [
      origin[0] + sign * (sideways ? -gauge / 2 : x),
      (low + high) / 2,
      origin[2] + sign * (sideways ? -x : -gauge / 2),
    ],
    sideways ? [gauge, high - low, right - left] : [right - left, high - low, gauge],
    { solid: true },
  );
}
