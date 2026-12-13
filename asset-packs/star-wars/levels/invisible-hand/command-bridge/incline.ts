import type { Vec3 } from "@scenurgy/contracts";
import { bridgeDeckRadius } from "./plan";
import { front, up, type Yard } from "./stock";
import type { Finish, Role } from "./identity";

/**
 * @param f - Shared structural/optical writer for one bridge.
 * Build two genuinely different circulation levels. The inclined patch
 * REPLACES part of the lower deck: neither flat plate continues under the
 * ramp. Triangulated cheeks and a split riser close the exposed step; a
 * horizontal ray through the centre sees no fictitious vertical obstacle.
 */
export function appendBearing(f: Yard) {
  const p = f.p,
    { c, aft, fore, rampTop: a, rampToe: b, shoulder } = p;
  if (!c.rise) {
    f.skin("bridge.deck.bearing", "deck", "dark", up, p.edges, true);
    return;
  }
  const w = c.rampWidth / 2,
    foot = -c.rise;
  // Cap only the aft landing. Admission keeps station a in the parallel
  // part of the hull so each side of the riser is a true rectangle.
  f.skin(
    "bridge.deck.landing",
    "landing",
    "dark",
    up,
    [
      [-p.x, 0, aft],
      [p.x, 0, aft],
      [p.x, 0, a],
      [-p.x, 0, a],
    ],
    true,
  );
  const cuts = [a, b, fore, shoulder].sort((x, y) => x - y);
  for (let i = 1; i < cuts.length; i++) {
    const start = cuts[i - 1] ?? NaN,
      end = cuts[i] ?? NaN;
    // Coincident shoulder and toe form one station, never a zero-area face.
    if (end - start < 1e-7) continue;
    const A = bridgeDeckRadius(p, start),
      B = bridgeDeckRadius(p, end);
    if ((start + end) / 2 > b) {
      f.skin(
        "bridge.deck.bearing",
        "deck",
        "dark",
        up,
        [
          [-A, foot, start],
          [A, foot, start],
          [B, foot, end],
          [-B, foot, end],
        ],
        true,
      );
    } else
      for (const side of [-1, 1]) {
        f.skin(
          "bridge.deck.bearing",
          "deck",
          "dark",
          up,
          [
            [side * w, foot, start],
            [side * A, foot, start],
            [side * B, foot, end],
            [side * w, foot, end],
          ],
          true,
        );
      }
  }
  for (const s of [-1, 1]) {
    const id = "bridge.deck.riser." + (s < 0 ? "port" : "starboard");
    const x = s * w;
    f.skin(
      id,
      "riser",
      "rib",
      front,
      [
        [x, 0, a],
        [s * p.x, 0, a],
        [s * p.x, foot, a],
        [x, foot, a],
      ],
      true,
    );
    f.skin(
      id + ".cheek",
      "panel",
      "dark",
      [s, 0, 0],
      [
        [x, 0, a],
        [x, foot, a],
        [x, foot, b],
      ],
      true,
    );
    // Split the exposed step into armour panels, separate from the actual
    // pressure plate. The panel height follows the requested rise. The
    // small illuminated notch echoes the reference's green lower fascia.
    const count = Math.ceil((p.x - w) / 2.45);
    for (let i = 0; i < count; i++) {
      const xAt = (t: number) => s * (w + ((p.x - w) * (i + t)) / count);
      const panel = id + ".panel." + String(i);
      const plate = (
        key: string,
        role: Role,
        paint: Finish,
        left: number,
        right: number,
        lo: number,
        hi: number,
        depth: number,
      ) => {
        const at = (u: number, v: number): Vec3 => [xAt(u), foot * (1 - v), a + depth];
        f.skin(key, role, paint, front, [at(left, lo), at(right, lo), at(right, hi), at(left, hi)]);
      };
      plate(panel, "panel", "dark", 0.012, 0.988, 0.045, 0.95, 0.003);
      if (f.lod === 2 || c.rise < 0.14) continue;
      plate(panel + ".trim", "edge", "silver", 0.023, 0.977, 0.867, 0.909, 0.005);
      if (!f.lod) plate(panel + ".well", "recess", "groove", 0.174, 0.826, 0.241, 0.512, 0.006);
      plate(panel + ".guide", "lens", "film", 0.252, 0.748, 0.313, 0.435, 0.009);
    }
  }
  appendGrade(f);
}

/**
 * @param f - Single physical incline, measured in horizontal run, not
 * slant length. y(t) = −rise·t and z(t) = top + run·t. All three bearing
 * strips share this analytic plane and the exact same collision edges.
 * The side rails are flush nosings, not raised curbs. Near and middle
 * levels add two millimetres of optical non-slip relief, never stair-step
 * the walkable surface or change a support point as the camera moves.
 */
function appendGrade(f: Yard) {
  const { c, rampTop } = f.p;
  const width = c.rampWidth / 2,
    rim = Math.min(0.094, width * 0.12);
  const inside = width - rim,
    id = "bridge.deck.ramp";
  const at = (x: number, t: number, relief = 0): Vec3 => [
    x,
    relief - c.rise * t,
    rampTop + c.rampRun * t,
  ];
  const slab = (
    key: string,
    role: Role,
    finish: Finish,
    x0: number,
    x1: number,
    lo: number,
    hi: number,
    d = 0,
  ) => {
    f.skin(
      key,
      role,
      finish,
      up,
      [at(x0, lo, d), at(x1, lo, d), at(x1, hi, d), at(x0, hi, d)],
      d === 0,
    );
  };
  f.name(id, "ramp", at(0, 0.5));
  slab(id, "ramp", "groove", -inside, inside, 0, 1);
  for (const s of [-1, 1]) {
    const side = id + (s === 1 ? ".starboard" : ".port");
    slab(side, "edge", "silver", s * inside, s * width, 0, 1);
    // Paint the narrow guide into the nosing except at the two end plates.
    if (f.lod < 2) {
      const edge = (u: number) => s * (inside + rim * u);
      slab(side + ".return", "channel", "dark", edge(0.12), edge(0.34), 0.047, 0.953, 0.002);
      for (let k = 0; k < 3; k++) {
        const t = 0.146 + 0.342 * k;
        slab(
          side + ".lamp." + String(k),
          "lens",
          "film",
          edge(0.1),
          edge(0.37),
          t,
          t + 0.049,
          0.004,
        );
      }
    }
  }
  // Both ends are deliberately flush with their respective landings.
  const lip = 0.055 / c.rampRun;
  slab(id + ".head", "edge", "silver", -width, width, 0, lip, 0.002);
  slab(id + ".toe", "edge", "silver", -width, width, 1 - lip, 1, 0.002);
  const n = f.lod === 0 ? c.rampTreads : f.lod === 1 ? Math.ceil(c.rampTreads / 2) : 0;
  for (let i = 0; i < n; i++) {
    const pitch = (1 - 2 * lip) / n,
      t = lip + pitch * (i + 0.5);
    slab(
      id + ".grip." + String(i),
      "tread",
      "dark",
      -inside * 0.975,
      inside * 0.975,
      t - 0.098 * pitch,
      t + 0.098 * pitch,
      0.002,
    );
  }
}
