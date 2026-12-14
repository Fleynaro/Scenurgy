import type { Bus, V } from "../mesh";
import type { Deck } from "../layout";
import { skirt } from "./skirt";
import { windowBay } from "./glass";
import { requested, selectWindow, type Bay } from "./egress";
import { boarding } from "./doors";
import { fittings } from "./service";

/** @param b - One rigid bus section. @returns Nothing.
 * Arc centres are inset 90 mm horizontally and vertically. End-cap builders
 * share these radii and chord counts so the crown terminates without a gap.
 * The analytic normal is the radial vector in XY, independent of Z. */
function canopy(b: Bus): void {
  const { d, p } = b,
    half = d.width / 2,
    mid = (d.front + d.back) / 2;
  const r = 0.09,
    edge = half - r,
    top = d.height;
  b.add("canopy", "RoofPanel", [0, top, mid], ["roof", "ceiling"], (m) => {
    m.face(
      "roof",
      [0, 1, 0],
      [-edge, top, d.back],
      [edge, top, d.back],
      [edge, top, d.front],
      [-edge, top, d.front],
    );
    const y = top - 0.1;
    m.face(
      "ceiling",
      [0, -1, 0],
      [-half, y, d.back],
      [half, y, d.back],
      [half, y, d.front],
      [-half, y, d.front],
    );
    const n = m.level === 0 ? 6 : m.level === 1 ? 3 : 1;
    for (const s of [-1, 1]) {
      const point = (i: number, z: number): V => {
        const angle = (i * Math.PI) / (2 * n);
        return [s * (edge + r * Math.cos(angle)), top - r + r * Math.sin(angle), z];
      };
      for (let i = 0; i < n; i++)
        m.face(
          "roof",
          [s, 1, 0],
          point(i, d.back),
          point(i, d.front),
          point(i + 1, d.front),
          point(i + 1, d.back),
          ([x, y]) => [x - s * edge, y - top + r, 0],
        );
    }
  });
  if (p.roofGutter)
    for (const s of [-1, 1])
      b.box(
        "canopy." + (s < 0 ? "left" : "right"),
        "RoofGutter",
        "roof",
        [s * (half + 0.011), top - 0.113, mid],
        [0.032, 0.026, d.front - d.back],
        1,
      );
}

/** @param b - Section. @param id - Local deck run between openings.
 * @param s - Outward sign. @param deck - Window envelope. @param a - Rear boundary.
 * @param z - Front boundary. @param cool - Whether a grille has yet to be placed.
 * @param candidates - Deferred stock when comparing both banks for an exit.
 * @returns True if a requested engine vent still needs a longer bay.
 * Each bay is measured from the physical cut, never from a nominal door pitch.
 * Adjacent decks partition the complete wall height at the lower ceiling. */
function wall(
  b: Bus,
  id: string,
  s: number,
  deck: Deck,
  a: number,
  z: number,
  cool: boolean,
  candidates: Bay[],
): boolean {
  const { p, d } = b,
    { floor, sill, lintel, index } = deck;
  const x = (s * d.width) / 2,
    w = z - a,
    centre = (z + a) / 2;
  const top = index === d.decks.length - 1 ? d.height - 0.09 : deck.ceiling;
  const mid: V = [x - s * 0.03, (top + lintel) / 2, centre];
  b.add(id, "SideWall", mid, ["body"], (m) => {
    // Interior and exterior edges meet the true cuts. The upper deck edge
    // covers the 110 mm structural floor band between the decks.
    m.box("body", mid, [0.06, top - lintel, w]);
    if (index)
      m.box(
        "body",
        [x - s * 0.03, (floor - 0.11 + sill) / 2, centre],
        [0.06, sill - floor + 0.11, w],
      );
  });
  b.proxy(id, [x - s * 0.03, (top + floor) / 2, centre], [0.06, top - floor, w]);
  if (!index) {
    const pads = skirt(b, id, s, a, z, sill);
    for (const [i, [lo, hi]] of pads.entries()) {
      fittings(b, id + ".bay" + String(i), s, lo, hi, sill, cool && hi - lo >= 0.52);
      if (hi - lo >= 0.52) cool = false;
    }
  }
  // A narrow remainder is a solid structural pier. This avoids a sliver
  // of transparent glass squeezed between overlapping seals and door posts.
  if (w < 0.38) {
    b.box(
      id + ".post",
      "WindowPost",
      "body",
      [x - s * 0.03, (lintel + sill) / 2, centre],
      [0.06, lintel - sill, w],
    );
    return cool;
  }
  const count = Math.max(1, Math.round(w / p.windowPitch)),
    pitch = w / count;
  for (let i = 0; i < count; i++) {
    const start = a + pitch * i,
      end = i === count - 1 ? z : start + pitch;
    const driver =
      p.driverCab &&
      !d.index &&
      !index &&
      s === (p.driveSide === "left" ? -1 : 1) &&
      end > d.front - 1.25;
    const bay = {
      id: id + ".window" + String(i),
      side: s,
      rear: start,
      front: end,
      sill,
      lintel,
      driver,
      deck: index,
    };
    if (requested(b, index)) candidates.push(bay);
    else windowBay(b, bay);
  }
  return cool;
}

/** @param b - Resolved section in unscaled metres, +Y up and +Z forward.
 * @returns Nothing. Appends the fixed roof and two independent sides. The
 * entrance layout already excludes tyres and the driver's working envelope.
 * Sorting on the section Z axis makes cuts contiguous without a stencil,
 * filler sheet or Boolean operation in the renderer. */
export function sides(b: Bus): void {
  const { p, d } = b;
  canopy(b);
  const candidates: Bay[] = [];
  for (const s of [-1, 1]) {
    const id = s < 0 ? "sideL" : "sideR";
    b.add(
      id,
      "SideWall",
      [(s * d.width) / 2, d.height / 2, (d.front + d.back) / 2],
      [],
      () => {},
      -1,
    );
    for (const deck of d.decks) {
      const path = id + ".deck" + String(deck.index) + "run";
      const doors = deck.index ? [] : d.doors.filter((v) => v.side === s).sort((a, b) => a.z - b.z);
      const top = deck.index === d.decks.length - 1 ? d.height - 0.09 : deck.ceiling;
      let from = d.back,
        cool = d.last && p.engineVent !== "none";
      for (const [i, door] of doors.entries()) {
        cool = wall(b, path + String(i), s, deck, from, door.z - door.width / 2, cool, candidates);
        boarding(b, id + ".door" + String(door.index), door, deck.floor, top);
        from = door.z + door.width / 2;
      }
      wall(b, path + String(doors.length), s, deck, from, d.front, cool, candidates);
    }
  }
  // Compare complete stock across both sides once. The ordinary path
  // preserves its original order, and a missing deck contributes nothing.
  if (candidates.length)
    for (const deck of d.decks) {
      const chosen = selectWindow(b, candidates, deck.index);
      for (const bay of candidates) if (bay.deck === deck.index) windowBay(b, bay, bay === chosen);
    }
}
