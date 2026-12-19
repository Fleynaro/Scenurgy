import type { Draft, V } from "@scenurgy/buildings-pack/houses/draft";
import type { GalleryCameraLocation } from "@scenurgy/asset-sdk";
import { fitWell, flight } from "@scenurgy/buildings-pack/architecture";
import type { ShoppingCentre as P } from "./parameters";
import { datum } from "./wings";

/** One rectangular mass before fitting the forward glass arcade. */
export interface Volume {
  /** Stable identifier of this wing or atrium. */ readonly id: string;
  /** Centreline in site metres. */ readonly centre: number;
  /** Span between party lines. */ readonly width: number;
  /** Inner plane of the shopfront. */ readonly front: number;
  /** Number of occupied levels. */ readonly levels: number;
}

/** @param d - Worker survey. @param p - Whole mall.
 * @param v - Centre hall or lateral retail wing. @returns Nothing.
 * Each floor shares its rear cross passage with every adjacent occupied wing.
 * Only wings exceeding the main hall height need an independent stair. */
export function retailFloor(d: Draft, p: P, v: Volume) {
  const { id, centre: x, width: w, front, levels } = v;
  const back = -p.depth / 2,
    depth = front - back,
    left = x - w / 2,
    hall = id === "hall";
  const lobby = Math.min(2.6, Math.max(1.02, depth * 0.18));
  const shaft =
    levels > (hall ? 1 : p.levels)
      ? fitWell(Math.max(p.base, p.storey), depth - lobby - 0.02, Math.min(2.6, w * 0.51))
      : undefined;
  const offset = shaft ? Math.max(-w / 2 + shaft.width / 2 + 0.03, -shaft.width / 2 - 1.42) : 0;
  for (let f = 0; f < levels; f++) {
    const parent = id + ".level" + String(f),
      floor = datum(p, f),
      rise = f ? p.storey : p.base;
    const h = rise - (f + 1 === levels ? 0 : 0.16);
    d.group(parent, "RetailVolume", [x, floor, back + lobby / 2], id);
    const opts = { parent, solid: true };
    const at = (u: number, y: number, t: number): V => [
      x + offset + u,
      floor + y,
      back + lobby + t,
    ];
    // Floor plate and well share the exact same edge coordinates. At grade
    // the foundation already provides the floor, including under the stair.
    const deck = (name: string, a: number, b: number, start: number, end: number) => {
      if (!f || end - start < 0.001 || b - a < 0.001) return;
      d.box(
        parent + "." + name,
        "FloorSlab",
        "stone",
        [(a + b) / 2, floor - 0.08, (start + end) / 2],
        [b - a, 0.16, end - start],
        opts,
      );
    };
    if (shaft) {
      const u = x + offset,
        from = back + lobby,
        to = from + shaft.length;
      deck("landing", left, left + w, back, from);
      deck("far", left, left + w, to, front);
      deck("west", left, u - shaft.width / 2, from, to);
      deck("east", u + shaft.width / 2, left + w, from, to);
      flight(d, parent, shaft, f + 1 === levels ? undefined : rise, at);
    } else deck("plate", left, left + w, back, front);

    // Two banks of shopfronts flank the main aisle. Keep exits on both ends
    // of the aisle and reserve the full width of the well on its own side.
    const lane = Math.min(2.45, w * 0.22);
    for (const s of [-1, 1]) {
      const outside = x + s * (w / 2 - 0.06),
        line = x + s * lane,
        span = Math.abs(outside - line);
      const start = back + lobby + (shaft && s < 0 ? shaft.length + 0.32 : 0);
      const length = front - start - (hall ? 1.56 : 0.3);
      if (span < 2.1 || length < 2.55) continue;
      const count = Math.max(1, Math.floor(length / Math.max(4.6, p.bay)));
      const pitch = length / count;
      for (let i = 0; i <= count; i++) {
        const z = start + i * pitch,
          key = parent + ".bank" + String(s) + "." + String(i);
        d.box(
          key + ".return",
          "Partition",
          "panel",
          [(outside + line) / 2, floor + h / 2, z],
          [span, h, 0.12],
          opts,
        );
        if (i === count) continue;
        const name = key + ".display";
        const opening = Math.min(2.32, pitch * 0.45);
        const centre = z + pitch * (0.42 + 0.16 * d.random(key));
        const head = Math.min(3.12, h - 0.45);
        d.box(
          name + ".band",
          "DoorLintel",
          i % 2 ? "beam" : "trim",
          [line, floor + (head + h) / 2, z + pitch / 2],
          [0.16, h - head, pitch - 0.12],
          opts,
        );
        for (const hand of [-1, 1]) {
          const edge = centre + (hand * opening) / 2,
            end = hand < 0 ? z + 0.06 : z + pitch - 0.06;
          const wide = Math.abs(end - edge),
            zc = (edge + end) / 2;
          d.box(
            name + ".pane" + String(hand),
            "WindowPane",
            "tile",
            [line, floor + head / 2, zc],
            [0.025, head, wide],
            opts,
          );
          d.box(
            name + ".post" + String(hand),
            "DoorJamb",
            "trim",
            [line, floor + head / 2, edge],
            [0.13, head, 0.085],
            opts,
          );
          if (d.level < 2)
            d.box(
              name + ".foot" + String(hand),
              "Skirting",
              "rail",
              [line, floor + 0.09, zc],
              [0.11, 0.18, wide],
              { parent },
            );
        }
      }
    }
    if (d.level < 2) {
      const strips = Math.max(1, Math.floor(depth / 4.2));
      for (let i = 0; i < strips; i++) {
        const z = back + ((i + 0.5) * depth) / strips;
        d.box(
          parent + ".strip" + String(i),
          "CanopyLight",
          "floor",
          [x + (w < 6 ? 0.9 : 0), floor + h - 0.042, z],
          [0.29, 0.084, 2.1],
          { parent },
        );
      }
    }
  }
}

/** @param d - Assembled schedule. @param p - Mall recipe.
 * @param x - Party line. @param front - Wing interior limit.
 * @param inner - Atrium interior limit. @param levels - Wing height in storeys.
 * @param side - Negative west, positive east. @returns Nothing.
 * Seal only the symmetric difference of the two longitudinal sections. */
export function returns(
  d: Draft,
  p: P,
  x: number,
  front: number,
  inner: number,
  levels: number,
  side: number,
) {
  const back = -p.depth / 2;
  const parent = side < 0 ? "west" : "east";
  const seal = (name: string, a: number, b: number, y: number, top: number) => {
    if (b - a < 0.002 || top - y < 0.002) return;
    d.box(
      parent + ".reveal." + name,
      "ExteriorWall",
      "panel",
      [x, (y + top) / 2, (a + b) / 2],
      [0.16, top - y, b - a],
      { parent, solid: true },
    );
  };
  const h = datum(p, p.levels),
    w = datum(p, levels);
  // Keep the passage common but close the backs of adjacent tenants.
  // A short recessed wing can have a shallower lobby than the main hall.
  const link = Math.min(2.6, Math.max(1.02, (Math.min(front, inner) - back) * 0.18));
  const sharedTop = Math.min(w, h);
  for (let f = 0; f < Math.min(p.levels, levels); f++) {
    const start = back + link,
      end = Math.min(front, inner);
    const y = datum(p, f),
      top = datum(p, f + 1);
    const high = top - y - (top < sharedTop ? 0.16 : 0);
    d.box(
      parent + ".party" + String(f),
      "Partition",
      "panel",
      [x, y + high / 2, (start + end) / 2],
      [0.12, high, end - start],
      { parent, solid: true },
    );
  }
  seal("step", back, Math.min(front, inner), Math.min(w, h), Math.max(w, h));
  seal("wing", inner, front, p.plinth, w);
  seal("hall", front, inner, p.plinth, h);
}

/** @param p - Measured mall. @returns Fixed aisle and landing views, inside the envelope. */
export function views(p: P): readonly GalleryCameraLocation[] {
  const x = ((p.leftBays - p.rightBays) * p.bay) / 2,
    back = -p.depth / 2,
    front = -back + p.projection - Math.max(1.82, p.reveal + 0.85);
  const y = p.plinth + 1.53;
  return [
    {
      id: "arcade",
      label: "Shopping arcade",
      description: "Tenant display bays towards the cross passage",
      eye: [x + 0.35, y, front - 0.32],
      target: [x - 0.42, y + 0.16, back + 0.44],
      fov: 1.32,
      owners: ["hall.base"],
    },
    {
      id: "landing",
      label: "Cross passage",
      description: "Tenant returns and glazed entry",
      eye: [x + 0.69, y, back + 0.59],
      target: [x - 0.55, y + 0.48, front],
      fov: 1.39,
      owners: ["hall.base"],
    },
  ];
}
