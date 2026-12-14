import type { Draft, V } from "../houses/draft";
import type { Hall } from "./plan";

/** Fixed access vocabulary shared by both enclosed and open yard structures. */
export const accessTypes = [
  "TransferBridge",
  "BridgeDeck",
  "BridgeRail",
  "BridgePost",
  "BridgeTruss",
  "BridgeGlazing",
  "BridgePanel",
  "BridgeCanopy",
  "Pier",
  "ExteriorStair",
  "StairLanding",
  "StairTread",
  "StairStringer",
  "Handrail",
  "GuardPost",
];

/** @param d - One scheduled detail level. @param a - Hall to the west.
 * @param b - Next hall to the east. Endpoints follow the actual clear wall
 * lines. The elbows are one continuous strip, avoiding coplanar deck overlaps.
 * Rails follow only the exposed edges. Turning the corner never requires
 * stepping through a guard or through the side of a glazing panel. */
function bridge(d: Draft, a: Hall, b: Hall) {
  const { p } = a,
    y = a.linkFloor * p.storeyHeight,
    w = p.linkWidth,
    r = w / 2;
  const x0 = a.x + a.p.width / 2,
    x1 = b.x - b.p.width / 2,
    mid = (x0 + x1) / 2;
  const lo = Math.min(a.z, b.z) - r,
    hi = Math.max(a.z, b.z) + r;
  const parent = a.id + ".link",
    opts = { parent, solid: true };
  d.group(parent, "TransferBridge", [mid, y, (hi + lo) / 2], "building");
  const covered = p.linkSkin !== "open",
    truss = p.linkSkin === "truss";
  /** @param key - Section along the route. @param x - Left edge.
   * @param z - Rear edge. @param width - East span. @param depth - North span.
   * The deck surface meets the finished floor exactly. A 2.8 m interior
   * height keeps top chords clear of the 2.6 m portal and upper-floor slab. */
  function deck(key: string, x: number, z: number, width: number, depth: number) {
    const cx = x + width / 2,
      cz = z + depth / 2;
    d.box(parent + key, "BridgeDeck", "floor", [cx, y - 0.11, cz], [width, 0.22, depth], opts);
    if (covered)
      d.box(
        parent + key + ".cap",
        "BridgeCanopy",
        "roof",
        [cx, y + 2.88, cz],
        [width, 0.16, depth],
        opts,
      );
  }
  /** @param key - Exposed run identifier. @param x - Starting abscissa.
   * @param z - Starting depth. @param dx - Run along X. @param dz - Run along Z.
   * Only one run component is positive. Use the same centreline for trusses,
   * glass and rails. The number of bays remains independent of the render level. */
  function edge(key: string, x: number, z: number, dx: number, dz: number) {
    const id = parent + key,
      length = dx + dz;
    if (length < 0.002) return;
    const height = covered ? 2.8 : 1.08,
      bays = Math.ceil(length / 3.6);
    const pt = (t: number, rise: number): V => [x + dx * t, y + rise, z + dz * t];
    if (!truss && covered) {
      const glass = p.linkSkin === "glass";
      d.beam(
        id + ".skin",
        glass ? "BridgeGlazing" : "BridgePanel",
        glass ? "glass" : "panel",
        pt(0, 1.4),
        pt(1, 1.4),
        2.8,
        0.07,
        opts,
      );
    }
    d.beam(
      id + ".top",
      "BridgeRail",
      "accent",
      pt(0, height - 0.05),
      pt(1, height - 0.05),
      0.1,
      0.12,
      opts,
    );
    if (d.level < 2)
      d.beam(id + ".rail", "BridgeRail", "rail", pt(0, 0.57), pt(1, 0.57), 0.07, 0.08, opts);
    for (let i = 0; i <= bays; i++) {
      const k = id + "." + String(i),
        t = i / bays;
      if (d.level < 2 || !i || i === bays)
        d.box(k, "BridgePost", "trim", pt(t, height / 2), [0.105, height, 0.105], opts);
      if (truss && i < bays && d.level < 2)
        d.beam(
          k + ".web",
          "BridgeTruss",
          "panel",
          pt(t, i % 2 ? 0 : height),
          pt((i + 1) / bays, i % 2 ? height : 0),
          0.15,
          0.14,
          { parent },
        );
    }
  }
  const run = mid - r - x0;
  deck(".west", x0, a.z - r, run, w);
  deck(".turn", mid - r, lo, w, hi - lo);
  deck(".east", mid + r, b.z - r, run, w);
  // A U-shaped exposed edge runs from each doorway to the opposite corner.
  // The central strip has precisely one w-wide cut in each long edge.
  for (const s of [-1, 1]) {
    const west = s === -1,
      z = west ? a.z : b.z,
      x = mid + s * r;
    edge(west ? ".left" : ".right", x, z - r > lo + 0.001 ? lo : z + r, 0, hi - lo - w);
    for (const side of [-1, 1])
      edge(
        (west ? ".w" : ".e") + (side < 0 ? "b" : "f"),
        west ? x0 : mid + r,
        z + side * r,
        run,
        0,
      );
    edge(west ? ".back" : ".front", mid - r, west ? lo : hi, w, 0);
  }
  if (y > 0) {
    // Carry long transfers in the centre of the width, entirely below the
    // clear walking plane. The short spans bear directly on the two hall walls.
    const bays = Math.ceil((hi - lo - w) / 8);
    for (let i = 0; i <= bays; i++) {
      if (!bays && x1 - x0 < 8) break;
      const at = lo + r + ((hi - lo - w) * i) / Math.max(1, bays);
      d.box(
        parent + ".base" + String(i),
        "Pier",
        "stone",
        [mid, (y - 0.22) / 2, at],
        [0.46, y - 0.22, 0.46],
        opts,
      );
    }
  }
}

/** @param d - Current detail request. @param hall - Western end of the site.
 * Pair half-flights to keep a fixed footprint at any floor count. On a
 * single-storey shell this becomes an independent maintenance lookout,
 * accessible from the yard without fabricating an upper-floor opening. */
function escapeStair(d: Draft, hall: Hall) {
  const { x, z, p } = hall,
    wall = x - p.width / 2;
  const count = hall.linkFloor || 1,
    rise = hall.linkFloor ? p.storeyHeight : Math.min(4, p.storeyHeight * 0.68);
  const yMax = count * rise,
    n = Math.ceil(rise / 0.36),
    step = rise / (2 * n),
    run = n * p.stairRun;
  const near = wall - 1.95,
    far = near - run,
    outer = far - 1.5;
  const parent = hall.id + ".escape",
    opts = { parent, solid: true };
  d.group(parent, "ExteriorStair", [near, yMax, z], hall.id);
  // Walkers turn in a 1.5 m square beyond each flight, not inside its run.
  for (let i = 0; i <= 2 * count; i++) {
    const id = parent + ".l" + String(i),
      out = i % 2 === 0;
    const y = (i * rise) / 2,
      from = out ? near : far,
      to = out ? far : near;
    const min = out ? near : outer,
      max = out ? wall : far;
    d.box(
      id,
      "StairLanding",
      "metal",
      [(min + max) / 2, y - 0.08, z],
      [max - min, 0.16, 2.8],
      opts,
    );
    for (const s of [-1, 1]) {
      d.box(
        id + ".rail" + String(s),
        "Handrail",
        "accent",
        [(min + max) / 2, y + 1, z + s * 1.36],
        [max - min, 0.09, 0.09],
        opts,
      );
    }
    if (!out || (i > 0 && i !== 2 * hall.linkFloor))
      d.box(
        id + ".stop",
        "Handrail",
        "accent",
        [out ? wall - 0.55 : outer, y + 1, z],
        [0.09, 0.09, 2.8],
        opts,
      );
    if (i === 2 * count) break;
    const sign = out ? -1 : 1,
      lane = z + sign * 0.68;
    // Near has separate tread contacts. Other recipes show the inclined
    // stringer using a slot already present on the finest level.
    if (!d.level)
      for (let j = 0; j < n; j++)
        d.box(
          id + ".t" + String(j),
          "StairTread",
          "metal",
          [from + sign * (j + 0.5) * p.stairRun, y + (j + 1) * step - 0.04, lane],
          [p.stairRun, 0.08, 1.28],
          opts,
        );
    d.beam(
      id + ".bed",
      "StairStringer",
      "panel",
      [from, y - 0.03, lane],
      [to, y + rise / 2 - 0.03, lane],
      0.16,
      1.26,
      { parent },
    );
    for (const side of [-1, 1]) {
      if (d.level === 2 && side !== sign) continue;
      const rz = lane + side * 0.62;
      d.beam(
        id + ".hand" + String(side),
        "Handrail",
        "accent",
        [from, y + 1, rz],
        [to, y + rise / 2 + 1, rz],
        0.08,
        0.08,
        opts,
      );
      if (!d.level)
        for (let k = 0; k <= 3; k++)
          d.box(
            id + ".p" + String(side) + "." + String(k),
            "GuardPost",
            "rail",
            [from + ((to - from) * k) / 3, y + (rise * k) / 6 + 0.5, rz],
            [0.06, 1.04, 0.06],
            { parent },
          );
    }
  }
  for (const [i, u] of [wall - 0.62, near, far, outer].entries())
    for (const side of [-1, 1]) {
      const top = yMax + 1 - (i >= 2 ? rise / 2 : 0);
      d.box(
        parent + ".c" + String(i) + "." + String(side),
        "Pier",
        "panel",
        [u, top / 2, z + side * 1.34],
        [0.14, top, 0.14],
        opts,
      );
    }
}

/** @param d - Stock schedule. @param halls - Ordered row including its link reservations.
 * No bridge is added across a disabled opening, even between touching wings. */
export function access(d: Draft, halls: readonly Hall[]) {
  for (const [i, h] of halls.entries()) {
    const next = halls[i + 1];
    if (next && h.right && next.left) bridge(d, h, next);
    if (!i && h.p.escape) escapeStair(d, h);
  }
}
