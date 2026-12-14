import type { Vec3 } from "@scenurgy/contracts";
import type { Plan } from "./plan";
import { type Jig, signs, tau, up } from "./stock";

import { stampCase } from "./cargo-case";

/** Thin paint and grating are optical. The single collision slab gives a
 * continuous walkable surface to the crew door even on the coarsest LOD. */
export function deck(w: Jig, p: Plan) {
  const { c, d, berths } = p;
  const half = c.aisle / 2;
  threshold(w, d);
  w.box("deck", "floor", "deck", [0, -0.28, 0], [c.width, 0.56, c.depth], true);
  w.box("deck.aisle", "aisle", "inlay", [0, 0.004, 0], [c.aisle, 0.008, c.depth]);
  if (w.lod !== 2) {
    // Scribe the deck into broad prefabricated tiles, not a dense floor grid.
    for (let i = 1; i < c.bays * 2; i++) {
      const z = -d + (i * d) / c.bays;
      for (const s of signs)
        w.box(
          "deck.seam" + String(i),
          "seal",
          "frame",
          [(s * (p.w + half)) / 2, 0.002, z],
          [p.w - half, 0.004, 0.035],
        );
    }
  }
  for (const b of berths) {
    const [x, , z] = b.at,
      side = Math.sign(x),
      id = "deck." + b.name;
    w.partAt(id, "berth", b.at);
    w.box(id + ".stripe", "stripe", "guide", [side * half, 0.008, 0], [c.stripe, 0.016, c.depth]);
    w.box(
      id + ".rail",
      "track",
      "frame",
      [side * (half + c.stripe * 0.5 + 0.07), 0.007, 0],
      [0.14, 0.014, c.depth],
    );
    for (let j = 0; j < c.chevrons; j++) {
      const dz = c.depth / (c.chevrons + 1),
        mark = -d + dz * (j + 1);
      w.box(
        id + ".mark" + String(j),
        "stripe",
        "chalk",
        [side * half * 0.66, 0.009, mark],
        [0.14, 0.008, dz * 0.57],
      );
      if (w.lod === 0)
        w.box(
          id + ".edge" + String(j),
          "indicator",
          "light",
          [side * half, 0.014, mark],
          [c.stripe * 0.7, 0.009, 0.12],
        );
    }
    w.ring(id + ".pad", "pad", "inlay", [x, 0.013, z], c.pad, c.pad * 0.8);
    w.ring(id + ".rim", "edge", "steel", [x, 0.016, z], c.pad * 0.98, c.pad * 0.968);
    w.ring(id + ".centre", "boss", "inlay", [x, 0.011, z], c.pad * 0.32, 0);
    for (let j = 0; j < 8; j++) {
      const start = (j * tau) / 8 + 0.03;
      w.ring(
        id + ".arc" + String(j),
        "stripe",
        j % 2 === 0 ? "guide" : "steel",
        [x, 0.019, z],
        c.pad * 0.82,
        c.pad * 0.795,
        up,
        start,
        tau * 0.09,
      );
      if (!w.lod)
        w.ring(
          id + ".index" + String(j),
          "stripe",
          "chalk",
          [x, 0.021, z],
          c.pad * 0.96,
          c.pad * 0.87,
          up,
          start,
          0.026,
        );
    }
    for (let j = 0; j < c.crates; j++) {
      const z0 = d * ((1.55 * (j + 0.5)) / c.crates - 0.775);
      const count = 1 + ((j + (side < 0 ? 1 : 0)) % c.stack);
      for (let k = 0; k < count; k++)
        stampCase(w, id + ".pile" + String(j) + ".tier" + String(k), [
          side * (p.w - 2.5),
          k * c.caseHeight,
          z0,
        ]);
    }
  }
  const centre: Vec3 = [0, 0.018, d * 0.4];
  w.ring("deck.seal", "boss", "deck", centre, half * 0.72, 0);
  w.ring("deck.seal.trim", "trim", "steel", [0, 0.02, centre[2]], half * 0.736, half * 0.708);
  for (let i = 0; i < 4; i++)
    w.ring(
      "deck.seal.ray" + String(i),
      "stripe",
      "frame",
      [0, 0.021, centre[2]],
      half * 0.69,
      half * 0.22,
      up,
      (i * tau) / 4 - 0.12,
      0.24,
    );
}
/** The inner sill belongs to the deck rather than the free-standing
 * aperture cartridge. Leave the centre stripe open to foot traffic. */
function threshold(w: Jig, d: number) {
  const r = w.c.roundel,
    z = -d + r + 0.48;
  // Partial ring stays open on the spine. No phantom disc obstructs a cart.
  for (const s of signs) {
    const id = s < 0 ? "ringL" : "ringR";
    const start = s < 0 ? Math.PI * 0.62 : -Math.PI * 0.38;
    const sweep = Math.PI * 0.76;
    w.ring(id, "threshold", "guide", [0, 0.18, z], r, r - 0.21, up, start, sweep, true);
    for (let j = 0; j < 48; j++) {
      const a = start + (sweep * j) / 48,
        b = start + (sweep * (j + 1)) / 48;
      const at = (angle: number, radius: number, y: number): Vec3 => [
        radius * Math.cos(angle),
        y,
        z + radius * Math.sin(angle),
      ];
      for (const wall of signs) {
        const rad = wall < 0 ? r - 0.21 : r;
        w.patch(
          id,
          "threshold",
          "frame",
          [wall * Math.cos(a), 0, wall * Math.sin(a)],
          at(a, rad, 0),
          at(a, rad, 0.18),
          at(b, rad, 0.18),
          at(b, rad, 0),
          true,
        );
      }
      if (j === 0 || j === 47) {
        const t = j === 0 ? a : b,
          k = j === 0 ? -1 : 1;
        w.patch(
          id,
          "threshold",
          "steel",
          [-k * Math.sin(t), 0, k * Math.cos(t)],
          at(t, r, 0),
          at(t, r, 0.18),
          at(t, r - 0.21, 0.18),
          at(t, r - 0.21, 0),
          true,
        );
      }
    }
  }
}
