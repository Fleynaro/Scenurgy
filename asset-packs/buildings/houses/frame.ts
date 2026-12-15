import type { Draft, V } from "./draft";
import type { House } from "./parameters";

/** All rings here are clockwise as viewed from above, starting on the street side. */
type Point = readonly [number, number];

/**
 * @param floors - Designed occupancy, before construction.
 * @param unfinished - Independent missing work, not weathering or abandonment.
 * @returns Fractional number of erected storeys, including an active pour.
 * At four-fifths of the programme the roof deck is complete. The remaining
 * time goes to blockwork, not to stretching the height of an existing storey.
 * Quantise only round-off around integral decks, never the user's parameter.
 */
export function erected(floors: number, unfinished: number) {
  const n = Math.min(1, (1 - unfinished) / 0.8) * floors;
  return Math.abs(Math.round(n) - n) < 1e-8 ? Math.round(n) : n;
}

/** One section-local working elevation. The slab below is already in place. */
interface Lift {
  readonly ring: readonly Point[];
  readonly parent: string;
  readonly y: number;
  readonly storeyHeight: number;
  readonly slabDepth: number;
  readonly floor: number;
  readonly floors: number;
  readonly unfinished: number;
}

/**
 * @param d - Same local survey and substrate inventory used by finished façades.
 * @param lift - One level's actual footprint and grade, in metres.
 * Sills and piers spread from the lower decks while the top lift remains open.
 * The leading bay at grade keeps a delivery opening. Every vertex belongs to
 * the edge starting there, so there are never two columns at a shared corner.
 */
export function frame(d: Draft, lift: Lift) {
  const { ring, parent, y, floor, floors, storeyHeight, slabDepth, unfinished } = lift;
  const progress = Math.min(1, erected(floors, unfinished) - floor);
  const stock = { parent, solid: true };
  const tall = (storeyHeight - slabDepth) * progress;
  // A 30 mm minimum avoids zero-thickness contact boxes near an integral deck.
  // A 100% unfinished site still gets a true slab (no protruding frame).
  if (tall < 0.03) return;
  const size = floors > 3 ? 0.36 : 0.26;
  const fill = Math.max(0, Math.min(1, (1 - unfinished - 0.25 - (0.43 * floor) / floors) / 0.31));
  const cx = ring.reduce((sum, [x]) => sum + x, 0) / ring.length;
  const cz = ring.reduce((sum, [, z]) => sum + z, 0) / ring.length;
  // A central shear core leaves the entrance and the open sides legible in silhouette.
  const radius = ring.reduce((r, [x, z]) => Math.min(r, Math.hypot(x - cx, z - cz)), Infinity);
  const core = Math.min(3.6, Math.max(1.6, 0.4 * radius));
  d.box(
    parent + ".core",
    "WallPier",
    "stone",
    [cx, y + tall / 2, cz],
    [core, tall, core * 0.67],
    stock,
  );
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length];
    if (!b) throw Error("Open structural ring");
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      length = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil(length / (floors > 3 ? 5.5 : 4.5)));
    const pitch = length / n;
    const rot = Math.atan2(-dz, dx);
    const at = (x: number, h: number): V => [
      a[0] + (dx * x) / length,
      y + h,
      a[1] + (dz * x) / length,
    ];
    for (let j = 0; j < n; j++) {
      const id = parent + ".e" + String(i) + ".bay" + String(j);
      const start = j * pitch;
      const [x, , z] = at(start, 0);
      d.box(id + ".post", "Column", "stone", [x, y + tall / 2, z], [size, tall, size], stock);
      if (progress < 1 && d.level === 0) {
        // Exposed starters at the current lift stop at the designed column head.
        const bar = Math.min(0.68, storeyHeight - slabDepth - tall);
        if (bar > 0.05)
          for (const sign of [-1, 1])
            d.box(
              id + (sign < 0 ? ".west" : ".east"),
              "Baluster",
              "rail",
              [x + sign * size * 0.3, y + tall + bar / 2, z],
              [0.024, bar, 0.024],
              { parent },
            );
      }
      if (progress < 1 || pitch < size + 0.52) continue;
      const mid = start + pitch / 2;
      const gap = pitch - size;
      const entrance = floor === 0 && i === 0 && j === Math.floor(n / 2);
      const closed = !entrance && fill > d.random(id + ".infill");
      if (closed) {
        // Partial-height brick wall, deep reveals and a genuine hole, not a black decal.
        const sill = Math.min(0.86, tall * 0.3);
        const jamb = Math.max(0.14, Math.min(gap * 0.23, 1.18));
        d.box(id + ".sill", "Spandrel", "brick", at(mid, sill / 2), [gap, sill, 0.19], {
          ...stock,
          rotateY: rot,
        });
        for (const sign of [-1, 1])
          d.box(
            id + (sign < 0 ? ".left" : ".right"),
            "WallPier",
            "brick",
            at(mid + (sign * (gap - jamb)) / 2, (tall + sill) / 2),
            [jamb, tall - sill, 0.19],
            { ...stock, rotateY: rot },
          );
        const lintel = 0.28;
        d.box(
          id + ".lintel",
          "Lintel",
          "stone",
          at(mid, tall - lintel / 2),
          [gap - 2 * jamb, lintel, 0.19],
          { ...stock, rotateY: rot },
        );
      } else if (d.level < 2 && floor > 0) {
        // Provisional rails on exposed higher decks. Near adds the kick board.
        d.box(id + ".guard", "Handrail", "accent", at(mid, 1.04), [gap, 0.105, 0.09], {
          parent,
          rotateY: rot,
        });
        if (!d.level) {
          d.box(id + ".toe", "Joist", "wood", at(mid, 0.1), [gap, 0.2, 0.065], {
            parent,
            rotateY: rot,
          });
          d.box(id + ".rail", "Handrail", "metal", at(mid, 0.53), [gap, 0.058, 0.053], {
            parent,
            rotateY: rot,
          });
        }
      }
    }
  }
}

/** @param d - Native local draft. @param p - Admitted house specification.
 * The same plinth and floor heights carry across the hand-off to the finished house.
 * No upper deck appears until the entire storey immediately below is erected. */
export function houseFrame(d: Draft, p: House) {
  const x = p.width / 2 - 0.21,
    z = p.depth / 2 - 0.21;
  const ring: Point[] = [
    [-x, z],
    [x, z],
    [x, -z],
    [-x, -z],
  ];
  const stop = erected(p.floors, p.unfinished);
  for (let floor = 0; floor <= Math.floor(stop); floor++) {
    const parent = "frame.f" + String(floor),
      y = p.plinth + floor * p.storeyHeight;
    const slabDepth = 0.22,
      thickness = floor ? slabDepth : Math.max(0.08, p.plinth);
    d.group(parent, "Storey", [0, y, 0]);
    d.box(
      parent + ".slab",
      floor ? "FloorSlab" : "Foundation",
      "stone",
      [0, y - thickness / 2, 0],
      [p.width, thickness, p.depth],
      { parent, solid: true },
    );
    frame(d, { ...p, ring, parent, y, slabDepth, floor });
  }
}
