import { sitePathLiftM, type Cell, type SitePlan, type SiteTile } from "../../site/model";
import { footways, pavingTint } from "./street-section";
import { pavedSill } from "./shell";
import { hasFrontage } from "./frontage";
import { roadBed } from "./roadbed";
import { runnelAt } from "./runnel";
import { contourField, type ContourField } from "./contour";
import { spillReaches } from "./cascade";
import {
  deckChamfer,
  roadSection,
  roadSurface,
  type RoadSectionProfile,
} from "../../site/road-profile";
import { beam, slab } from "./solids";
import type { SiteStockRegistry } from "./stock";
import type { Stock } from "./stream";
import { mix, noise, type SitePoint } from "./stream";
import { rock, tree } from "./vegetation";
import type { SiteGroundProvider } from "../../site/relief";
import { woodland } from "./woodland";

import { metres, sample, terrainQuad, shoreEdge, type GroundSample } from "./terrain-surface";
export { metres } from "./terrain-surface";

/** Piecewise-planar (not bilinear) sampling on an unsplit dry tile. @param p - Survey.
 * @param x - Fractional column. @param z - Fractional row. @returns Local elevation. */
export function elevation(p: SitePlan, x: number, z: number): number {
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
/** @param plan - Independently accepted final survey, including historic reservations.
 * @param registry - Exact signed edition bound to this survey.
 * @returns A one-byte-per-quad mask, allocated ONLY when a provider replaces its
 * own pad. Rows are sliced after this decision, so a partial display cannot put
 * a lid back on a shaft owned by a different strip. Every retired face is bounded
 * by dry, occupied, same-height vertices. Roads, bridges or unknowns fail closed. */
function joints(plan: SitePlan, registry: SiteStockRegistry): Uint8Array | undefined {
  const n = plan.size;
  let mask: Uint8Array | undefined;
  for (const item of plan.placed) {
    if (!registry.form(item.form)?.groundJoint) continue;
    const [x, z] = item.at;
    const rx = ((item.turn % 2 ? item.depth : item.width) - 1) / 2,
      rz = ((item.turn % 2 ? item.width : item.depth) - 1) / 2;
    if (
      item.bay ||
      item.joint ||
      item.support !== "land" ||
      !Number.isInteger(rx) ||
      !Number.isInteger(rz) ||
      Math.min(rx, rz) < 1 ||
      x - rx < 0 ||
      z - rz < 0 ||
      x + rx >= n ||
      z + rz >= n
    )
      throw Error("Unsupported terrain joint");
    mask ??= new Uint8Array(n * n);
    for (let row = z - rz; row <= z + rz; row++)
      for (let col = x - rx; col <= x + rx; col++) {
        const i = row * n + col;
        const t = plan.tiles[i];
        if (
          !t ||
          t.water ||
          t.road ||
          t.bridge ||
          t.excluded ||
          t.y !== item.y ||
          t.vegetation !== 0 ||
          t.rock !== 0
        )
          throw Error("Terrain joint lost dry support");
        if (row < z + rz && col < x + rx) {
          if (mask[i]) throw Error("Overlapping terrain joints");
          mask[i] = 1;
        }
      }
  }
  return mask;
}

/** Emit surveyed ground, water and the closed exterior profile for rows [begin,end).
 * @param s - Global frame. @param p - Placed and verified survey. @param begin - Inclusive row.
 * @param end - Exclusive row. @param registry - Checked provider/rim declarations. */
export function land(
  s: Stock,
  p: SitePlan,
  begin: number,
  end: number,
  registry: SiteStockRegistry,
): void {
  const mask = joints(p, registry);
  const contour = registry.landscape?.contour;
  const contours = contourField(p, contour);
  // Only retained interior drops carry a surveyed hydrograph. A signed
  // continuation, half-pitch rim or bed cut never receives this treatment.
  const falls = registry.landscape?.cascade && spillReaches(p);
  const finish = registry.landscape?.finish;
  // Only the new ground-joint edition needs an exterior profile deep enough
  // for subterranean chambers. Preserve the historical frame everywhere else.
  const floor = -Math.max(mask ? 5 : 0.45, p.cellSize * 0.66);
  for (let z = begin === 0 ? -1 : begin; z < end; z++)
    for (let x = -1; x < p.size; x++) {
      if (mask && x >= 0 && z >= 0 && mask[z * p.size + x]) continue;
      const x0 = Math.max(-0.5, x),
        z0 = Math.max(-0.5, z),
        x1 = Math.min(p.size - 0.5, x + 1),
        z1 = Math.min(p.size - 0.5, z + 1);
      const drainage = registry.landscape?.drainage;
      const a = sample(x0, z0, p, finish, 0, 0, drainage, contour),
        b = sample(x0, z1, p, finish, 0, 0, drainage, contour),
        c = sample(x1, z1, p, finish, 0, 0, drainage, contour),
        d = sample(x1, z0, p, finish, 0, 0, drainage, contour);
      const seed = (noise(p.seed, x, z) * 0x7fffffff) | 0;
      const bed = roadBed(p, x, z);
      terrainQuad(
        s,
        a,
        b,
        c,
        d,
        bed,
        falls && x >= 0 && z >= 0 ? falls.get(x + p.size * z) : undefined,
        contours?.(x, z),
        runnelAt(registry.landscape?.runnel, p.seed, x, z),
      );
      const edge = (u: GroundSample, v: GroundSample) => {
        const points = shoreEdge(
          u,
          v,
          bed,
          [b, c, d].some((p) => p.field * a.field < 0),
        );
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
 * @param z - Row. @param tile - Measured station. @param keyCell - Optional signed seed address.
 * @param finish - Pinned palette and scatter tier; absent for the historical field.
 * @param contours - Same local dry fan used by the actual support mesh.
 * @param seat - Base dry elevation before a fan displacement. A signed
 * installation may need the same half-cells as its clipped ground.
 * @param crownFit - Optional metric slope response of the installed tree cohort.
 * @param crownFan - Direction-aware growth where the incident facets are known.
 * @param rockBurial - Optional embedment on the same complete dry facets.
 * @param bladeSeat - Optional position-aware grass strip contact.
 * @param bankSeat - Optional dry mineral support beside a hydraulic cut. */
export function cover(
  s: Stock,
  p: SitePlan,
  x: number,
  z: number,
  tile: SiteTile,
  keyCell: Cell = [x, z],
  finish?: SiteGroundProvider["finish"],
  contours?: ContourField,
  seat = elevation,
  crownFit?: number,
  crownFan?: SiteGroundProvider["crownFan"],
  rockBurial?: number,
  bladeSeat?: SiteGroundProvider["bladeSeat"],
  bankSeat?: SiteGroundProvider["bankSeat"],
): void {
  if (finish) {
    woodland(
      s,
      p,
      x,
      z,
      tile,
      keyCell,
      seat,
      finish,
      contours,
      crownFit,
      crownFan,
      rockBurial,
      bladeSeat,
      bankSeat,
    );
    return;
  }
  const cs = p.cellSize,
    draw = (n: number) => noise(p.seed + n, ...keyCell);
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
 * @param p - Verified plan. @param x - Column. @param z - Row. @param tile - Road and support flags.
 * @param frontages - Read-only entrances in this station frame. @param keyCell - Signed seed address.
 * @param armOnly - Extend one missing rim arm without replacing the immutable hub.
 * @param gradeFronts - Members which have no raised landing. Their access arms
 * must meet bare ground without a step at the outer edge of the reservation.
 * @param sills - Shared endpoint heights for paved shell approaches only.
 * @param profile - Exact survey stock profile. Exterior extensions add dry hubs or arms only.
 * @param sidewalk - Previously admitted hardscape on signed stations only.
 * @param crossAxis - Signed bilateral public link receiving a sloped walk. */
export function road(
  s: Stock,
  p: SitePlan,
  x: number,
  z: number,
  tile: SiteTile,
  frontages: ReadonlySet<string>,
  keyCell: Cell = [x, z],
  armOnly?: Cell,
  gradeFronts?: ReadonlySet<string>,
  sills?: ReadonlyMap<string, number>,
  profile?: RoadSectionProfile,
  sidewalk = false,
  crossAxis?: 0 | 1,
): void {
  const cs = p.cellSize,
    { post, railOffset, pathHalf, deckHalf } = roadSection(cs),
    half = tile.bridge ? deckHalf : pathHalf,
    deck = p.style.period > 0.6 ? "metal" : "wood";
  const dirt = mix(0xc2aa7a, 0xb6aa8d, noise(p.seed, ...keyCell) * 0.22),
    paved = p.style.period > 0.39;
  const y = roadSurface(tile.y, tile.bridge),
    ground = s.child([metres(x, p), 0, metres(z, p)]);
  const mat = tile.bridge ? deck : paved ? "stone" : "earth",
    tint = tile.bridge
      ? deck === "wood"
        ? 0x98734f
        : 0x80918c
      : sidewalk
        ? pavingTint.lane
        : paved
          ? 0x8f9387
          : dirt;
  if (!armOnly && tile.bridge)
    slab(
      ground,
      "bridge-deck",
      mat,
      tint,
      [0, y - 0.066, 0],
      half * 2,
      0.066,
      half * 2,
      deckChamfer(half, profile),
    );
  else if (!armOnly) {
    ground.face(
      "path",
      mat,
      tint,
      [-half, y, -half],
      [-half, y, half],
      [half, y, half],
      [half, y, -half],
    );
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
  if (sidewalk) {
    if (tile.bridge || armOnly || !paved) throw Error("Footway on an ineligible section");
    let roads = 0,
      arms = 0;
    for (const [dx, dz] of dirs) {
      const bit = 1 << (dx === 0 ? (dz > 0 ? 0 : 2) : dx > 0 ? 1 : 3);
      arms |= bit;
      if (p.tiles[(z + dz) * p.size + x + dx]?.road) roads |= bit;
    }
    // The square hub remains level. On the two graded arms continue
    // its rim-to-rim plane all the way across the kerb and the shoulder.
    // The old flat walk does not consult any extra neighbouring sample.
    const corner = (u: number, v: number): SitePoint => {
      if (crossAxis === undefined) return [u, y, v];
      const d = crossAxis === 0 ? u : v;
      if (Math.abs(d) <= half) return [u, y, v];
      const peer = p.tiles[z * p.size + x + Math.sign(d) * (crossAxis === 0 ? 1 : p.size)];
      // At either junction the transverse stops at the preserved public
      // axis. Its closed outer half has no peer and stays flat.
      if (!peer?.road) return [u, y, v];
      const slope = (roadSurface(peer.y, false) - y) / (cs - 2 * half);
      return [u, y + slope * (Math.abs(d) - half), v];
    };
    footways(cs, keyCell[0], keyCell[1], roads, arms, ({ part, tint: shade, x0, x1, z0, z1 }) => {
      ground.face(
        part,
        "stone",
        shade,
        corner(x0, z0),
        corner(x0, z1),
        corner(x1, z1),
        corner(x1, z0),
      );
    });
  }
  for (const [dx, dz] of dirs) {
    if (armOnly && (armOnly[0] !== dx || armOnly[1] !== dz)) continue;
    const nx = x + dx,
      nz = z + dz,
      n = p.tiles[nz * p.size + nx];
    if (!n) continue;
    const arm = ground.child([0, 0, 0], Math.atan2(dx, dz)),
      start = half,
      stop = cs * 0.5;
    const peerHalf = n.bridge ? deckHalf : pathHalf;
    const reach = cs - half - peerHalf;
    const key = n.road ? undefined : [x, z, dx, dz].join(",");
    const tapered = key !== undefined && gradeFronts?.has(key);
    const sill = key === undefined ? undefined : sills?.get(key);
    const peerY = n.road ? roadSurface(n.y, n.bridge) : tile.y + sitePathLiftM;
    // Both arms interpolate on the same rim-to-rim plane and meet exactly at
    // the shared boundary. The cross-section also widens continuously to the deck.
    const strip = (left: number, right: number, c: number, part: string, offset = 0) => {
      const vertex = (u: number, v: number): SitePoint => {
        const r = (v - start) / reach;
        // A 45 mm ledge is larger than one legal half-step. Meet the
        // exterior collar at zero rise instead, keeping the hub unchanged.
        const height =
          sill !== undefined
            ? y + (sill - y) * ((v - start) / (stop - start))
            : tapered
              ? y - sitePathLiftM * ((v - start) / (stop - start))
              : y + (peerY - y) * r;
        return [u * (1 + r * (peerHalf / half - 1)), height + offset, v];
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
    strip(
      -half,
      half,
      sidewalk && !n.road ? pavingTint.walk : tint,
      tile.bridge ? "bridge-deck" : "path",
    );
    if (tile.bridge) {
      const pitch = Math.min(0.37, cs * 0.15),
        boards = Math.max(2, Math.ceil((stop - start) / pitch));
      for (let i = 0; i < boards && n.bridge; i++) {
        const t = start + ((i + 0.5) * (stop - start)) / boards;
        slab(
          arm,
          "deck-plank",
          deck,
          mix(tint, 0xdec59c, (i % 3) * 0.055),
          [0, y - 0.083, t],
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
/** @param s - Global frame. @param p - Plan. @param begin - First decoration row.
 * @param end - Exclusive end. @param registry - Installed landing contracts. */
export function surfaceFeatures(
  s: Stock,
  p: SitePlan,
  begin: number,
  end: number,
  registry: SiteStockRegistry,
): void {
  const contours = contourField(p, registry.landscape?.contour);
  const fronts = new Set<string>(),
    gradeFronts = new Set<string>();
  let sills: Map<string, number> | undefined;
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
    const key = [
      o.at[0] + delta[0] * offset,
      o.at[1] + delta[1] * offset,
      -delta[0],
      -delta[1],
    ].join(",");
    fronts.add(key);
    const recipe = registry.form(o.form);
    if (recipe?.groundJoint) gradeFronts.add(key);
    if (recipe?.approaches === "opposed/v1") {
      // Taper a separate road arm into the opposite graded threshold.
      // Merely drawing a reverse doorway would leave the full ledge.
      const reverse = [
        o.at[0] - delta[0] * offset,
        o.at[1] - delta[1] * offset,
        delta[0],
        delta[1],
      ].join(",");
      fronts.add(reverse);
      gradeFronts.add(reverse);
    }
    if (o.pavedEntry && recipe?.pavedSill && hasFrontage(o, p)) {
      const sill = pavedSill(o, p.cellSize);
      if (!sill) throw Error("Unverified shell access");
      (sills ??= new Map()).set(key, o.y + sill.boundary);
    }
  }
  for (let z = begin; z < end; z++)
    for (let x = 0; x < p.size; x++) {
      const tile = p.tiles[z * p.size + x];
      if (!tile) throw Error("Missing site tile");
      cover(
        s,
        p,
        x,
        z,
        tile,
        undefined,
        registry.landscape?.finish,
        contours,
        elevation,
        registry.landscape?.crownFit,
        registry.landscape?.crownFan,
        registry.landscape?.rockBurial,
        registry.landscape?.bladeSeat,
        registry.landscape?.bankSeat,
      );
      if (tile.road)
        road(
          s,
          p,
          x,
          z,
          tile,
          fronts,
          undefined,
          undefined,
          gradeFronts,
          sills,
          registry.roadProfile,
        );
    }
}
