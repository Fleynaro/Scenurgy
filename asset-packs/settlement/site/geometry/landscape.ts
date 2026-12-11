import { siteBridgeLiftM, type SitePlan, type SiteTile } from "../model";
import { beam, slab } from "./solids";
import type { Stock} from "./stream";
import { mix, noise, type SitePoint } from "./stream";
import { rock, tree } from "./vegetation";

interface Sample {
  readonly pos: SitePoint;
  readonly tile: SiteTile;
}
/** Cell centres map to integer coordinates; the survey edge is half a cell farther.
 * @param i - Fractional grid coordinate. @param plan - Closed survey.
 * @returns Signed, centred world coordinate in metres. */
export function metres(i: number, plan: SitePlan): number {
  return (i + 0.5 - plan.size / 2) * plan.cellSize;
}
/** @param x - Grid X. @param z - Grid Z. @param p - Closed survey. @returns Clamped boundary sample. */
function sample(x: number, z: number, p: SitePlan): Sample {
  const clamp = (v: number) => Math.max(0, Math.min(p.size - 1, v));
  const tile = p.tiles[clamp(Math.round(z)) * p.size + clamp(Math.round(x))];
  if (!tile) throw RangeError("Truncated terrain survey");
  return { pos: [metres(x, p), tile.y, metres(z, p)], tile };
}
/** Bilinear centre sampling for small surface details within a dry tile. @param p - Survey.
 * @param x - Fractional column. @param z - Fractional row. @returns Local elevation. */
function elevation(p: SitePlan, x: number, z: number): number {
  const a = Math.floor(x),
    b = Math.floor(z),
    u = x - a,
    v = z - b;
  const h = (i: number, j: number) => sample(a + i, b + j, p).tile.y;
  // Same diagonal as the triangulated ground, including all planar roads.
  return u <= v
    ? h(0, 0) * (1 - v) + h(0, 1) * (v - u) + h(1, 1) * u
    : h(0, 0) * (1 - u) + h(1, 1) * v + h(1, 0) * (u - v);
}
/** Split a triangle at the midpoints of wet/dry edges. Water remains level. Common
 * edges share bit-identical crossings even across separate job strips. @param s - Global frame.
 * @param vertices - Upward-wound centre samples. @param seed - Local colour variation. */
function terrainFace(s: Stock, vertices: readonly Sample[], seed: number): void {
  const wet = vertices.filter((v) => v.tile.water).length;
  const green = vertices.reduce((a, v) => a + v.tile.vegetation, 0) / 3;
  const crag = vertices.reduce((a, v) => a + v.tile.rock, 0) / 3;
  const field = mix(mix(0xabb77a, 0x789560, 0.2 + 0.67 * green), 0x9a9d83, crag * 0.8);
  const landTint = mix(field, 0xc8b882, noise(seed, 5, 2) * 0.14),
    waterTint = mix(0x478f92, 0x60aaa7, noise(seed, 7, 0) * 0.14);
  if (wet === 0 || wet === 3) {
    s.face(
      wet ? "water" : "ground",
      wet ? "water" : "earth",
      wet ? waterTint : landTint,
      ...vertices.map((v) => v.pos),
    );
    return;
  }
  const land: SitePoint[] = [],
    water: SitePoint[] = [];
  for (let i = 0; i < 3; i++) {
    const a = vertices[i],
      b = vertices[(i + 1) % 3];
    if (!a || !b) continue;
    (a.tile.water ? water : land).push(a.pos);
    if (a.tile.water !== b.tile.water) {
      const x = (a.pos[0] + b.pos[0]) / 2,
        z = (a.pos[2] + b.pos[2]) / 2;
      water.push([x, 0, z]);
      land.push([x, 0, z]);
    }
  }
  s.face("bank", "earth", mix(landTint, 0xc9ba88, 0.62), ...land);
  s.face("shallows", "water", mix(waterTint, 0x90c2b2, 0.48), ...water);
}
/** Expose thin topsoil over weathered strata at the true survey edge. @param s - Terrain frame.
 * @param a - Edge start. @param b - Edge end, oriented for an outward face. @param floor - Section base.
 * @param seed - Local strata tone. */
function section(s: Stock, a: Sample, b: Sample, floor: number, seed: number): void {
  const cut = (v: Sample, q: number): SitePoint => [
    v.pos[0],
    v.pos[1] + (floor - v.pos[1]) * q,
    v.pos[2],
  ];
  const band = (f: number, t: number, tint: number) =>
    { s.face("geologic-section", "earth", tint, cut(a, f), cut(b, f), cut(b, t), cut(a, t)); };
  const wet = a.tile.water && b.tile.water;
  band(0, 0.13, wet ? 0x599b94 : 0x827754);
  band(0.13, 0.53, mix(0x937c5a, 0xb09872, noise(seed, 2, 1) * 0.7));
  band(0.53, 1, mix(0x727167, 0x8b826e, noise(seed, 2, 3) * 0.6));
}
/** Emit surveyed ground, water and the closed exterior profile for rows [begin,end).
 * @param s - Global frame. @param p - Placed and verified survey. @param begin - Inclusive row.
 * @param end - Exclusive row. */
export function land(s: Stock, p: SitePlan, begin: number, end: number): void {
  const floor = -Math.max(0.45, p.cellSize * 0.66);
  for (let z = begin === 0 ? -1 : begin; z < end; z++)
    for (let x = -1; x < p.size; x++) {
      const x0 = Math.max(-0.5, x),
        z0 = Math.max(-0.5, z),
        x1 = Math.min(p.size - 0.5, x + 1),
        z1 = Math.min(p.size - 0.5, z + 1);
      const a = sample(x0, z0, p),
        b = sample(x0, z1, p),
        c = sample(x1, z1, p),
        d = sample(x1, z0, p);
      const seed = (noise(p.seed, x, z) * 0x7fffffff) | 0;
      terrainFace(s, [a, b, c], seed);
      terrainFace(s, [a, c, d], seed + 29);
      if (x === -1) section(s, b, a, floor, seed);
      if (x === p.size - 1) section(s, d, c, floor, seed);
      if (z === -1) section(s, a, d, floor, seed);
      if (z === p.size - 1) section(s, c, b, floor, seed);
    }
}
/** Emit semi-natural cover only where density and neighbouring reservations permit it.
 * @param s - Global frame. @param p - Exact cover and protected footprints. @param x - Column.
 * @param z - Row. @param tile - Measured station. */
function cover(s: Stock, p: SitePlan, x: number, z: number, tile: SiteTile): void {
  const cs = p.cellSize,
    draw = (n: number) => noise(p.seed + n, x, z);
  const key = (draw(23) * 0x7fffffff) | 0;
  // Small jitter stays well inside the cell. The reserved crown radius includes it.
  const dx = (draw(11) - 0.5) * 0.2,
    dz = (draw(13) - 0.5) * 0.2,
    radius = cs * (0.29 + 0.1 * draw(15));
  const at: SitePoint = [
    metres(x + dx, p),
    tile.water ? 0 : elevation(p, x + dx, z + dz),
    metres(z + dz, p),
  ];
  const frame = s.child(at, draw(17) * Math.PI * 2);
  if (tile.water) {
    if (s.fine && !tile.bridge && draw(27) < 0.58) {
      const u = cs * (0.11 + 0.19 * draw(8)),
        y = 0.018;
      frame.face(
        "ripple",
        "water",
        0x8bc8bd,
        [-u, y, 0],
        [0, y, cs * 0.012],
        [u, y, 0],
        [0, y, -cs * 0.012],
      );
    }
    return;
  }
  if (tile.excluded || tile.road) return;
  if (tile.vegetation > 0 && draw(37) < tile.vegetation * 0.76) {
    tree(frame, Math.min(cs * 2.25, 6.6) * (0.59 + 0.4 * draw(33)), radius, key, draw(39) < 0.54);
  } else if (tile.rock > 0 && draw(41) < tile.rock * 0.74) {
    rock(
      frame,
      cs * 0.65,
      cs * (0.12 + 0.28 * draw(44)),
      cs * 0.61,
      key,
      mix(0x89918a, 0xa6a895, draw(56)),
    );
  } else if (s.fine && tile.vegetation > 0.04 && draw(77) < tile.vegetation * 0.37) {
    const h = Math.min(0.42, cs * 0.14);
    for (let i = 0; i < 3; i++) {
      const a = draw(80 + i) * Math.PI * 2,
        r = cs * 0.085 * draw(70 + i),
        cx = Math.sin(a) * r,
        cz = Math.cos(a) * r;
      frame.face(
        "grass",
        "leaf",
        mix(0x829259, 0xc0ab64, draw(70 + i)),
        [cx - 0.2 * h, 0, cz],
        [cx + 0.18 * h, 0, cz],
        [cx + h * 0.23, h * (0.65 + 0.53 * draw(60 + i)), cz + h * 0.21],
      );
    }
  }
}
/** One independent materialized road cell, joined on all present cardinal neighbours.
 * Deck planks and railings follow wet arms, with open ends at junctions. @param s - World frame.
 * @param p - Verified plan. @param x - Column. @param z - Row. @param tile - Road and support flags. */
function road(
  s: Stock,
  p: SitePlan,
  x: number,
  z: number,
  tile: SiteTile,
  frontages: ReadonlySet<string>,
): void {
  const cs = p.cellSize,
    half = cs * 0.247,
    deck = p.style.period > 0.6 ? "metal" : "wood";
  const dirt = mix(0xc2aa7a, 0xb6aa8d, noise(p.seed, x, z) * 0.22),
    paved = p.style.period > 0.39;
  const y = tile.bridge ? siteBridgeLiftM : tile.y + 0.045,
    ground = s.child([metres(x, p), 0, metres(z, p)]);
  const mat = tile.bridge ? deck : paved ? "stone" : "earth",
    tint = tile.bridge ? (deck === "wood" ? 0x98734f : 0x80918c) : paved ? 0x8f9387 : dirt;
  const rounded = half * 0.41;
  const surface = (span: number, h: number, d: number, c: number, cut = 0) =>
    { slab(ground, tile.bridge ? "bridge-deck" : "path", mat, c, [0, y - h, 0], span, h, d, cut); };
  surface(half * 2, 0.066, half * 2, tint, rounded);
  const dirs = (
    [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ] as const
  ).filter(([dx, dz]) => {
    const a = x + dx,
      b = z + dz;
    return (
      a >= 0 &&
      b >= 0 &&
      a < p.size &&
      b < p.size &&
      (p.tiles[b * p.size + a]?.road || frontages.has([x, z, dx, dz].join(",")))
    );
  });
  for (const [dx, dz] of dirs) {
    const nx = x + dx,
      nz = z + dz,
      n = p.tiles[nz * p.size + nx];
    if (!n) continue;
    const arm = ground.child([0, 0, 0], Math.atan2(dx, dz)),
      start = half * 0.52,
      stop = cs * 0.5;
    // The surveyed bridge is level up to the wet cell edge. Dry arms meet that deck.
    const end = tile.bridge || n.bridge ? siteBridgeLiftM : (n.y + tile.y) / 2 + 0.045;
    const yAt = (v: number) => y + ((end - y) * (v - start)) / (stop - start);
    const strip = (left: number, right: number, c: number, part: string, offset = 0) => {
      arm.face(
        part,
        mat,
        c,
        [left, yAt(start) + offset, start],
        [left, yAt(stop) + offset, stop],
        [right, yAt(stop) + offset, stop],
        [right, yAt(start) + offset, start],
      );
    };
    strip(-half, half, tint, tile.bridge ? "bridge-deck" : "path", 0.002);
    if (tile.bridge) {
      const pitch = Math.min(0.37, cs * 0.15),
        boards = Math.max(2, Math.ceil((stop - start) / pitch));
      for (let i = 0; i < boards; i++) {
        const t = start + ((i + 0.5) * (stop - start)) / boards;
        slab(
          arm,
          "deck-plank",
          deck,
          mix(tint, 0xdec59c, (i % 3) * 0.055),
          [0, y - 0.075, t],
          half * 2.13,
          0.082,
          ((stop - start) / boards) * 0.95,
          0.014,
        );
      }
      if (dirs.length <= 2)
        for (const side of [-1, 1]) {
          const k = side * half * 0.98,
            post = Math.min(0.13, cs * 0.035),
            rail = Math.min(0.83, cs * 0.21);
          beam(
            arm,
            "bridge-post",
            deck,
            tint,
            [k, -0.32, stop * 0.77],
            [k, y + rail, stop * 0.77],
            post,
          );
          beam(
            arm,
            "bridge-rail",
            deck,
            tint,
            [k, y + rail, start * 0.25],
            [k, y + rail, stop],
            post * 0.78,
          );
        }
    } else if (s.fine && !paved) {
      for (const side of [-1, 1])
        strip(
          side * half * 0.63 - half * 0.036,
          side * half * 0.63 + half * 0.036,
          mix(tint, 0x8d795b, 0.34),
          "wheel-track",
          0.008,
        );
    }
  }
}
/** @param s - Global frame. @param p - Plan. @param begin - First decoration row. @param end - Exclusive end. */
export function surfaceFeatures(s: Stock, p: SitePlan, begin: number, end: number): void {
  const fronts = new Set<string>();
  for (const o of p.placed) {
    if (!o.entrance) continue;
    const delta = (
        [
          [0, 1],
          [1, 0],
          [0, -1],
          [-1, 0],
        ] as const
      )[o.turn],
      offset = (o.depth + 1) / 2;
    fronts.add(
      [o.at[0] + delta[0] * offset, o.at[1] + delta[1] * offset, -delta[0], -delta[1]].join(","),
    );
  }
  for (let z = begin; z < end; z++)
    for (let x = 0; x < p.size; x++) {
      const tile = p.tiles[z * p.size + x];
      if (!tile) throw Error("Missing site tile");
      cover(s, p, x, z, tile);
      if (tile.road) road(s, p, x, z, tile, fronts);
    }
}
