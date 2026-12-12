import type { Draft, Finish, V } from "./draft";
import type { House } from "./parameters";

/** Exposed part vocabulary. Posts, capping and balusters retain separate hit identities. */
export const terraceTypes = [
  "Foundation",
  "FloorFinish",
  "Footing",
  "Porch",
  "EntryStep",
  "Canopy",
  "Column",
  "ColumnBase",
  "KneeBrace",
  "Balcony",
  "Deck",
  "Baluster",
  "Handrail",
  "Infill",
  "Threshold",
  "PorchLamp",
  "LampHousing",
  "Cornice",
  "Joist",
  "LightStrip",
] as const;

/**
 * @param d - House survey in local metres.
 * @param p - Storey heights and resolved decoration.
 * @param width - Finished balcony frontage.
 * @param depth - Clear projection including the balustrade.
 * @param y - First upper walking plane.
 * A rail panel is made once per span in the horizontal tangent basis. Its section
 * width stays independent of yaw. Keep contact and visual simplification separate.
 */
function railing(d: Draft, p: House, width: number, depth: number, y: number) {
  const z = p.depth / 2,
    front = z + depth - 0.065,
    x = width / 2 - 0.065;
  const rail: Finish = Math.max(p.modern, p.scifi, p.industrial) > 0.45 ? "rail" : "beam";
  const parent = "balcony";
  const spans = Math.ceil((2 * x) / 1.72);
  const nodes: V[] = [[-x, y, z + 0.09]];
  for (let k = 0; k <= spans; k++) nodes.push([x * ((2 * k) / spans - 1), y, front]);
  nodes.push([x, y, z + 0.09]);
  for (const [i, [a, , b]] of nodes.entries()) {
    const key = "balcony.bay" + String(i);
    d.box(key + ".post", "Baluster", rail, [a, y + 0.5, b], [0.105, 1, 0.105], {
      parent,
      solid: true,
    });
    const next = nodes[i + 1];
    if (!next) break;
    const dx = next[0] - a,
      dz = next[2] - b;
    const length = Math.hypot(dx, dz);
    // The cap is continuous even across lost slats. Abandonment never changes the
    // bearing deck, threshold or the supported path from the stair to the door.
    d.beam(
      key + ".rail",
      "Handrail",
      rail,
      [a, y + 1.015, b],
      [next[0], y + 1.015, next[2]],
      0.08,
      0.13,
      { parent, solid: true },
    );
    if (rail === "rail" && p.industrial < 0.45) {
      if (d.random(key + ".loss") >= p.abandonment ** 2 * 0.38)
        d.beam(
          key + ".infill",
          "Infill",
          "glass",
          [a, y + 0.53, b],
          [next[0], y + 0.53, next[2]],
          0.85,
          0.03,
          { parent, solid: true },
        );
      continue;
    }
    if (d.level === 2) continue;
    d.beam(
      key + ".foot",
      "Handrail",
      rail,
      [a, y + 0.13, b],
      [next[0], y + 0.13, next[2]],
      0.083,
      0.09,
      { parent },
    );
    if (Math.max(p.russian, p.alpine, p.medieval) > 0.45) {
      for (const side of [-1, 1]) {
        d.beam(
          key + ".cross" + String(side),
          "Infill",
          "wood",
          [a, y + 0.55 + 0.385 * side, b],
          [next[0], y + 0.55 - 0.385 * side, next[2]],
          0.084,
          0.064,
          { parent },
        );
      }
    } else {
      // Keep original indices when omitting alternating spindles at medium range.
      const n = Math.ceil(length / (0.32 - 0.19 * p.railDensity));
      for (let j = 1; j < n; j++) {
        const id = key + ".bar" + String(j);
        if ((d.level === 1 && j % 2 === 0) || d.random(id) < p.abandonment ** 2 * 0.45) continue;
        d.box(
          id,
          "Baluster",
          rail,
          [a + (dx * j) / n, y + 0.56, b + (dz * j) / n],
          [0.047, 0.8, 0.047],
          { parent },
        );
      }
    }
  }
}

/**
 * @param d - Mutable local construction for one level.
 * @param p - Admitted dwelling. Zero porch still gets a landing where grade is lower.
 * The structural plinth owns the ground-floor contact. At grade an 80 mm buried
 * slab avoids a zero-thickness floor. The separate finish stops at the inside faces.
 */
export function terraces(d: Draft, p: House): void {
  const y = p.plinth,
    z = p.depth / 2;
  const t = Math.max(0.08, y);
  d.box("base", "Foundation", "stone", [0, y - t / 2, 0], [p.width + 0.12, t, p.depth + 0.12], {
    solid: true,
  });
  if (d.level === 0 && p.interior)
    d.face(
      "base.parquet",
      "FloorFinish",
      "floor",
      [0, 1, 0],
      [
        [-p.width / 2 + 0.24, y + 0.002, -z + 0.24],
        [p.width / 2 - 0.24, y + 0.002, -z + 0.24],
        [p.width / 2 - 0.24, y + 0.002, z - 0.24],
        [-p.width / 2 + 0.24, y + 0.002, z - 0.24],
      ],
      { parent: "base" },
    );
  // A minimum 1.5 m span on either side clears the widest door and leaves
  // a setback for posts. Grow towards a full-width veranda, inside the corners.
  // Both side rails must clear the folded leaf at 1.5 times the door width.
  const minimum = p.interior ? Math.max(3.2, 3 * p.doorWidth + 0.38) : 3.2;
  const width = minimum + (p.width - 0.6 - minimum) * p.terraceWidth;
  const balcony = p.floors > 1 && p.balcony > 0;
  const porch = p.porch > 0;
  const depth = porch ? 1.05 + 1.45 * p.porch : 1;
  const projection = balcony ? 1.03 + p.balcony * 1.12 : depth + 0.14;
  const beam: Finish =
    Math.max(p.scifi, p.modern, p.industrial) > 0.46
      ? "dark"
      : p.classical > 0.42
        ? "trim"
        : "beam";
  d.group("porch", "Porch", [0, y, z]);
  if (porch || y > 0) {
    // Pull the leading edge clear of the plinth nose to avoid two exposed coplanar tops.
    d.box(
      "porch.deck",
      "Deck",
      porch ? "tile" : "stone",
      [0, y - t / 2, z + (depth + 0.06) / 2],
      [porch ? width : p.doorWidth + 0.86, t, depth - 0.06],
      { parent: "porch", solid: true },
    );
  }
  // A maximum 180 mm rise applies even when the plinth height is edited
  // continuously. The deck itself is the final tread, never a duplicate step.
  const rises = Math.ceil(y / 0.18);
  for (let i = 1; i < rises; i++) {
    const h = y * (1 - i / rises),
      step = 0.31;
    d.box(
      "porch.step" + String(i),
      "EntryStep",
      "stone",
      [0, h / 2, z + depth + step * (i - 0.5)],
      [Math.min(width, p.doorWidth + 1 + 0.13 * i), h, step],
      { parent: "porch", solid: true },
    );
  }
  if (!porch && !balcony) return;
  const upper = y + p.storeyHeight;
  const plane = balcony ? upper : y + Math.min(p.storeyHeight - 0.22, 2.91);
  const soffit = plane - 0.16;
  const owner = balcony ? "balcony" : "porch";
  if (balcony) d.group(owner, "Balcony", [0, upper, z]);
  d.box(
    owner + ".cover",
    balcony ? "Deck" : "Canopy",
    balcony ? "tile" : "roof",
    [0, plane - 0.08, z + projection / 2],
    [width, 0.16, projection],
    { parent: owner, solid: true },
  );
  d.box(
    owner + ".edge",
    "Cornice",
    beam,
    [0, plane - 0.083, z + projection + 0.033],
    [width + 0.09, 0.17, 0.066],
    { parent: owner },
  );
  if (balcony) railing(d, p, width, projection, upper);
  const column = 0.14 + 0.15 * p.classical + 0.09 * p.alpine;
  const face = z + Math.min(depth, projection) - 0.22;
  if (porch) {
    const spans = Math.max(1, Math.ceil((width - 0.52) / 4));
    for (let i = 0; i <= spans; i++) {
      const x = (i / spans - 0.5) * (width - 0.52);
      // Central bays deliberately bridge the entire approach. No column may
      // invade the clear door or intercept the leading step on a narrow porch.
      if (Math.abs(x) < p.doorWidth / 2 + column + 0.24) continue;
      const key = "porch.column" + String(i);
      const shaft: Finish = p.classical > 0.4 ? "trim" : p.mediterranean > 0.5 ? "stone" : beam;
      d.box(key, "Column", shaft, [x, (soffit + y) / 2, face], [column, soffit - y, column], {
        parent: "porch",
        solid: true,
      });
      if (d.level === 2) continue;
      for (const atTop of [false, true]) {
        d.box(
          key + (atTop ? ".cap" : ".foot"),
          "ColumnBase",
          atTop ? "trim" : "stone",
          [x, atTop ? soffit - 0.09 : y + 0.09, face],
          [column + 0.1, 0.18, column + 0.1],
          { parent: key },
        );
      }
      if (Math.max(p.alpine, p.russian, p.medieval) > 0.3)
        d.beam(
          key + ".brace",
          "KneeBrace",
          beam,
          [x, soffit - 0.67, face],
          [x - Math.sign(x) * 0.63, soffit - 0.04, face],
          0.135,
          0.12,
          { parent: key },
        );
    }
  }
  if (d.level === 0) {
    // Recessed lantern pair above the traffic envelope. Losing power is separate
    // from stripping the housing, so glass and its bezel can be picked individually.
    for (const sign of [-1, 1]) {
      const id = owner + ".lamp" + String(sign);
      const x = sign * Math.min(width * 0.24, 1.4);
      d.box(id, "LampHousing", "dark", [x, soffit - 0.032, z + 0.59], [0.19, 0.064, 0.19], {
        parent: owner,
      });
      d.box(
        id + ".lens",
        "PorchLamp",
        "light",
        [x, soffit - 0.074, z + 0.59],
        [0.145, 0.02, 0.145],
        { parent: id },
      );
    }
  }
  if (p.scifi > 0.25 && d.level < 2)
    d.box(
      owner + ".light",
      "LightStrip",
      "light",
      [0, plane - 0.084, z + projection + 0.071],
      [width - 0.17, 0.038, 0.012],
      { parent: owner },
    );
}
