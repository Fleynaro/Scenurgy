import type { Draft, Finish, V } from "../houses/draft";
import { edges, type Point } from "./massing";
import { offset } from "./slab";
import type { Apartment } from "./parameters";

/** Vocabulary added to the current edition only. The slab below is the contact roof. */
export const crownTypes = [
  "Roof",
  "RoofPlane",
  "RoofRidge",
  "Coping",
  "Parapet",
  "Dormer",
  "DormerPane",
  "DormerCap",
  "Lantern",
  "Aerial",
  "Chimney",
  "ChimneyCap",
  "SolarCollector",
  "MechanicalPlant",
  "RoofLouvre",
  "Cornice",
  "ShedLight",
  "RoofFinial",
  "RoofSeam",
  "TerraceRail",
  "Planter",
  "Planting",
] as const;

/** @param p - Explicit form overrides style precedence. @returns The structural profile.
 * Rise, section count, eave depth and individual detail weights still mix independently. */
export function form(p: Apartment) {
  if (p.roof !== "auto") return p.roof;
  if (p.haussmann > 0.42 || p.artNouveau > 0.55) return "mansard";
  if (Math.max(p.pagoda, p.japanese) > 0.52) return "pavilion";
  if (Math.max(p.gothic, p.artDeco, p.scifi) > 0.67) return "spire";
  if (p.industrial > 0.56) return "sawtooth";
  if (Math.max(p.roman, p.medieval, p.alpine, p.classical, p.russian, p.mediterranean) > 0.42)
    return "hip";
  return "flat";
}

/** @param d - Local wing draft. @param parent - Crown or slab assembly.
 * @param ring - Ordered perimeter. @param y - Rail centre height.
 * @param h - Vertical section. @param width - Depth perpendicular to each face.
 * @param type - Physical role. @param finish - Finish role.
 * Use one shared occurrence for a continuous perimeter, regardless of the number of facets. */
function course(
  d: Draft,
  parent: string,
  ring: readonly Point[],
  y: number,
  h: number,
  width: number,
  type: string,
  finish: Finish,
) {
  for (const [a, b] of edges(ring))
    d.beam(parent + "." + type, type, finish, [a[0], y, a[1]], [b[0], y, b[1]], h, width, {
      parent,
    });
}

/** @param d - Requested representation. @param p - Parametric design. @param parent - Storey.
 * @param ring - Actual outer slab perimeter. @param floor - Above-grade index.
 * Continuous glass upstands belong on deep projected decks only. Omit the main
 * entrance storey and keep the slender handrail exclusively in the near field. */
export function terrace(
  d: Draft,
  p: Apartment,
  parent: string,
  ring: readonly Point[],
  floor: number,
) {
  if (!floor || p.terraces < 0.14 || d.level === 2) return;
  const y = floor * p.storeyHeight;
  const path = offset(ring, -0.075);
  course(
    d,
    parent,
    path,
    y + 0.46,
    0.92,
    0.05,
    "TerraceRail",
    p.brutalism > 0.6 ? "stone" : "glass",
  );
  if (d.level === 0) course(d, parent, path, y + 0.94, 0.06, 0.08, "Coping", "metal");
}

/** @param d - Output draft. @param p - Section controls. @param id - Existing roof assembly.
 * @param boundary - Final clockwise inner wall. The convex cap follows the actual
 * displaced and rotated last storey. Similar rings make the connecting quads planar. */
export function crown(d: Draft, p: Apartment, id: string, boundary: readonly Point[]) {
  const start = p.floors * p.storeyHeight,
    kind = form(p);
  const cx = p.driftX,
    cz = p.driftZ;
  const radius = Math.min(
    ...edges(boundary).map(
      ([a, b]) =>
        Math.abs((a[0] - cx) * (b[1] - cz) - (a[1] - cz) * (b[0] - cx)) /
        Math.hypot(b[0] - a[0], b[1] - a[1]),
    ),
  );
  const flare = 0.12 + 0.83 * p.overhang + 0.32 * p.tropical + 0.4 * p.pagoda + 0.26 * p.streamline;
  const eaves = offset(boundary, p.wallThickness + flare);
  const parent = { parent: id };
  const at = ([x, z]: Point, s: number, y: number): V => [cx + (x - cx) * s, y, cz + (z - cz) * s];
  const rise =
    Math.min(radius, 9) *
    (0.16 + 0.47 * p.pitch + 0.11 * p.gothic + 0.08 * p.medieval - 0.06 * p.roman);
  // A thin shadow line below the overhang separates the roof plane from the wall.
  course(
    d,
    id,
    eaves,
    start + 0.018,
    0.14,
    0.18 + 0.1 * p.classical,
    "Cornice",
    kind === "flat" ? "trim" : "roof",
  );
  if (d.level < 2)
    d.face(
      id + ".soffit",
      "Cornice",
      "trim",
      [0, -1, 0],
      eaves.map((a) => at(a, 1, start - 0.012)),
      parent,
    );

  /** @param k - Profile tier address. @param from - Lower horizontal scale.
   * @param to - Top scale, zero denotes a true apex. @param bottom - Lower elevation.
   * @param top - Upper elevation. Use triangles at the tip to avoid collapsed edges. */
  function tier(k: number, from: number, to: number, bottom: number, top: number) {
    for (const [j, [a, b]] of edges(eaves).entries()) {
      const first = at(a, from, bottom),
        last = at(a, to, top);
      const key = id + ".s" + String(k);
      d.face(
        key,
        "RoofPlane",
        "roof",
        [a[1] - b[1], 0, b[0] - a[0]],
        to
          ? [first, at(b, from, bottom), at(b, to, top), last]
          : [first, at(b, from, bottom), last],
        parent,
      );
      if (d.level === 0)
        d.beam(key + ".rib" + String(j), "RoofSeam", "metal", first, last, 0.055, 0.058, {
          parent: key,
        });
    }
  }
  /** @param s - Plan scale of a horizontal deck. @param height - Its top elevation.
   * One upward patch closes the top ring while keeping the kerb individually selectable. */
  function cap(s: number, height: number) {
    const ring = eaves.map((a) => at(a, s, height));
    d.face(id + ".cap", "RoofPlane", "roof", [0, 1, 0], ring, parent);
    if (d.level < 2)
      course(
        d,
        id,
        ring.map(([x, , z]) => [x, z]),
        height,
        0.11,
        0.13,
        "Coping",
        "trim",
      );
  }
  const tower = Math.max(p.towerCap, p.artDeco * 0.75);
  // The square lantern needs bearing under all four corners, including on a
  // rotated octagon. Its half diagonal is side / sqrt(2). Normalise by the
  // inradius and leave a small lip outside the kerb. Only a bare spire may
  // taper to a single point. Carry the same seat into the distant silhouette.
  const sizeRatio = 0.18 + 0.37 * tower;
  const seat = tower > 0.05 ? sizeRatio * 0.74 : 0;
  let peak = start;
  if (kind === "mansard") {
    peak = start + rise;
    tier(0, 1, 0.83, start, start + 0.78 * rise);
    tier(1, 0.83, 0.54, start + 0.78 * rise, peak);
    cap(0.54, peak);
    // A dormer's front stands just inside the eave. Its back overlaps the steep
    // slope. The width bound keeps neighbouring cheeks apart on short facets.
    if (d.level < 2 && p.dormers > 0)
      for (const [j, [a, b]] of edges(eaves).entries()) {
        const u = b[0] - a[0],
          v = b[1] - a[1],
          len = Math.hypot(u, v);
        const count = Math.floor((len * p.dormers) / 3.4),
          yaw = Math.atan2(-v, u);
        const h = Math.min(1.72, 0.65 * rise);
        for (let i = 0; i < count; i++) {
          const k = (i + 0.5) / count,
            x = a[0] + k * u,
            z = a[1] + k * v;
          const center = (y: number, n: number): V => [x + (v * n) / len, y, z - (u * n) / len];
          const root = id + ".d" + String(j) + "i" + String(i);
          d.box(root, "Dormer", "trim", center(start + h * 0.62, 0.83), [1.34, h, 1.8], {
            ...parent,
            rotateY: yaw,
          });
          d.box(
            root + ".pane",
            "DormerPane",
            "glass",
            center(start + h * 0.62, -0.1),
            [1.04, h * 0.78, 0.08],
            { parent: root, rotateY: yaw },
          );
          if (!d.level)
            d.box(
              root + ".visor",
              "DormerCap",
              "roof",
              center(start + h * 1.12, 0.75),
              [1.53, 0.13, 2.02],
              { parent: root, rotateY: yaw },
            );
        }
      }
  } else if (kind === "pavilion") {
    // Flared skirts repeat at decreasing scales. The overlap shades each upper joint.
    const tiers = 1 + Math.round(p.pagoda * 2);
    for (let i = 0; i < tiers; i++) {
      const s = 1 - i * 0.25,
        high = peak + rise * (i === 0 ? 0.78 : 0.54);
      tier(i, s, i + 1 === tiers ? seat : s - 0.34, peak, high);
      peak = high;
    }
    if (seat) cap(seat, peak);
  } else if (kind === "hip") {
    // A shallow raised ridge keeps the roof visibly hipped on long bars too.
    peak = start + rise;
    const first = eaves[0],
      second = eaves[1];
    if (seat) {
      tier(0, 1, seat, start, peak);
      cap(seat, peak);
    } else if (eaves.length === 4 && first && second) {
      const [x, , z] = at(first, 0.52, peak),
        [u, , v] = at(second, 0.52, peak);
      const ridge: V = [(u - x) / 2 + cx, peak, (v - z) / 2 + cz],
        other: V = [2 * cx - ridge[0], peak, 2 * cz - ridge[2]];
      for (const [i, [a, b]] of edges(eaves).entries()) {
        const end =
          i === 0 ? [ridge, other] : i === 1 ? [ridge] : i === 2 ? [other, ridge] : [other];
        d.face(
          id + ".s0",
          "RoofPlane",
          "roof",
          [0, 1, 0],
          [at(a, 1, start), at(b, 1, start), ...end],
          parent,
        );
        if (!d.level)
          d.beam(
            id + ".hip" + String(i),
            "RoofSeam",
            "metal",
            at(a, 1, start),
            end.at(-1) as V,
            0.08,
            0.1,
            parent,
          );
      }
      d.beam(id + ".ridge", "RoofRidge", "roof", other, ridge, 0.16, 0.19, parent);
    } else tier(0, 1, 0, start, peak);
  } else if (kind === "spire") {
    peak = start + rise * (1.6 + 1.25 * p.scifi + 1.3 * p.gothic);
    tier(0, 1, 0.61, start, start + rise * 0.38);
    tier(1, 0.61, 0.46, start + rise * 0.38, start + rise * 0.75);
    tier(2, 0.46, seat, start + rise * 0.75, peak);
    if (seat) cap(seat, peak);
  } else {
    const h = 0.2 + 0.8 * p.parapet + 0.28 * p.brutalism;
    // Close the projecting flange with a narrow horizontal skirt. The top
    // surface is above the structural cap to prevent co-planar flicker.
    d.face(
      id + ".cover",
      "RoofPlane",
      "roof",
      [0, 1, 0],
      eaves.map((a) => at(a, 1, start + 0.025)),
      parent,
    );
    course(d, id, eaves, start + h / 2, h, 0.18, "Parapet", "wall");
    if (d.level < 2) course(d, id, eaves, start + h, 0.1, 0.25, "Coping", "trim");
    if (kind === "sawtooth") {
      const size = radius * 0.65,
        count = 3 + Math.round(3 * p.industrial),
        pitch = (size * 2) / count,
        high = 0.48 * rise;
      for (let j = 0; j < count; j++) {
        const x = cx - size + j * pitch;
        const key = id + ".shed" + String(j);
        const a: V = [x, start, cz - size],
          b: V = [x + pitch, start + high, cz - size],
          c: V = [x + pitch, start, cz - size];
        const back = ([u, y]: V): V => [u, y, cz + size];
        d.face(key, "RoofPlane", "roof", [0, 1, 0], [a, b, back(b), back(a)], parent);
        d.face(key + ".light", "ShedLight", "glass", [1, 0, 0], [b, c, back(c), back(b)], {
          parent: key,
        });
        d.face(key, "RoofPlane", "roof", [0, 0, -1], [a, b, c], parent);
        d.face(key, "RoofPlane", "roof", [0, 0, 1], [back(a), back(b), back(c)], parent);
      }
      peak += high;
    } else {
      const width = radius * 0.64;
      if (p.plant > 0.08) {
        const height = 0.6 + p.plant * 2.1;
        d.box(
          id + ".plant",
          "MechanicalPlant",
          "panel",
          [cx, start + height / 2, cz],
          [width, height, width * 0.75],
          parent,
        );
        if (!d.level)
          for (let i = 0; i < 5; i++)
            d.box(
              id + ".plant.fin" + String(i),
              "RoofLouvre",
              "metal",
              [cx, start + height * (0.25 + i * 0.12), cz + width * 0.375],
              [width * 0.8, 0.07, 0.14],
              { parent: id + ".plant" },
            );
        peak += height;
      }
      const collectors = Math.round(4 * Math.max(p.solar, p.sustainable));
      if (d.level !== 2)
        for (let j = 0; j < collectors; j++) {
          const unit = (radius * 1.2) / collectors;
          d.box(
            id + ".pv" + String(j),
            "SolarCollector",
            "dark",
            [cx + unit * (j + 0.5 - collectors / 2), start + 0.25, cz + 0.55 * radius],
            [unit * 0.94, 0.1, radius * 0.32],
            { ...parent, rotateX: 0.18 },
          );
        }
    }
  }
  if (seat) {
    const size = radius * sizeRatio,
      h = 1.2 + 3.6 * tower;
    d.box(
      id + ".lantern",
      "Lantern",
      "panel",
      [cx, peak + h * 0.45, cz],
      [size, h * 1.1, size],
      parent,
    );
    d.box(
      id + ".lantern.cap",
      "Coping",
      "accent",
      [cx, peak + h, cz],
      [size * 1.12, 0.26, size * 1.12],
      { parent: id + ".lantern" },
    );
    peak += h;
  }
  if (kind === "spire")
    d.box(id + ".tip", "RoofFinial", "accent", [cx, peak + 0.43, cz], [0.19, 1.5, 0.19], parent);
  const chimneys = Math.round(3 * p.chimneys);
  for (let j = 0; j < chimneys; j++) {
    const x = cx + radius * ((j + 0.5) / chimneys - 0.5),
      z = cz - radius * 0.42;
    const top = start + (kind === "flat" ? 1.25 : rise * 0.86) + 0.62;
    const key = id + ".flue" + String(j);
    d.box(key, "Chimney", "brick", [x, (start + top) / 2, z], [0.55, top - start, 0.7], parent);
    if (d.level < 2)
      d.box(key + ".pot", "ChimneyCap", "stone", [x, top, z], [0.69, 0.16, 0.84], { parent: key });
  }
  if (p.antenna > 0.04) {
    const h = 1 + 6 * p.antenna;
    d.box(id + ".mast", "Aerial", "metal", [cx, peak + h / 2, cz], [0.12, h, 0.12], parent);
    if (!d.level)
      for (let i = 0; i < 3; i++)
        d.box(
          id + ".mast.arm" + String(i),
          "Aerial",
          "metal",
          [cx, peak + h - 0.36 * i, cz],
          [1 + 0.3 * i, 0.055, 0.065],
          { parent: id + ".mast" },
        );
  }
}
