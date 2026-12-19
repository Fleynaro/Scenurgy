import type { Draft, V } from "@scenurgy/buildings-pack/houses/draft";
import type { GalleryCameraLocation } from "@scenurgy/asset-sdk";
import type { Izba } from "./parameters";
import type { Bore } from "./wall";

/** @param p - Measured west outshot. @returns Bore on the west chart (+u = +Z). */
export function annexMouth(p: Izba): Bore {
  const length = p.depth * p.wingLength;
  return {
    id: "wing.link",
    x: (p.depth - length) * (p.wingOffset - 0.5),
    y: p.plinth,
    w: 0.91,
    h: 2,
  };
}

/** @param d - Worker drawing. @param p - Fitted outshot at least 1 m wide.
 * @returns Nothing. Keep the lean-to open on the house side and cut its own front
 * pane into the lining. The house survey cuts the connecting log courses. */
export function annex(d: Draft, p: Izba) {
  const { x: z } = annexMouth(p),
    w = p.wing,
    h = p.storeyHeight * 0.82,
    length = p.depth * p.wingLength,
    x = -(p.width + w) / 2,
    y = p.plinth + h / 2;
  const opts = { parent: "wing", solid: true };
  d.box("wing.outer", "ExteriorWall", "panel", [x - w / 2 + 0.065, y, z], [0.13, h, length], opts);
  d.box(
    "wing.rear",
    "ExteriorWall",
    "panel",
    [x + 0.065, y, z - length / 2 + 0.065],
    [w - 0.13, h, 0.13],
    opts,
  );
  const face = z + length / 2 - 0.065;
  if (w <= 1.22) {
    d.box("wing.screen", "ExteriorWall", "panel", [x + 0.065, y, face], [w - 0.13, h, 0.13], opts);
    return;
  }
  const pane = Math.min(w * 0.61, 1.21) - 0.21,
    high = h * 0.55 - 0.23;
  for (const s of [-1, 1]) {
    const edge = s < 0 ? 0.13 : 0;
    d.box(
      "wing.pier" + String(s),
      "ExteriorWall",
      "panel",
      [x + s * ((w + pane) / 4 - edge / 2), y, face],
      [(w - pane) / 2 - edge, h, 0.13],
      opts,
    );
    d.box(
      "wing.rail" + String(s),
      "ExteriorWall",
      "panel",
      [x, y + (s * (h + high)) / 4, face],
      [pane, (h - high) / 2, 0.13],
      opts,
    );
    d.box(
      "wing.sash" + String(s),
      "WindowFrame",
      "trim",
      [x + (s * pane) / 2, y, face + 0.08],
      [0.084, high + 0.11, 0.12],
      opts,
    );
  }
  d.box("wing.window.pane", "WindowPane", "glass", [x, y, face], [pane, high, 0.016], opts);
}

/** @param p - Storey and envelope in metres.
 * @returns Fitted central well. Even the shortest house keeps a path at
 * both ends so the independently positioned balcony and yard door can coexist. */
function well(p: Izba) {
  const depth = p.depth - 0.48,
    width = p.width - 0.48;
  const n = Math.ceil(p.storeyHeight / 0.38);
  const start = Math.min(1.46, Math.max(0.88, (depth - 0.86 - n * 0.255) / 2));
  const run = Math.min(n * 0.26, depth - 2 * start - 0.86);
  const end = start + run + Math.min(1.08, depth - 2 * start - run);
  return { width, depth, start, end, n, run };
}

/** @param d - Local construction schedule. @param p - Resolved timber house.
 * @param porch - Entry in local metres for keeping the east and west paths clear.
 * @returns Nothing. Fit a finished pine deck, communicating chambers and,
 * for two levels, a paired stair. The roof plate remains above the last room. */
export function timberRooms(d: Draft, p: Izba, porch: V | undefined) {
  if (!porch) throw Error("Missing izba threshold");
  const { width, depth, start, end, n, run } = well(p),
    half = width / 2,
    front = depth / 2;
  const rise = p.storeyHeight;
  const at = (x: number, y: number, t: number): V => [x, p.plinth + y, front - t];
  // Keep a single continuous wearing course at grade. Cut upper stock into
  // nonoverlapping strips so a destroyed floor cannot leave a hidden plate.
  const parent = "inside";
  d.group(parent, "Apartment", at(0, 0, front), "building");
  const opts = { parent, solid: true };
  d.box("inside.boards", "FloorSlab", "beam", at(0, 0.006, front), [width, 0.012, depth], opts);
  if (p.floors === 2) {
    const dy = rise / (2 * n),
      pitch = run / n;
    d.box(
      "inside.front",
      "FloorSlab",
      "floor",
      at(0, rise - 0.07, start / 2),
      [width, 0.14, start],
      opts,
    );
    d.box(
      "inside.rear",
      "FloorSlab",
      "floor",
      at(0, rise - 0.07, (end + depth) / 2),
      [width, 0.14, depth - end],
      opts,
    );
    for (const s of [-1, 1]) {
      const key = "inside.flight" + String(s),
        head = (start + end) / 2;
      d.box(
        key + ".deck",
        "FloorSlab",
        "floor",
        at((s * (half + 1)) / 2, rise - 0.07, head),
        [half - 1, 0.14, end - start],
        opts,
      );
      d.box(
        key + ".outer",
        "Partition",
        "panel",
        at(s * 1.05, (rise - 0.14) / 2, head),
        [0.1, rise - 0.14, end - start],
        opts,
      );
      d.box(
        key + ".guard",
        "Handrail",
        "trim",
        at(s * 1.05, rise + 0.47, head),
        [0.1, 0.94, end - start],
        opts,
      );
      for (let i = 0; i < n; i++) {
        const index = s < 0 ? i : 2 * n - 1 - i;
        d.box(
          key + ".tread" + String(i),
          "StairTread",
          "beam",
          at(s * 0.515, dy * (index + 0.5), start + (i + 0.5) * pitch),
          [0.96, dy, pitch],
          opts,
        );
      }
      if (d.level < 2) {
        // Keep the rail against the outside wall. Its sloping contact
        // follows the nosings and leaves the turn free of vertical posts.
        const base = s < 0 ? 0 : rise;
        d.beam(
          key + ".grip",
          "Handrail",
          "trim",
          at(s * 0.94, base + 0.86, start),
          at(s * 0.94, rise / 2 + 0.86, start + run),
          0.074,
          0.12,
          { parent },
        );
      }
      // Both pine stringers follow the underside of the actual risers.
      for (const edge of [-1, 1]) {
        const x = s * 0.515 + edge * 0.395,
          base = s < 0 ? 0 : rise;
        d.beam(
          key + ".string" + String(edge),
          "TieBeam",
          "dark",
          at(x, base - 0.045, start),
          at(x, rise / 2 - 0.045, start + run),
          0.115,
          0.09,
          { parent },
        );
      }
    }
    d.box(
      "inside.divider",
      "Partition",
      "wood",
      at(0, rise / 2, start + run / 2),
      [0.07, rise, run],
      opts,
    );
    d.box(
      "inside.landing",
      "StairLanding",
      "beam",
      at(0, rise / 2 - 0.06, (start + run + end) / 2),
      [2, 0.12, end - start - run],
      opts,
    );
    d.box(
      "inside.rearWall",
      "Partition",
      "panel",
      at(0, (rise - 0.14) / 2, end + 0.05),
      [2.2, rise - 0.14, 0.1],
      opts,
    );
    d.box(
      "inside.rearGuard",
      "Handrail",
      "trim",
      at(0, rise + 0.47, end + 0.05),
      [2.2, 0.94, 0.1],
      opts,
    );
    d.box(
      "inside.frontGuard",
      "Handrail",
      "trim",
      at(-0.52, rise + 0.47, start - 0.05),
      [1.04, 0.94, 0.1],
      opts,
    );
  }
  for (let f = 0; f < p.floors; f++) {
    const h = rise - (f + 1 === p.floors ? 0.115 : 0.14),
      y = f * rise;
    // For a large house, divide the rear volume into communicating chambers.
    // Short two-level cottages use the two rooms flanking the stair instead.
    const from = p.floors === 1 ? 0 : end + 0.1,
      free = depth - from;
    const rows = Math.floor(free / 2.95);
    const count = p.floors === 1 ? Math.max(1, rows - 1) : Math.max(0, rows);
    for (let j = 1; j <= count; j++) {
      const id = "inside.f" + String(f) + ".wall" + String(j);
      const z = from + (j * free) / (count + 1);
      const door = (d.random(id) - 0.5) * Math.min(3, width * 0.44);
      // A side entrance at a dividing wall always has a free return.
      const east = !f && p.entrance === "east" && Math.abs(front - z - porch[2]) < 1.04;
      const west = !f && p.wing >= 1 && Math.abs(front - z - annexMouth(p).x) < 1.02;
      const left = -half + (west ? 0.97 : 0),
        right = half - (east ? 0.97 : 0);
      for (const [suffix, lo, hi, base] of [
        ["a", left, door - 0.48, 0],
        ["b", door + 0.48, right, 0],
        ["lintel", door - 0.48, door + 0.48, 2.04],
      ] as const) {
        if (hi - lo < 0.005) continue;
        d.box(
          id + "." + suffix,
          base ? "DoorLintel" : "Partition",
          "worn",
          at((lo + hi) / 2, y + (base + h) / 2, z),
          [hi - lo, h - base, 0.112],
          opts,
        );
        if (d.level === 2 || base) continue;
        d.box(
          id + "." + suffix + ".skirt",
          "Skirting",
          "dark",
          at((lo + hi) / 2, y + 0.069, z),
          [hi - lo, 0.138, 0.152],
          { parent },
        );
      }
      if (d.level < 2)
        for (const s of [-1, 1])
          d.box(
            id + ".case" + String(s),
            "DoorJamb",
            "trim",
            at(door + s * 0.48, y + 1.03, z),
            [0.084, 2.06, 0.165],
            opts,
          );
    }
    // Visible joists run between load-bearing side walls, above head height.
    // Only the top storey has the uninterrupted roof tie across the well.
    if (f + 1 === p.floors && d.level < 2)
      for (let i = 1; i < Math.floor(depth / 1.2); i++)
        d.box(
          "inside.joist" + String(i),
          "TieBeam",
          "dark",
          at(0, y + h - 0.078, 1.2 * i),
          [width, 0.156, 0.132],
          { parent },
        );
  }
}

/** @param p - Built timber room. @returns Stations within the clear cross passage. */
export function views(p: Izba): readonly GalleryCameraLocation[] {
  const { width, depth } = well(p),
    y = p.plinth + 1.57,
    z = depth / 2;
  return [
    {
      id: "room",
      label: "Pine room",
      description: "Board floor and inner joinery",
      eye: [-width / 2 + 0.48, y, z - 0.43],
      target: [p.floors === 2 ? -width / 2 + 0.56 : 0.3, y - 0.25, -z + 0.23],
      fov: 1.26,
      owners: ["inside.boards"],
    },
    {
      id: "hall",
      label: "Street side",
      description: "Cross passage by the front windows",
      eye: [p.floors === 2 ? 0.18 : width / 2 - 0.49, y, z - 0.38],
      target: [-0.49, p.floors === 2 ? y + 0.23 : y - 0.38, p.floors === 2 ? z - 3 : z - 1.6],
      fov: 1.33,
      owners: ["inside.boards"],
    },
  ];
}
