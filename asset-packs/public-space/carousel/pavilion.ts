import type { Fixture } from "../workshop/fixture";
import { turn, type V } from "../workshop/section";
import type { Plan } from "./index";

/** @param f - Private fixture. @param p - One valid shape. +Z is the
 * boarding side. The buried tread shoulders enter the stationary drum,
 * not the moving deck. A rectangular stair that just touched a circle
 * at z=radius would be unsupported at both corners and at coarse LOD.
 * Solve against the inscribed radius of the sixteen-sided Far drum. */
function plinth(f: Fixture, p: Plan) {
  const r = p.radius, deck = p.deck;
  const solid = r - 0.04;
  for (const k of [-1, 1]) for (const sign of [-1, 1])
    f.foot("base." + k + "." + sign, [k * 0.58 * solid, 0, sign * 0.58 * solid]);
  f.bar("base.drum", "footing", "stone", [0, 0, 0], [0, deck - 0.088, 0], solid);
  f.bar("base.inset", "collar", "metal", [0, deck - 0.091, 0], [0, deck - 0.065, 0], r - 0.12);
  const inner = Math.sqrt((solid * Math.cos(turn / 32)) ** 2 - (p.aisle / 2) ** 2) - 0.03;
  const outer = r + 0.32 * p.steps;
  for (let j = 0; j < p.steps; ++j) {
    const z = outer - 0.32 * j, h = deck * (j + 1) / (p.steps + 1);
    const key = "base.step." + j;
    // Stack successive courses. They share their landing, not their volume.
    f.box(key, "step", "stone", [0, h - 0.5 * deck / (p.steps + 1), (inner + z) / 2],
      [p.aisle, deck / (p.steps + 1), z - inner]);
    // A flush plan with a slightly raised top strip. Do not let its front
    // face overhang the entry datum, even by a fraction of the bevel.
    f.box(key + ".edge", "marking", "trim", [0, h - 0.012, z - 0.024],
      [p.aisle - 0.044, 0.032, 0.032], { last: 1 });
  }
  f.foot("threshold", [0, 0, outer - 0.1]);
  f.datum("entry", [0, 0, outer]);
  f.datum("boarding", [0, deck, r]);
  f.datum("axis", [0, deck, 0]);
  f.bar("table.floor", "deck", "timber", [0, deck - 0.069, 0], [0, deck, 0], r,
    { bore: 0.46 / r, solid: false });
  f.bar("table.rail", "rim", "trim", [0, deck - 0.067, 0], [0, deck - 0.011, 0],
    r + 0.016, { bore: 0.988, solid: false });
  f.bar("table.border", "inlay", "trim", [0, deck - 0.004, 0], [0, deck + 0.002, 0],
    r - 0.16, { bore: 0.988, last: 1 });
}

/** @param f - Addressed stock. @param p - Dimensions in metres. The fixed
 * core supports the roof. The bored lower and upper collars surround the
 * stem and belong to the moving deck, never to the fixed marquee. */
export function pavilion(f: Fixture, p: Plan) {
  plinth(f, p);
  const r = p.radius + p.overhang, beam = p.deck + p.headroom;
  const eave = beam + 0.53, top = eave + p.rise, lip = p.lantern ? 0.93 : 0.27;
  f.bar("base.stem", "stem", "metal", [0, p.deck - 0.11, 0], [0, eave + 0.05, 0], 0.44);
  f.bar("table.skirt", "collar", "paint", [0, p.deck - 0.014, 0], [0, p.deck + 0.26, 0],
    0.94, { bore: 0.503, solid: false });
  f.bar("table.organ", "drum", "metal", [0, p.deck + 0.23, 0], [0, beam - 0.098, 0],
    0.79, { bore: 0.61, solid: false });
  f.bar("table.capital", "collar", "trim", [0, beam - 0.15, 0], [0, beam + 0.13, 0],
    0.91, { bore: 0.52, solid: false });
  f.bar("roof.canvas", "roof", "paint", [0, eave - 0.022, 0], [0, top, 0], r,
    { taper: lip / r, solid: false });
  f.bar("roof.cornice", "rim", "metal", [0, eave - 0.34, 0], [0, eave, 0], r,
    { bore: 0.93, solid: false });
  f.bar("roof.hoop", "rim", "trim", [0, eave - 0.35, 0], [0, eave - 0.28, 0],
    r + 0.035, { bore: 0.94, solid: false });
  const cap = top + (p.lantern ? 0.53 : 0);
  if (p.lantern) {
    f.bar("roof.drum", "drum", "metal", [0, top - 0.014, 0], [0, cap - 0.19, 0], 0.88);
    f.bar("roof.bell", "cap", "paint", [0, cap - 0.22, 0], [0, cap, 0], 0.99, { taper: 0.26 });
  }
  f.bar("roof.button", "cap", "trim", [0, cap - 0.02, 0], [0, cap + 0.17, 0], 0.25, { taper: 0.56 });
  f.bar("roof.spire", "cap", "trim", [0, cap + 0.15, 0], [0, cap + 0.69, 0], 0.129, { taper: 0.09 });

  for (let i = 0; i < p.bays; ++i) {
    const a = turn * i / p.bays, key = "roof.bay." + i;
    const at = (s: number, y: number): V => [s * Math.cos(a), y, s * Math.sin(a)];
    // A rib grazes the cone at Near. At Far only the drum and lower
    // cornice remain: no free strips outside its more angular polygon.
    f.bar(key + ".seam", "rafter", "metal", at(r - 0.025, eave - 0.035),
      at(lip - 0.09, top + 0.014), [0.033, 0.053], { last: 1 });
    if (p.lantern)
      f.bar(key + ".louvre", "lath", "paint", at(0.879, top - 0.01),
        at(0.879, cap - 0.181), [0.024, 0.05], { last: 1, yaw: a });
    const width = 2 * (r - 0.12) * Math.tan(Math.PI / p.bays);
    // The face projects past the band. Its rear edge is inside the
    // inradius even on the coarsest corbel, so a tilted camera cannot
    // expose an unattached board. Keep a solid indexable crest per bay.
    const trim = (i % 2 ? "paint" : "metal");
    f.box(key + ".fascia", "valance", trim, at(r - 0.036, eave - 0.197),
      [0.205, 0.418, width * 0.89], { yaw: a, solid: false });
    f.box(key + ".brow", "valance", trim, at(r - 0.032, eave - 0.407),
      [0.196, 0.178, width * 0.45], { yaw: a, last: 1, taper: 1.24 });
    if (p.medallions) {
      f.bar(key + ".seal", "plaque", "trim", at(r + 0.039, eave - 0.231),
        at(r + 0.104, eave - 0.231), 0.169, { last: 1 });
      f.bar(key + ".boss", "inlay", i % 2 ? "metal" : "paint", at(r + 0.091, eave - 0.231),
        at(r + 0.124, eave - 0.231), 0.127, { last: 0, taper: 0.76 });
    }
    if (p.lamps)
      f.bar(key + ".lamp", "inlay", "light", at(r - 0.023, eave - 0.576),
        at(r - 0.023, eave - 0.47), 0.057, { last: 1, taper: 1.31 });
  }
}
