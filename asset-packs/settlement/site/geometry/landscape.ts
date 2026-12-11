import {
  siteBridgeLiftM,
  sitePathLiftM,
  sitePedestrian,
  type SitePlan,
  type SiteTile,
} from "../model";
import { beam, slab } from "./solids";
import type { Stock } from "./stream";
import { mix, noise, type SitePoint } from "./stream";
import { rock, tree } from "./vegetation";

import { metres, sample, terrainQuad, shoreEdge, type GroundSample } from "./terrain-surface";
export { metres } from "./terrain-surface";

/** Bilinear centre sampling for small surface details within a dry tile. @param p - Survey.
 * @param x - Fractional column. @param z - Fractional row. @returns Local elevation. */
function elevation(p: SitePlan, x: number, z: number): number {
  const a = Math.floor(x),
    b = Math.floor(z),
    u = x - a,
    v = z - b;
  const h = (i: number, j: number) =>
    p.tiles[
      Math.max(0, Math.min(p.size - 1, b + j)) * p.size + Math.max(0, Math.min(p.size - 1, a + i))
    ]?.y ?? 0;
  // Same diagonal as the triangulated ground, including all planar roads.
  return u <= v
    ? h(0, 0) * (1 - v) + h(0, 1) * (v - u) + h(1, 1) * u
    : h(0, 0) * (1 - u) + h(1, 1) * v + h(1, 0) * (u - v);
}
/** Expose thin topsoil over weathered strata at the true survey edge. @param s - Terrain frame.
 * @param a - Edge start. @param b - Edge end, oriented for an outward face. @param floor - Section base.
 * @param seed - Local strata tone. */
function section(s: Stock, a: GroundSample, b: GroundSample, floor: number, seed: number): void {
  const cut = (v: GroundSample, q: number): SitePoint => [
    v.pos[0],
    v.pos[1] + (floor - v.pos[1]) * q,
    v.pos[2],
  ];
  const band = (f: number, t: number, tint: number) => {
    s.face("geologic-section", "earth", tint, cut(a, f), cut(b, f), cut(b, t), cut(a, t));
  };
  const wet = a.field < 0 && b.field < 0;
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
      terrainQuad(s, a, b, c, d);
      const edge = (u: GroundSample, v: GroundSample) => {
        const points = shoreEdge(u, v);
        for (let i = 1; i < points.length; i++) {
          const prev = points[i - 1],
            next = points[i];
          if (prev && next) section(s, prev, next, floor, seed);
        }
      };
      if (x === -1) edge(b, a);
      if (x === p.size - 1) edge(d, c);
      if (z === -1) edge(a, d);
      if (z === p.size - 1) edge(c, b);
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
  if (tile.road) return;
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
  } else if (
    s.fine &&
    tile.vegetation > 0.04 &&
    (tile.vegetation > 0.34 || draw(77) < tile.vegetation)
  ) {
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
    post = Math.min(0.13, cs * 0.035),
    railOffset = 0.98,
    // Station pitch controls the visual proportion only above the walking
    // envelope. Include both the rail inset and its solid post thickness.
    // The dry hub stays small enough to leave the full ramp run at the shore.
    clearance = sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM,
    pathHalf = cs * 0.247,
    deckHalf = Math.max(pathHalf, (clearance + post / 2) / railOffset),
    half = tile.bridge ? deckHalf : pathHalf,
    deck = p.style.period > 0.6 ? "metal" : "wood";
  const dirt = mix(0xc2aa7a, 0xb6aa8d, noise(p.seed, x, z) * 0.22),
    paved = p.style.period > 0.39;
  const y = tile.bridge ? siteBridgeLiftM : tile.y + sitePathLiftM,
    ground = s.child([metres(x, p), 0, metres(z, p)]);
  const mat = tile.bridge ? deck : paved ? "stone" : "earth",
    tint = tile.bridge ? (deck === "wood" ? 0x98734f : 0x80918c) : paved ? 0x8f9387 : dirt;
  if (tile.bridge)
    slab(
      ground,
      "bridge-deck",
      mat,
      tint,
      [0, y - 0.066, 0],
      half * 2,
      0.066,
      half * 2,
      half * 0.23,
    );
  else {
    // At a station where several slopes meet, casting twice through the shared
    // centre vertex can hit two normals. The resulting capsule lifts differ.
    // Keep a small coplanar landing there, then follow the eight terrain rays
    // out to the rim. The landing fits within the surfacing thickness.
    const rim = (
      [
        [-1, -1],
        [-1, 0],
        [-1, 1],
        [0, 1],
        [1, 1],
        [1, 0],
        [1, -1],
        [0, -1],
      ] as const
    ).map(
      ([u, v]): SitePoint => [
        u * half,
        elevation(p, x + (u * half) / cs, z + (v * half) / cs) + sitePathLiftM,
        v * half,
      ],
    );
    const landing = Math.min(sitePathLiftM / 2, half / 10) / half;
    const inside = ([u, , v]: SitePoint): SitePoint => [u * landing, y, v * landing];
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i],
        b = rim[(i + 1) % rim.length];
      if (!a || !b) continue;
      ground.face("path", mat, tint, [0, y, 0], inside(a), inside(b));
      ground.face("path", mat, tint, inside(a), a, b, inside(b));
    }
  }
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
      start = tile.bridge ? half * 0.52 : half,
      stop = cs * 0.5;
    // The surveyed bridge is level up to the wet cell edge. Dry arms meet that deck.
    const strip = (left: number, right: number, c: number, part: string, offset = 0) => {
      const vertex = (u: number, v: number): SitePoint => {
        const height =
          elevation(p, x + (dz * u + dx * v) / cs, z + (-dx * u + dz * v) / cs) + sitePathLiftM;
        const r = (v - start) / (stop - start);
        // Flare the approach sideways to meet the full deck width without
        // moving its dry endpoint uphill or shortening the transition.
        const across = !tile.bridge && n.bridge ? u * (1 + r * (deckHalf / half - 1)) : u;
        return [
          across,
          (tile.bridge
            ? siteBridgeLiftM
            : n.bridge
              ? height * (1 - r) + siteBridgeLiftM * r
              : height) + offset,
          v,
        ];
      };
      const lane = (u: number, v: number) => {
        arm.face(
          part,
          mat,
          c,
          vertex(u, start),
          vertex(u, stop),
          vertex(v, stop),
          vertex(v, start),
        );
      };
      if (left < 0 && right > 0) {
        lane(left, 0);
        lane(0, right);
      } else lane(left, right);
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
          const k = side * half * railOffset,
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
