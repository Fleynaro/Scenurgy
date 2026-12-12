import { mix } from "./layout";
import { sideID, sides, tag, type V, type Ship, type Paint, type Pen } from "./mesh";

// The walkable deck has a 70 mm structural roof, not a percentage of
// floor height. A proportional rim can hang *below* an otherwise valid
// doorway. Use this datum for physical contacts, the soffit and the visible
// outside rim, with the near liner a millimetre below to avoid z-fighting.
// Convert integer millimetres just once so the existing 0.071 m pose
// pins remain bit-identical when a detached v1 recipe is revalidated.
const deckheadMm = 70;
const deckhead = deckheadMm / 1000;
const soffit = (deckheadMm + 1) / 1000;
/** @param ship - Analytic vessel. @param i - Deck index from the weather deck.
 * @returns Where to land the next level. Ratios are evaluated once against
 * the original footprint: adding floors does not exponentially shrink a cabin. */
export function tier({ p, d }: Ship, i: number) {
  const u = i / Math.max(1, p.decks - 1),
    length = d.room * (1 - (u * p.setback) / 100),
    half = (d.span * (1 - (u * p.taper) / 100)) / 2,
    z = d.mid + (d.room - length) * (p.sweep / 100 - 0.5),
    y = p.freeboard + i * p.floorHeight;
  return { half, z, y, length, aft: z - length / 2, fore: z + length / 2 };
}
/** @param ship - Static fabrication. The lowest deck is an empty room.
 * Higher tiers are hollow-looking exterior galleries, not false promises of
 * habitable storeys. An actual doorway has no glass, sill or hidden blocker. */
export function house(ship: Ship) {
  const { p, d } = ship;
  if (!p.decks) return;
  const w = d.span / 2,
    h = p.floorHeight,
    y = p.freeboard;
  ship.add("house", "Deckhouse", [0, y, d.mid]);
  for (const s of sides) {
    const at: V = [s * (w - p.lining / 2), y + h / 2, d.mid];
    const id = "house." + sideID(s);
    // Only the lowest tier has a human-scale interior. Full thickness is
    // represented in the contact shell; reveal reeds follow it on the inside.
    wall(ship, id, [s * w, y, d.aft], [s * w, y, d.fore], [s, 0, 0], p.windows, 0);
    ship.solid(id, at, [p.lining, h, d.room]);
    endWall(ship, s);
  }
  ship.solid("house", [0, y + h - deckhead / 2, d.mid], [d.span, deckhead, d.room]);
  if (p.interior) interior(ship);
  for (let i = 0; i < p.decks; i++) gallery(ship, i);
}
/** @param ship - Shared preflight. @param s - -1 aft; +1 forward.
 * Walls stop at the two jambs. The lintel starts at full clear height.
 * No door panel is placed over the opening on coarse representations. */
function endWall(ship: Ship, s: number) {
  const { p, d } = ship,
    end = s < 0 ? "aft" : "fore",
    z = s < 0 ? d.aft : d.fore,
    id = "house." + end,
    y = p.freeboard,
    w = d.span / 2,
    thick = p.lining,
    h = p.floorHeight;
  if (!p.interior || (p.entrance !== end && p.entrance !== "through")) {
    wall(ship, id, [-w, y, z], [w, y, z], [0, 0, s], p.panes, 0);
    ship.solid(id, [0, y + h / 2, z - (s * thick) / 2], [d.span, h, thick]);
    return;
  }
  const door = d.doorX,
    j = p.doorWidth / 2,
    height = p.doorHeight;
  ship.add(id, "Threshold", [door, y, z]);
  ship.ports.push({ id, at: [door, y, z], kind: "entry", axis: s < 0 ? 1 : -1 });
  // Door coordinates describe clear space, NOT nominal frame dimensions.
  // Trim grows into the wall so a requested 90 cm passage stays 90 cm.
  for (const side of sides) {
    const a = door + side * j,
      b = side * w,
      at: V = [(a + b) / 2, y + height / 2, z - (s * thick) / 2],
      size: V = [Math.abs(b - a), height, thick],
      post = id + "." + sideID(side);
    ship.box(post, "Jamb", "house", at, size);
    ship.solid(post, at, size);
    ship.box(
      post + ".trim",
      "DoorTrim",
      "trim",
      [a + (side * p.coaming) / 2, y + height / 2, z],
      [p.coaming, height, thick * 2 + 0.025],
      1,
    );
  }
  const head: V = [0, y + (h + height) / 2, z - (s * thick) / 2],
    size: V = [2 * w, h - height, thick];
  ship.box(id + ".head", "Header", "house", head, size);
  ship.solid(id + ".head", head, size);
  ship.box(
    id + ".trim",
    "DoorTrim",
    "trim",
    [door, y + height + p.coaming / 2, z],
    [2 * j + 2 * p.coaming, p.coaming, thick * 2 + 0.025],
    1,
  );
}
/** @param ship - Stock and station solver. No furnishing, navigation node
 * or interior collision mesh is necessary: the weather deck supports the
 * entire route. Everything below is near-only. In particular, the loop over
 * boards and ribs runs inside the gated callback, never on a far build. */
function interior(ship: Ship) {
  const { p, d } = ship,
    y = p.freeboard,
    h = p.floorHeight,
    w = d.span / 2 - p.lining,
    a = d.aft + p.lining,
    b = d.fore - p.lining;
  ship.add("house.room", "Lining", [0, y, d.mid]);
  ship.add(
    "house.room.floor",
    "Floorboards",
    [0, y, d.mid],
    ["deck", ...(p.deckBoards ? ["rope" as const] : [])],
    (m) => {
      const n = Math.max(1, p.deckBoards),
        seam = Math.min((w / n) * 0.09, 0.012);
      for (let i = 0; i < n; i++) {
        const l = mix(-w, w, i / n),
          r = mix(-w, w, (i + 1) / n),
          cut = i < n - 1 ? r - seam : r;
        const run = (paint: Paint, lo: number, hi: number) => {
          m.face(
            paint,
            [0, 1, 0],
            [lo, y + 0.003, a],
            [lo, y + 0.003, b],
            [hi, y + 0.003, b],
            [hi, y + 0.003, a],
          );
        };
        run("deck", l, cut);
        if (cut < r) run("rope", cut, r);
      }
    },
    0,
  );
  ship.add(
    "house.room.ceiling",
    "Soffit",
    [0, y + h - soffit, d.mid],
    ["liner"],
    (m) => {
      const level = y + h - soffit;
      m.face("liner", [0, -1, 0], [-w, level, a], [w, level, a], [w, level, b], [-w, level, b]);
    },
    0,
  );
  for (let i = 0; i < p.ceilingRibs; i++) {
    const depth = Math.min(0.09, (h - p.doorHeight - soffit) / 2);
    ship.box(
      "house.room.beam" + tag(i),
      "CeilingBeam",
      "trim",
      [0, y + h - soffit - depth / 2, mix(a, b, (i + 0.5) / p.ceilingRibs)],
      [2 * w, depth, Math.min(0.11, ((b - a) / p.ceilingRibs) * 0.55)],
      0,
    );
  }
  // Lining occupies only the opaque sill and lintel strips. Actual daylight
  // apertures receive light through the corresponding glass outside.
  const lo = 0.48 - p.windowHeight / 200,
    hi = 0.48 + p.windowHeight / 200;
  for (const s of sides) {
    const x = s * w;
    ship.add(
      "house.room." + sideID(s),
      "Lining",
      [x, y, d.mid],
      ["liner", "trim"],
      (m) => {
        const pane = (paint: Paint, v: number, u: number) => {
          m.face(
            paint,
            [-s, 0, 0],
            [x, y + h * v, a],
            [x, y + h * v, b],
            [x, y + h * u, b],
            [x, y + h * u, a],
          );
        };
        pane("liner", 0, lo);
        pane("trim", lo, lo + 0.015);
        pane("liner", hi, 1);
      },
      0,
    );
  }
}
/** @param ship - Vessel. @param id - Address of this wall. @param a - Lower
 * start. @param b - Lower end. @param out - Unit outward hint. @param count -
 * Pane count. @param rake - Signed offset of top edge along the indicated normal.
 * Split the load-bearing face itself, rather than painting glass on an opaque box.
 * Long-distance fenestration uses a continuous ribbon with the same material. */
function wall(ship: Ship, id: string, a: V, b: V, out: V, count: number, rake: number) {
  const { p } = ship,
    h = p.floorHeight,
    lo = 0.48 - p.windowHeight / 200,
    hi = 0.48 + p.windowHeight / 200;
  const point = (u: number, v: number): V => [
    mix(a[0], b[0], u) + out[0] * rake * v,
    a[1] + v * h,
    mix(a[2], b[2], u) + out[2] * rake * v,
  ];
  const panel = (m: Pen, paint: Paint, l: number, r: number, v: number, w: number) => {
    m.face(paint, out, point(l, v), point(r, v), point(r, w), point(l, w));
  };
  const gap = (1 - p.windowFill / 100) / (2 * Math.max(1, count));
  ship.add(id, "Bulkhead", point(0.5, 0.5), count ? ["house", "glass"] : ["house"], (m) => {
    if (!count) {
      panel(m, "house", 0, 1, 0, 1);
      return;
    }
    panel(m, "house", 0, 1, 0, lo);
    panel(m, "house", 0, 1, hi, 1);
    if (m.level === 2) panel(m, "glass", 0, 1, lo, hi);
  });
  if (!count) return;
  for (let i = 0; i < count; i++) {
    const left = i / count,
      right = (i + 1) / count;
    ship.add(
      id + ".pane" + tag(i),
      "Window",
      point((left + right) / 2, 0.48),
      ["glass"],
      (m) => {
        panel(m, "glass", left + gap, right - gap, lo, hi);
      },
      1,
    );
  }
  for (let i = 0; i <= count; i++) {
    const u = i / count;
    ship.add(
      id + ".bar" + tag(i),
      "Mullion",
      point(u, 0.48),
      ["house"],
      (m) => {
        panel(m, "house", Math.max(0, u - gap), Math.min(1, u + gap), lo, hi);
      },
      1,
    );
  }
}
/** @param ship - Prepared deck dimensions. @param i - Zero-based tier.
 * Corner chamfers and a swept windscreen separate the upper bridge from the
 * rectangular lower room. The roof is a clipped octagon, not a protruding box. */
function gallery(ship: Ship, i: number) {
  const { p, d } = ship,
    { half, y, z, length, aft, fore } = tier(ship, i),
    h = p.floorHeight,
    id = "house.level" + tag(i),
    cut = i === 0 ? 0 : (Math.min(half, length / 2) * p.chamfer) / 100,
    slope = i === 0 ? 0 : Math.sign(p.rake) * Math.min(Math.abs((h * p.rake) / 100), length * 0.17);
  ship.add(id, "ObservationDeck", [0, y, z]);
  if (i) {
    for (const s of sides) {
      const edge = id + "." + sideID(s),
        end = id + (s < 0 ? ".aft" : ".fore"),
        at = s < 0 ? aft : fore;
      wall(
        ship,
        edge,
        [s * half, y, aft + cut],
        [s * half, y, fore - cut],
        [s, 0, 0],
        p.windows,
        0,
      );
      wall(ship, end, [-half + cut, y, at], [half - cut, y, at], [0, 0, s], p.panes, slope);
      for (const t of sides) {
        const x = s * (half - cut),
          endZ = t < 0 ? aft : fore;
        ship.add(edge + (t < 0 ? ".aft" : ".fore"), "Frame", [x, y, endZ], ["house"], (m) => {
          m.face(
            "house",
            [s, 0, t],
            [x, y, endZ],
            [s * half, y, endZ - t * cut],
            [s * half, y + h, endZ - t * cut],
            [x, y + h, endZ + t * slope],
          );
        });
      }
    }
  }
  const r = half + p.visor,
    q = length / 2 + Math.max(0, slope) + p.visor,
    bevel = Math.max(Math.min(r, q) * 0.02, cut),
    // Only unoccupied upper tiers may use a deep architectural fascia.
    thick = i === 0 ? deckhead : Math.min(0.22, h * 0.05);
  // Walk the perimeter in order. Emit a fan with a non-collinear centre,
  // and cap both faces to avoid a transparent roof when viewed from inside.
  const corners = [
    [-r, -q + bevel],
    [-r + bevel, -q],
    [r - bevel, -q],
    [r, -q + bevel],
    [r, q - bevel],
    [r - bevel, q],
    [-r + bevel, q],
    [-r, q - bevel],
  ] as const;
  ship.add(id + ".roof", "Roof", [0, y + h, z], ["roof", "band"], (m) => {
    const top = y + h,
      base = top - thick;
    for (let j = 0; j < corners.length; j++) {
      const [x0, z0] = corners[j] ?? [0, 0],
        [x1, z1] = corners[(j + 1) % corners.length] ?? [0, 0];
      m.face("roof", [0, 1, 0], [0, top, z], [x0, top, z + z0], [x1, top, z + z1]);
      if (m.level !== 2)
        m.face("roof", [0, -1, 0], [0, base, z], [x0, base, z + z0], [x1, base, z + z1]);
      m.face(
        "band",
        [x0 + x1, 0, z0 + z1],
        [x0, base, z + z0],
        [x0, top, z + z0],
        [x1, top, z + z1],
        [x1, base, z + z1],
      );
    }
  });
  if (i === p.decks - 1 && p.bridgeWings) {
    const reach = (p.bridgeWings * d.span) / 100;
    for (const s of sides) {
      ship.box(
        id + ".wing" + sideID(s),
        "BridgeWing",
        "house",
        [s * (half + reach / 2), y + h * 0.37, z],
        [reach, h * 0.2, Math.min(length * 0.7, 4)],
      );
    }
  }
  if (i < p.decks - 1 && p.balconies) {
    for (const s of sides) {
      ship.add(
        id + ".rail" + sideID(s),
        "Railing",
        [s * r, y + h, z],
        ["rail"],
        (m) => {
          const a = z - q + bevel,
            b = z + q - bevel,
            ht = y + h + p.railHeight * 0.82;
          m.beam("rail", [s * r, ht, a], [s * r, ht, b], 0.055, 0.06);
          const n = Math.max(3, Math.min(28, Math.ceil(length / 2)));
          for (let j = 0; j <= n; j++)
            m.box("rail", [s * r, (ht + y + h) / 2, mix(a, b, j / n)], [0.04, ht - y - h, 0.04]);
        },
        1,
      );
    }
  }
}
