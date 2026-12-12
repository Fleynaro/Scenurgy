import type { Finish, V } from "../../houses/draft";
import { arched, grid } from "./glazing";
import type { Elevation, Opening } from "./wall";

/** @param wall - Oriented stock chart.
 * @param cut - Cut with unshared half-piers on both sides.
 * @param index - Ordinal of the supporting cut.
 * @param owner - Window assembly or continuous exterior casting.
 * A channel over each vertical joint becomes a tapered step, an applied stone
 * pilaster or a deep blade. The same stations carry all three treatments. */
export function uprights(wall: Elevation, cut: Opening, index: number, owner: string): void {
  const { d, p, height, compact } = wall;
  const classical = Math.max(p.neoclassical, p.renaissance, p.baroque, p.roman);
  const deco = p.artDeco * p.ornament;
  const pilaster = Math.max(classical * p.ornament, deco);
  // Shallow fins already project with the principal glazing bars. A free blade
  // needs another 100 mm of depth to have a readable edge casting a shadow.
  if (Math.max(p.fins, pilaster) < 0.2) return;
  const { modules, step, pier } = grid(cut, compact);
  const key = "upright" + String(index);
  const role = pilaster > p.fins ? "Pilaster" : "SunFin";
  const stock: Finish = role === "Pilaster" ? "stone" : p.eco > 0.42 ? "wood" : "trim";
  const thickness = Math.min(0.055 + 0.11 * p.fins + 0.17 * pilaster, cut.margin * 0.72);
  for (let j = 0; j <= modules; j++) {
    const end = j === 0 || j === modules;
    // A terminal rib is centred just outside the cut. The inner divisions lie
    // on the same pitch as the glazing rather than on a second guessed rhythm.
    const u = end
      ? cut.u + (j === 0 ? -1 : 1) * (cut.width / 2 + cut.margin / 2)
      : cut.u - cut.width / 2 + j * step - pier / 2;
    const k = compact ? key : key + "." + String(j);
    const wave = 1 + 0.34 * p.parametric * Math.sin(wall.edge.floor * 0.56 + j * 0.81);
    const depth = 0.065 + 0.17 * pilaster + 0.5 * p.fins * wave;
    const h = height - 0.04;
    wall.box(owner, k, role, stock, [u, height / 2, depth / 2], [thickness, h, depth]);
    if (d.level === 2) continue;
    // A setback at the top of the inlay leaves a pair of shoulders. Use a
    // single cap when the relief belongs to a precast tower frame.
    if (deco > 0.25 || p.scifi > 0.45) {
      const color: Finish =
        p.scifi > 0.45 && p.lighting > 0 && d.random(owner + k + ".fault") >= p.abandonment
          ? "light"
          : "accent";
      const inset = 0.08 + 0.17 * (1 - deco);
      wall.box(
        owner,
        k,
        role,
        color,
        [u, height / 2 - inset / 2, depth + 0.019],
        [thickness * 0.48, h - inset, 0.038],
      );
    }
    if (d.level === 0 && !compact && pilaster > 0.35) {
      for (const sign of [-1, 1])
        wall.box(
          owner,
          k,
          role,
          "trim",
          [u, height / 2 + sign * (height / 2 - 0.115), depth * 0.56],
          [thickness * 1.29, 0.19, depth * 1.12],
        );
    }
  }
}

/** @param wall - Host elevation.
 * @param cut - Window bounding the shading screen.
 * @param index - Stable bay ordinal within the elevation.
 * @param owner - Individual window or shared casting.
 * Folding triangular panels meet the rough frame at their outside edge. The
 * free point projects towards the centre to cast a deeper shadow at full shade. */
export function shade(wall: Elevation, cut: Opening, index: number, owner: string): void {
  const { p, d, compact } = wall;
  if (!p.screens || d.level === 2) return;
  const key = "screen" + String(index);
  const h = cut.head - cut.sill,
    y = (cut.head + cut.sill) / 2;
  const wood = Math.max(p.eco, p.tropical, p.japanese) > 0.42;
  if (wood) {
    // A bank of timber blades rests against the two side reveals. Its count
    // varies with height and density. Keep alternate blades at street distance.
    const n = Math.ceil(h * (0.65 + 1.25 * p.screens));
    const depth = 0.12 + 0.38 * p.screens;
    for (let j = 0; j < n; j += d.level === 0 ? 1 : 2)
      wall.box(
        owner,
        key,
        "Louvre",
        "wood",
        [cut.u, cut.sill + (h * (j + 0.5)) / n, depth / 2],
        [cut.width + 0.08, 0.068, depth],
      );
    return;
  }

  const { modules, step, pier } = grid(cut, compact);
  const w = step - pier;
  const outward: V = [Math.sin(wall.yaw), 0, Math.cos(wall.yaw)];
  const fraction = 0.18 + 0.72 * p.screens;
  for (let i = 0; i < modules; i++) {
    const x = cut.u + (i - (modules - 1) / 2) * step;
    // Quarter-turns give four structural leaves. At Near split each along
    // the midpoint of the long base and pull the tips apart to form a star.
    const count = d.level === 0 ? 8 : 4;
    /** @param j - Perimeter vertex index.
     * @returns Rectangle corner or edge midpoint, normalised to unit extents.
     * Project radial directions onto max(|x|,|y|)=1 to reach the bounding box. */
    function vertex(j: number): readonly [number, number] {
      const theta = (2 * Math.PI * j) / count + Math.PI / 4;
      const a = Math.cos(theta),
        b = Math.sin(theta),
        scale = Math.max(Math.abs(a), Math.abs(b));
      return [a / scale, b / scale];
    }
    const id = owner + "." + key + (compact ? "" : "." + String(i));
    for (let j = 0; j < count; j++) {
      const [a, b] = vertex(j),
        [c, e] = vertex(j + 1);
      const reach = 0.09 + 0.34 * p.screens;
      // The tips remain strictly inside the aperture. The uncovered region is
      // a real optical gap. No opaque backing plane is needed to draw a pattern.
      const tip: V = wall.at(
        x + ((a + c) * w * (1 - fraction)) / 4,
        y + ((b + e) * h * (1 - fraction)) / 4,
        reach,
      );
      d.face(
        id,
        "SunScreen",
        j % 2 === 0 ? "trim" : "panel",
        outward,
        [
          wall.at(x + (a * w) / 2, y + (b * h) / 2, 0),
          wall.at(x + (c * w) / 2, y + (e * h) / 2, 0),
          tip,
        ],
        { parent: owner },
      );
    }
  }
}

/** @param wall - One occupied elevation.
 * @param cut - Window receiving the exterior diagonal ties.
 * @param index - Stable horizontal ordinal, independent of the camera.
 * @param owner - The supporting curtain or window assembly.
 * Place a sequence of diagonal truss members between horizontal frame rails.
 * Alternating the sign by floor continues the zigzag over stacked openings. */
export function truss(wall: Elevation, cut: Opening, index: number, owner: string): void {
  const { p, d, edge, compact } = wall;
  if (!p.bracing) return;
  const timber = p.medieval > Math.max(p.highTech, p.scifi);
  const role = timber ? "TimberBrace" : "FacadeTruss";
  const finish: Finish = timber ? "beam" : p.highTech > 0.35 ? "accent" : "metal";
  const gauge = 0.056 + 0.126 * p.bracing;
  if (timber) {
    // In a half-timbered frame a glazed panel is infill between posts. Fit
    // the short knee braces in its opaque apron or half-pier, not over the pane.
    const key = "tie" + String(index);
    const post = Math.min(gauge, cut.margin * 0.74);
    const full = cut.width + cut.margin * 2;
    const rail = Math.min(gauge, cut.sill, wall.height - cut.head);
    for (const s of [-1, 1]) {
      const x = cut.u + s * (cut.width / 2 + cut.margin / 2);
      wall.box(owner, key, role, finish, [x, wall.height / 2, 0.04], [post, wall.height, 0.08]);
      const y = s > 0 ? cut.head + rail / 2 : cut.sill - rail / 2;
      wall.box(owner, key, role, finish, [cut.u, y, 0.049], [full, rail, 0.098]);
      if (cut.sill > 0.32) {
        const run = Math.min(cut.width * 0.38, cut.sill);
        wall.beam(
          owner,
          key,
          role,
          finish,
          [x, rail / 2, 0.05],
          [x - s * run, cut.sill - rail / 2, 0.05],
          post * 0.74,
          0.1,
        );
      } else if (cut.margin > 0.2) {
        wall.beam(
          owner,
          key,
          role,
          finish,
          [x, cut.head - 0.5, 0.05],
          [x + (s * cut.margin) / 2, cut.head, 0.05],
          post * 0.74,
          0.1,
        );
      }
    }
    return;
  }
  const segments = Math.min(
    compact ? 6 : 12,
    Math.max(1, Math.round(cut.width / (6.8 - 3.5 * p.bracing))),
  );
  const span = cut.width / segments;
  // The projecting truss sits outside folded screens and the spring mould.
  // Connect the extra stand-off to the wall with a deeper gusset at each node.
  const offset = Math.max(p.screens ? 0.11 + 0.34 * p.screens : 0, arched(wall) ? 0.2 : 0);
  for (let i = 0; i < segments; i++) {
    const key = "tie" + String(index) + (compact ? "" : "." + String(i));
    const x = cut.u - cut.width / 2 + i * span;
    const up = (edge.floor + index + i) % 2 === 0;
    const low = cut.sill,
      high = cut.head;
    const a: V = [x, up ? low : high, offset + gauge / 2];
    const b: V = [x + span, up ? high : low, offset + gauge / 2];
    wall.beam(owner, key, role, finish, a, b, gauge, gauge);
    if (d.level === 0 || (offset && d.level === 1)) {
      // Gussets bear directly on the lintel and sill. Their return reaches
      // the face of the tie, even on a recessed strip of glazing.
      // Consecutive diagonals share one gusset at their common node.
      for (const [u, y] of i === 0 ? [a, b] : [b])
        wall.box(
          owner,
          key,
          role,
          "dark",
          [u, y, gauge * 0.53 + offset / 2],
          [gauge * 1.32, gauge * 1.32, gauge * 1.06 + offset],
        );
    }
    if (
      d.level < 2 &&
      p.scifi > 0.4 &&
      p.lighting &&
      d.random(owner + key + ".lit") >= p.abandonment
    )
      wall.beam(
        owner,
        key,
        role,
        "light",
        [a[0], a[1], offset + gauge + 0.012],
        [b[0], b[1], offset + gauge + 0.012],
        gauge * 0.35,
        0.024,
      );
  }
}

/** @param wall - Non-bridge elevation. Continuous horizontal trim is independent of
 * the number of apertures, including on opaque exhibition and service panels. */
export function course(wall: Elevation): void {
  const { p, edge, height, d, length } = wall;
  if (!p.bands || d.level === 2) return;
  // The upper course projects over, but never crosses, the entrance lintel.
  // At a 3.2 m floor the maximum 300 mm band stays above the full clearance.
  const h = 0.025 + 0.14 * p.bands + 0.13 * p.brutalism;
  const depth = 0.04 + 0.17 * p.bands + 0.2 * p.streamline;
  const span = length + 2 * p.wallThickness;
  const stock: Finish =
    Math.max(p.medieval, p.japanese) > 0.42 ? "beam" : p.constructivism > 0.5 ? "accent" : "trim";
  wall.box(
    edge.id,
    "belt",
    "StringCourse",
    stock,
    [length / 2, height - h / 2, depth / 2],
    [span, h, depth],
  );
  if (d.level === 0 && Math.max(p.bands, p.streamline, p.artDeco) > 0.48)
    wall.box(
      edge.id,
      "belt",
      "StringCourse",
      "panel",
      [length / 2, height - h - 0.036, depth * 0.38],
      [span, 0.072, depth * 0.76],
    );
}
