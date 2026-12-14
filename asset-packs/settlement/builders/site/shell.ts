import { sitePathLiftM, type SiteItem } from "../../site/model";
import { roadRise, roadSection } from "../../site/road-profile";
import { beam, column, slab, turned } from "./solids";
import { type Palette } from "./palette";
import { mix, noise, type SiteMaterial, type Stock, type SitePoint } from "./stream";

/** Generate wall pieces around actual clear apertures. Four instances of this station
 * builder meet at the shell corners. The front door bay stays open to floor level.
 * @param s - Frame with +Z outward. @param w - Facade span. @param h - Storey height.
 * @param floor - Zero-based level. @param door - Requires an access opening. @param p - Palette.
 * @param item - Explicit style and scoped parameters. @param seed - Stable bay variation. */
function facade(
  s: Stock,
  w: number,
  h: number,
  floor: number,
  door: boolean,
  p: Palette,
  item: SiteItem,
  seed: number,
): void {
  const vintage = item.style.period < 0.36,
    advanced = item.style.period > 0.67,
    scale = h / 3,
    t = 0.16 * scale;
  const stations = w / (advanced ? 3 : 2.65) / scale;
  const count = Math.min(
    9,
    Math.max(1, door ? 2 * Math.round((stations - 1) / 2) + 1 : Math.round(stations)),
  );
  const bay = w / count,
    doorBay = Math.floor((count - 1) / 2);
  const baseY = 0.25 * scale + floor * h;
  const post = advanced ? "metal" : "wood",
    postColor = advanced ? p.metal : p.wood;
  const structure = (x: number, y: number, width: number, height: number) => {
    if (width > 1e-5 && height > 1e-5)
      slab(s, "wall", "stone", p.render, [x, baseY + y, -t / 2], width, height, t);
  };
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5) * bay - w / 2,
      entry = door && i === doorBay;
    const opening = entry
      ? Math.min(bay * 0.74, 1.35 * scale)
      : bay * (advanced ? 0.72 : vintage ? 0.43 : 0.66);
    const sill = entry ? 0 : h * (advanced ? 0.28 : 0.32),
      head = entry ? h * 0.8 : h * (advanced ? 0.82 : 0.77);
    const side = (bay - opening) / 2;
    structure(x - opening / 2 - side / 2, 0, side, h);
    structure(x + opening / 2 + side / 2, 0, side, h);
    structure(x, 0, opening, sill);
    structure(x, head, opening, h - head);
    const frame = 0.095 * scale,
      mark = entry ? "entrance" : "window-frame";
    for (const sign of [-1, 1])
      slab(
        s,
        mark,
        post,
        postColor,
        [x + (sign * (opening + frame)) / 2, baseY + sill - 0.01, t * 0.1],
        frame,
        head - sill + 0.06 * scale,
        t * 1.4,
      );
    slab(
      s,
      mark,
      post,
      postColor,
      [x, baseY + head, t * 0.15],
      opening + 0.23 * scale,
      frame * 1.45,
      t * 1.8,
    );
    if (!entry) {
      slab(
        s,
        "glazing",
        "glass",
        mix(p.glass, 0xdeb773, noise(seed, i, floor) > 0.8 && vintage ? 0.72 : 0),
        [x, baseY + sill, -t * 0.76],
        opening,
        head - sill,
        t * 0.14,
      );
      slab(
        s,
        "sill",
        advanced ? "metal" : "stone",
        advanced ? p.metal : p.stone,
        [x, baseY + sill - 0.1 * scale, t * 0.28],
        opening + 0.27 * scale,
        0.12 * scale,
        t * 2,
      );
      if (s.fine) {
        slab(
          s,
          mark,
          post,
          postColor,
          [x, baseY + sill, -t * 0.45],
          frame * 0.52,
          head - sill,
          t * 0.44,
        );
        slab(
          s,
          mark,
          post,
          postColor,
          [x, baseY + sill + (head - sill) * 0.64, -t * 0.42],
          opening,
          frame * 0.58,
          t * 0.5,
        );
        if (vintage && item.style.richness > 0.32) {
          for (const sign of [-1, 1])
            slab(
              s,
              "shutter",
              "wood",
              mix(p.roof, p.cut, 0.42),
              [x + sign * (opening * 0.5 + side * 0.36), baseY + sill, t * 0.4],
              side * 0.48,
              head - sill,
              t * 0.64,
            );
        }
      }
    }
    if (s.fine && !entry && !vintage) {
      if (advanced) {
        // Recessed ribbon glazing is sheltered by folded, offset face columns. Keep the
        // foot entirely within the occupied bay and clear of the entrance and threshold.
        const left = x - bay * 0.44;
        beam(
          s,
          "facade-rib",
          "metal",
          p.metal,
          [left, baseY + 0.12 * scale, t * 0.75],
          [left + 0.16 * scale, baseY + h * 0.86, t * 1.6],
          0.15 * scale,
          0.23 * scale,
        );
        slab(
          s,
          "ribbon",
          "light",
          p.accent,
          [x, baseY + head + 0.14 * scale, t * 0.74],
          opening * 0.82,
          0.055 * scale,
          0.09 * scale,
        );
      } else if (item.style.richness > 0.32) {
        slab(
          s,
          "sunshade",
          "wood",
          p.cut,
          [x, baseY + head + 0.12 * scale, t * 0.99],
          opening + 0.23 * scale,
          0.1 * scale,
          0.44 * scale,
          0.025 * scale,
        );
      }
    }
    if (vintage) {
      const edge = x - bay / 2 + 0.065 * scale;
      slab(s, "stud", "wood", p.wood, [edge, baseY, t * 0.29], 0.14 * scale, h, t * 1.65);
      if (s.fine && !entry) {
        const tip = x + bay * 0.32;
        beam(
          s,
          "brace",
          "wood",
          p.wood,
          [edge, baseY + 0.15 * scale, t * 0.42],
          [tip, baseY + sill * 0.87, t * 0.42],
          0.105 * scale,
        );
      }
    }
  }
  slab(
    s,
    "wall-plate",
    post,
    postColor,
    [0, baseY + h - 0.15 * scale, t * 0.15],
    w + 0.04 * scale,
    0.17 * scale,
    t * 1.9,
  );
}

/** Sloping roof planes with offset shingle courses, visible cut eaves, ridge caps and gable
 * infill. The course vertices are on the same roof plane at either detail.
 * @param s - Shell frame. @param w - Eave width. @param d - Eave depth.
 * @param y - Wall plate height. @param rise - Ridge rise. @param p - Finishes. @param seed - Tile tint key. */
function pitchedRoof(
  s: Stock,
  w: number,
  d: number,
  y: number,
  rise: number,
  p: Palette,
  seed: number,
): void {
  const half = w / 2,
    t = Math.min(0.18, w * 0.025),
    plate = y + 0.035;
  for (const side of [-1, 1]) {
    const z = side * (d * 0.46);
    const gable: SitePoint[] = [
      [-w * 0.457, plate, z],
      [w * 0.457, plate, z],
      [0, plate + rise * 0.965, z],
    ];
    s.face("gable", "stone", p.render, ...(side > 0 ? gable : gable.reverse()));
    if (s.fine) {
      const out = z + side * t * 0.51;
      for (const k of [-1, 1]) {
        beam(
          s,
          "gable-brace",
          "wood",
          p.wood,
          [k * w * 0.33, plate, out],
          [0, plate + rise * 0.55, out],
          t * 0.77,
        );
        beam(
          s,
          "gable-stud",
          "wood",
          p.wood,
          [k * w * 0.19, plate, out],
          [k * w * 0.19, plate + rise * 0.51, out],
          t * 0.71,
        );
      }
      for (let i = 0; i < 3; i++)
        slab(
          s,
          "gable-vent",
          "wood",
          p.wood,
          [0, plate + rise * (0.66 + i * 0.048), out + side * t * 0.36],
          w * (0.105 - i * 0.018),
          t * 0.42,
          t * 0.39,
        );
    }
    beam(
      s,
      "gable-frame",
      "wood",
      p.wood,
      [0, plate, z + side * 0.04],
      [0, plate + rise * 0.95, z + side * 0.04],
      Math.min(w * 0.035, 0.2),
    );
  }
  for (const side of [-1, 1]) {
    const flip = (p: SitePoint[]) => (side < 0 ? p.reverse() : p);
    const at = (u: number, z: number, dy = 0): SitePoint => [
      side * half * u,
      plate + rise * (1 - u) + dy,
      z,
    ];
    const rows = s.fine ? Math.max(3, Math.min(12, Math.round(Math.hypot(half, rise) / 0.69))) : 1;
    const cols = s.fine ? Math.max(2, Math.min(14, Math.round(d / 1.32))) : 1;
    for (let row = 0; row < rows; row++) {
      const offset = s.fine ? (row % 2) * 0.5 : 0;
      for (let j = 0; j < cols + (offset ? 1 : 0); j++) {
        const z0 = (Math.max(0, j - offset) / cols - 0.5) * d,
          z1 = (Math.min(cols, j + 1 - offset) / cols - 0.5) * d;
        const tint = mix(
          p.roof,
          noise(seed, row, j + side) > 0.45 ? 0xe3b993 : 0x293f42,
          noise(seed, j + side * 11, row + 8) * 0.16,
        );
        const corners = flip([
          at(row / rows, z0, t),
          at(row / rows, z1, t),
          at((row + 1) / rows, z1, t + (s.fine ? 0.038 : 0)),
          at((row + 1) / rows, z0, t + (s.fine ? 0.038 : 0)),
        ]);
        s.face("roof", "roof", tint, ...corners);
      }
      if (s.fine) {
        const u = (row + 1) / rows;
        s.face(
          "roof",
          "roof",
          p.roofEdge,
          ...flip([
            at(u, -d / 2, t + 0.038),
            at(u, d / 2, t + 0.038),
            at(u, d / 2, t),
            at(u, -d / 2, t),
          ]),
        );
      }
    }
    // d measures the finished roof including the two verge boards. Their outer
    // faces align with the roof edge even on the smallest pitched shell.
    const vergeWidth = t * 1.18;
    for (const sign of [-1, 1]) {
      const z = (sign * (d - vergeWidth)) / 2;
      beam(s, "bargeboard", "wood", p.wood, at(0, z, t), at(1, z, t), vergeWidth);
    }
    beam(s, "eave", "wood", p.wood, at(1, -d / 2, t * 0.4), at(1, d / 2, t * 0.4), t * 1.4);
  }
  beam(
    s,
    "ridge",
    "roof",
    p.roofEdge,
    [0, plate + rise + t, -d / 2],
    [0, plate + rise + t, d / 2],
    t * 1.65,
  );
}

function dimensions(item: SiteItem, width: number, depth: number) {
  const tower = item.form === "tower",
    w = width * (tower ? 0.68 : 0.83),
    d = depth * (tower ? 0.68 : 0.8);
  return { w, d, scale: Math.min(1, Math.min(w, d) / 3.1) };
}

/** @param item - Measured shell reservation. @param step - Signed station pitch.
 * @returns One plane from the level road hub to the plinth lip, split at the
 * ownership boundary. A ramp confined to the parcel can fit a point but cannot
 * necessarily carry the sphere at the bottom of a walking capsule. */
export function pavedSill(item: SiteItem, step: number) {
  const depth = item.depth * step,
    { d, scale } = dimensions(item, item.width * step, depth);
  const arm = step * 0.5 - roadSection(step).pathHalf,
    lip = d * 0.5 + 0.13 * scale;
  const run = arm + depth * 0.5 - lip,
    rise = 0.265 * scale;
  // roadRise accounts for normal lift across the first and last half-strides.
  if (
    !(
      arm > 0 &&
      lip < depth * 0.5 &&
      (rise - sitePathLiftM) * 2 * arm <= roadRise(step, false, false) * run
    )
  )
    return;
  return { rise, boundary: sitePathLiftM + ((rise - sitePathLiftM) * arm) / run };
}

/** Building, tall lookout, hall and roofless room share one opening/structure algorithm.
 * @param s - Placed frame. @param item - Resolved role dimensions, floors and design.
 * @param width - Surveyed X reservation. @param depth - Surveyed Z reservation.
 * @param p - Finishes. @param seed - Independent stock key.
 * @param sill - Optional shared terminal plane for a surveyed dry entrance. */
export function buildShell(
  s: Stock,
  item: SiteItem,
  width: number,
  depth: number,
  p: Palette,
  seed: number,
  sill?: ReturnType<typeof pavedSill>,
): void {
  const room = item.form === "room",
    tower = item.form === "tower",
    hall = item.form === "hall",
    period = item.style.period;
  const { w, d, scale } = dimensions(item, width, depth),
    h = (room ? 2.65 : hall ? 3.65 : tower ? 3.52 : 3.05) * scale;
  const height = h * item.floors + 0.25 * scale;
  slab(
    s,
    "foundation",
    "stone",
    mix(p.stone, 0x595851, 0.19),
    [0, 0, 0],
    w + 0.25 * scale,
    0.25 * scale,
    d + 0.25 * scale,
    0.12 * scale,
  );
  for (let f = 0; f < item.floors; f++) {
    const y = f * h + 0.205 * scale;
    slab(
      s,
      "floor",
      period < 0.5 ? "wood" : "stone",
      period < 0.5 ? p.cut : p.stone,
      [0, y, 0],
      w,
      0.06 * scale,
      d,
    );
    for (let i = 0; i < 4; i++) {
      if (room && (i === 0 || i === 1)) continue;
      const position: SitePoint =
        i === 0
          ? [0, 0, d / 2]
          : i === 1
            ? [w / 2, 0, 0]
            : i === 2
              ? [0, 0, -d / 2]
              : [-w / 2, 0, 0];
      facade(
        s.child(position, (i * Math.PI) / 2),
        i % 2 ? d : w,
        h,
        f,
        item.entrance && f === 0 && i === 0,
        p,
        item,
        seed + i * 31,
      );
    }
  }
  if (item.entrance && (!room || sill)) {
    // The first floor sits on a real plinth. Extend over its front lip, then descend
    // to the reserved dry edge; doors with a drawn threshold but no support trap a capsule.
    const inner = d * 0.5,
      lip = inner + 0.13 * scale,
      outer = depth * 0.5,
      half = Math.min(0.74 * scale, w * 0.3),
      rise = sill?.rise ?? 0.266 * scale,
      edge = sill?.boundary ?? 0;
    s.face(
      "threshold",
      "stone",
      p.stone,
      [-half, rise, inner],
      [-half, rise, lip],
      [half, rise, lip],
      [half, rise, inner],
    );
    s.face(
      "threshold",
      "stone",
      p.stone,
      [-half, rise, lip],
      [-half, edge, outer],
      [half, edge, outer],
      [half, rise, lip],
    );
    for (const sign of [-1, 1]) {
      const side: SitePoint[] = [
        [sign * half, rise, lip],
        [sign * half, 0, lip],
        [sign * half, 0, outer],
      ];
      if (sill) side.push([sign * half, edge, outer]);
      s.face("threshold", "stone", p.stone, ...(sign < 0 ? side : side.reverse()));
    }
  }
  if (room) return;
  const roofW = w + Math.min(width - w, 0.62 * scale),
    roofD = d + Math.min(depth - d, 0.72 * scale);
  if (period < 0.36 && !tower)
    pitchedRoof(s, roofW, roofD, height, roofW * (0.29 + 0.15 * noise(seed, 0, 5)), p, seed);
  else if (tower && period < 0.68) {
    const foot = roofW * 0.53,
      rise = Math.min(roofW, roofD) * (0.59 + 0.29 * item.style.richness);
    const roofFrame = s.child([0, height, 0]);
    turned(
      roofFrame,
      "roof",
      "roof",
      p.roof,
      [0, 0, 0],
      [
        { y: 0, x: foot * Math.SQRT2, z: roofD * 0.53 * Math.SQRT2, angle: Math.PI / 4 },
        { y: 0.17 * rise, x: foot * 1.05, z: roofD * 0.53 * 1.05, angle: Math.PI / 4 },
        { y: rise, x: 0.025, z: 0.025, angle: Math.PI / 4 },
      ],
      4,
    );
    column(
      s,
      "finial",
      "metal",
      p.accent,
      [0, height + rise, 0],
      0.75 * scale,
      0.064 * scale,
      0.035 * scale,
    );
  } else {
    const chamfer = period > 0.67 ? scale * 0.48 : 0.035 * scale;
    slab(s, "cornice", "metal", p.roofEdge, [0, height, 0], roofW, 0.22 * scale, roofD, chamfer);
    slab(
      s,
      "roof",
      "roof",
      p.roof,
      [0, height + 0.2 * scale, 0],
      roofW * 0.959,
      0.15 * scale,
      roofD * 0.95,
      chamfer,
    );
    for (const side of [-1, 1])
      slab(
        s,
        "parapet",
        "stone",
        p.render,
        [side * roofW * 0.465, height + 0.32 * scale, 0],
        0.15 * scale,
        0.19 * scale,
        roofD * 0.91,
        0.03 * scale,
      );
    const advanced = period > 0.67,
      topH = (advanced ? 0.88 : 0.62) * scale;
    const upper = s.child([advanced ? w * 0.04 : -w * 0.12, height + 0.35 * scale, -d * 0.08]);
    slab(upper, "clerestory", "glass", p.glass, [0, 0, 0], w * 0.57, topH, d * 0.49, chamfer);
    slab(
      upper,
      "clerestory-cap",
      "metal",
      p.metal,
      [0, topH, 0],
      w * 0.6,
      0.14 * scale,
      d * 0.52,
      chamfer,
    );
    if (advanced) {
      const base = height + 0.37 * scale,
        peak = height + 1.23 * scale;
      // The splayed ring presents a different skyline independent of tint.
      for (const k of [-1, 1]) {
        const outside = k * w * 0.45,
          inside = k * w * 0.28,
          z0 = -d * 0.38,
          z1 = d * 0.31;
        const pts: SitePoint[] = [
          [outside, base, z0],
          [outside, base, z1],
          [inside, peak, z1],
          [inside, peak, z0],
        ];
        s.face("shoulder", "metal", mix(p.metal, p.roof, 0.24), ...(k < 0 ? pts : pts.reverse()));
        beam(
          s,
          "collector",
          "light",
          p.accent,
          [inside, peak + 0.015 * scale, z0],
          [inside, peak + 0.015 * scale, z1],
          0.1 * scale,
        );
      }
    } else if (s.fine) {
      // A clerestory shades a second pitched bank of solar glass. The panel can be read at
      // street level from its elevated end, and the small breaks delineate individual pads.
      const y = height + 0.45 * scale,
        dz = d * 0.35;
      for (let i = 0; i < 4; i++) {
        const z0 = (i / 4 - 0.5) * dz,
          z1 = ((i + 0.94) / 4 - 0.5) * dz;
        s.face(
          "collector",
          "glass",
          0x324e58,
          [w * 0.22, y, z0],
          [w * 0.22, y, z1],
          [w * 0.395, y + 0.46 * scale, z1],
          [w * 0.395, y + 0.46 * scale, z0],
        );
      }
    }
    if (s.fine)
      for (let i = 0; i < 5; i++)
        slab(
          upper,
          "roof-louvre",
          "metal",
          p.roofEdge,
          [(i - 2) * w * 0.09, topH + 0.14 * scale, 0],
          w * 0.035,
          0.09 * scale,
          d * 0.39,
        );
  }
  if (!tower && period < 0.36) {
    const x = w * 0.24,
      foot =
        height +
        ((roofW / 2 - Math.abs(x)) / (roofW / 2)) * (roofW * (0.29 + 0.15 * noise(seed, 0, 5)));
    const chimneyHeight = 1.14 * scale;
    slab(
      s,
      "chimney",
      "stone",
      mix(p.stone, 0x9b6e58, 0.54),
      [x, foot - 0.5 * scale, -d * 0.24],
      0.6 * scale,
      chimneyHeight + 0.5 * scale,
      0.67 * scale,
      0.035 * scale,
    );
    slab(
      s,
      "chimney-cap",
      "stone",
      p.stone,
      [x, foot + chimneyHeight, -d * 0.24],
      0.75 * scale,
      0.17 * scale,
      0.81 * scale,
      0.05 * scale,
    );
    slab(
      s,
      "flue",
      "roof",
      0x343d3a,
      [x, foot + chimneyHeight + 0.17 * scale, -d * 0.24],
      0.36 * scale,
      0.01 * scale,
      0.39 * scale,
    );
  }
  if (item.entrance && period > 0.36) {
    const x = 0;
    const mat: SiteMaterial = period > 0.67 ? "metal" : "wood";
    slab(
      s,
      "entrance-canopy",
      mat,
      period > 0.67 ? p.metal : p.cut,
      [x, h * 0.9, d * 0.5 + 0.23 * scale],
      Math.min(w * 0.8, 2.2 * scale),
      0.13 * scale,
      0.7 * scale,
      0.09 * scale,
    );
  }
}
