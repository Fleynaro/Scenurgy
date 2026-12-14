import type { Draft, Finish, V } from "@scenurgy/buildings-pack/houses/draft";
import type { Datum } from "./datum";

/** @param d - Detail schedule. @param parent - Column assembly.
 * @param id - One pickable profile. @param type - Physical part.
 * @param role - Material. @param x - Shaft axis. @param z - Projection.
 * @param y - Bottom datum. @param h - Rise. @param r - Foot radius.
 * @param t - Neck radius. @param n - Circumferential divisions. @param groove - Flutes.
 * A closed frustum assembled from convex strips. Each long arris belongs to
 * the shaft, not hundreds of independent fracture or selection targets. */
function drum(
  d: Draft,
  parent: string,
  id: string,
  type: string,
  role: Finish,
  x: number,
  z: number,
  y: number,
  h: number,
  r: number,
  t: number,
  n: number,
  groove = false,
) {
  const ring = (v: number, radius: number): V[] =>
    Array.from({ length: n }, (_, i) => {
      const angle = (2 * i * Math.PI) / n;
      const radial = radius * (groove && i % 3 === 1 ? 0.917 : 1);
      return [x + radial * Math.cos(angle), v, z + radial * Math.sin(angle)];
    });
  const a = ring(y, r),
    b = ring(y + h, t);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const l = a[i],
      m = a[j],
      u = b[i],
      v = b[j];
    if (!l || !m || !u || !v) throw Error("Incomplete shaft");
    const angle = ((i + 0.5) * 2 * Math.PI) / n;
    d.face(id, type, role, [Math.cos(angle), 0, Math.sin(angle)], [l, m, v, u], { parent });
    // A fluted ring is not convex; cap it in sectors, not one polygon fan.
    if (groove) {
      d.face(id, type, role, [0, -1, 0], [[x, y, z], l, m], { parent });
      d.face(id, type, role, [0, 1, 0], [[x, y + h, z], u, v], { parent });
    }
  }
  if (!groove) {
    d.face(id, type, role, [0, -1, 0], a, { parent });
    d.face(id, type, role, [0, 1, 0], b, { parent });
  }
}

/** @param c - Current survey. @param id - Per-occurrence shaft address.
 * @param x - Axis. @param z - Distance out of wall. @param y - Bearing elevation.
 * @param h - Head underside minus bearing. @param w - Diameter or square face.
 * Preserve a load path even as the camera drops carved profiles. */
export function column(
  c: Datum,
  id: string,
  x: number,
  z: number,
  y: number,
  h: number,
  w: number,
) {
  const { p, d, rank } = c,
    round = p.shape === "round";
  d.group(id, "Order", [x, y, z], "portico");
  const foot = Math.min(h * 0.12, w * (0.18 + 0.32 * p.capital));
  const cap = Math.min(h * 0.2, w * (0.2 + 0.65 * p.capital));
  const start = y + foot,
    body = h - foot - cap,
    head = start + body;
  const baseWidth = w * (1 + 0.44 * p.capital),
    neck = w * (1 - p.taper);
  const n =
    rank < 0 ? (rank === -1 ? 10 : 6) : rank === 0 ? 10 : rank === 1 ? 18 : rank === 2 ? 24 : 40;
  const ribs = round && p.flutes >= 4 && rank >= 2;
  if (round) {
    // The box is a narrow structural heart, not an axis-aligned collider
    // outside the rounded stone. The visible shaft keeps a continuous profile.
    const inner = 0.6 * neck;
    d.box(id + ".shaft", "Column", "stone", [x, start + body / 2, z], [inner, body, inner], {
      parent: id,
      solid: true,
    });
    drum(
      d,
      id,
      id + ".shaft",
      "Column",
      "stone",
      x,
      z,
      start,
      body,
      w / 2,
      neck / 2,
      ribs ? 3 * p.flutes : n,
      ribs,
    );
  } else
    d.box(id + ".shaft", "Column", "stone", [x, start + body / 2, z], [w, body, w], {
      parent: id,
      solid: true,
    });
  d.box(id + ".foot", "Pedestal", "brick", [x, y + foot / 2, z], [baseWidth, foot, baseWidth], {
    parent: id,
  });
  d.box(id + ".head", "Capital", "plaster", [x, head + cap * 0.5, z], [baseWidth, cap, baseWidth], {
    parent: id,
  });
  if (rank < 0 || !p.capital) return;
  if (round) {
    drum(
      d,
      id,
      id + ".torus",
      "Fillet",
      "plaster",
      x,
      z,
      start,
      foot * 0.22,
      w * 0.62,
      w * 0.57,
      n,
    );
    drum(
      d,
      id,
      id + ".neck",
      "Fillet",
      "plaster",
      x,
      z,
      head - cap * 0.19,
      cap * 0.19,
      neck * 0.52,
      baseWidth * 0.52,
      n,
    );
  } else {
    for (const side of [-1, 1])
      d.box(
        id + ".reed",
        "Fillet",
        "plaster",
        [x + side * w * 0.415, start + body / 2, z + w * 0.52],
        [w * 0.09, body, w * 0.08],
        { parent: id },
      );
  }
  d.box(
    id + ".abacus",
    "Abacus",
    "brick",
    [x, head + cap * 0.89, z],
    [baseWidth * 1.12, cap * 0.22, baseWidth * 1.12],
    { parent: id },
  );
  if (rank < 1 || !p.volutes) return;
  const count = rank === 3 ? 9 : rank === 2 ? 7 : 5;
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1) - 0.5;
    const reach = baseWidth * 0.46;
    const height = cap * (0.62 - 0.18 * Math.abs(u));
    const ray = (distance: number, v: number): V => [
      x + u * distance * 1.9,
      head + v,
      z + baseWidth * 0.5 + v * 0.18 * p.volutes,
    ];
    d.beam(
      id + ".leaf",
      "CapitalLeaf",
      "brick",
      ray(reach * 0.68, 0),
      ray(reach, height),
      (baseWidth * 0.66) / count,
      0.08 * w * p.volutes,
      { parent: id },
    );
    if (rank >= 2)
      d.box(
        id + ".scroll",
        "Volute",
        "plaster",
        ray(reach, height),
        [w * 0.088, w * 0.088, 0.15 * w * p.volutes],
        { parent: id, rotateZ: Math.PI / 4 },
      );
  }
}

/** @param c - Survey. @param parent - True parent stock. @param id - Raking cornice.
 * @param span - Total width. @param y - Spring line. @param rise - Ridge height.
 * @param front - Outward plane. @param run - Supported depth of the pitched cap.
 * Triangular front and rear closures, flat soffit and full pitched roof plates
 * meet along the same ridge. A bow below changes supports, never roof normals. */
export function pediment(
  c: Datum,
  parent: string,
  id: string,
  span: number,
  y: number,
  rise: number,
  front: number,
  run: number,
) {
  if (rise < 0.08) return;
  const { d, p, rank } = c,
    half = span / 2;
  const back = front - run;
  d.group(id, "Pediment", [0, y, front], parent);
  for (const sign of [-1, 1]) {
    const z = sign < 0 ? back : front;
    d.face(
      id + ".end",
      "GableWall",
      "wall",
      [0, 0, sign],
      [
        [-half, y, z],
        [half, y, z],
        [0, y + rise, z],
      ],
      { parent: id },
    );
    d.beam(
      id + ".roof",
      "RoofPlane",
      "roof",
      [sign * half, y, front - run / 2],
      [0, y + rise, front - run / 2],
      0.21,
      run + 0.09,
      { parent: id },
    );
    d.beam(
      id + ".rake",
      "Cornice",
      "plaster",
      [sign * (half + 0.14), y, front + 0.14],
      [0, y + rise + 0.08, front + 0.14],
      0.28,
      0.38,
      { parent: id },
    );
    if (rank >= 0)
      d.beam(
        id + ".reveal",
        "Fillet",
        "brick",
        [sign * half * 0.9, y + 0.06, front + 0.174],
        [0, y + rise * 0.91, front + 0.174],
        0.094,
        0.24,
        { parent: id },
      );
  }
  d.box(id + ".soffit", "RoofDeck", "stone", [0, y - 0.045, front - run / 2], [span, 0.12, run], {
    parent: id,
  });
  d.box(id + ".base", "Cornice", "plaster", [0, y, front + 0.095], [span + 0.48, 0.31, 0.46], {
    parent: id,
  });
  if (p.dentils && rank >= 0) {
    const n = Math.min(64, Math.max(4, Math.round(half / p.dentils)));
    for (const sign of [-1, 1])
      for (let i = 1; i < n; i++) {
        const t = i / n;
        d.box(
          id + ".dentils",
          "Dentil",
          "plaster",
          [sign * half * t, y + rise * (1 - t) - 0.15, front + 0.17],
          [(half / n) * 0.47, 0.17, 0.24],
          { parent: id, rotateZ: -sign * Math.atan2(rise, half) },
        );
      }
  }
  // The radial sunburst and two acanthus sprays are independent of the
  // rectangular crown option. The roof is complete without either motif.
  if (!p.crest || rise < 0.9) return;
  const radius = Math.min(rise * 0.31, span * 0.055) * p.crest,
    cy = y + rise * 0.42;
  const layers = rank < 0 ? 8 : rank < 2 ? 16 : 24;
  // A round boss, a milled garland and triangular petals produce a changing
  // highlight under moving light. Nothing is drawn into a wall texture.
  const arc = (i: number, r: number, z: number): V => {
    const a = (i * Math.PI * 2) / layers;
    return [Math.cos(a) * radius * r, cy + Math.sin(a) * radius * r, front + z];
  };
  for (let i = 0; i < layers; i++) {
    const half = i + 0.5;
    d.face(
      id + ".heart",
      "Medallion",
      "metal",
      [0, 0, 1],
      [[0, cy, front + 0.36], arc(i, 0.32, 0.23), arc(i + 1, 0.32, 0.23)],
      { parent: id },
    );
    d.face(
      id + ".garland",
      "Medallion",
      "plaster",
      [0, 0, 1],
      [arc(i, 0.32, 0.23), arc(i + 1, 0.32, 0.23), arc(i + 1, 0.66, 0.08), arc(i, 0.66, 0.08)],
      { parent: id },
    );
    d.beam(
      id + ".bead",
      "Medallion",
      "brick",
      arc(i, 0.49, 0.21),
      arc(i + 1, 0.49, 0.21),
      radius * 0.19,
      0.22,
      { parent: id },
    );
    const tip = arc(half, i % 2 === 0 ? 1 : 0.86, 0.056);
    for (const edge of [i, i + 1])
      d.face(
        id + ".sun",
        "MedallionRay",
        "plaster",
        [0, 0, 1],
        [arc(edge, 0.52, 0.144), arc(half, 0.58, 0.33), tip],
        { parent: id },
      );
  }
  if (rank < 0) return;
  // Two curved stems growing out from the central roundel, with paired
  // folded leaves. Taper both pitch and height towards the eaves.
  for (const sign of [-1, 1]) {
    const n = rank >= 2 ? 15 : 10;
    const step = (span * 0.331 - radius * 0.66) / n;
    const stem = (i: number): V => [
      sign * (radius * 0.66 + step * i),
      y + rise * (0.16 + 0.2 * (1 - i / n) ** 2),
      front + 0.109,
    ];
    for (let i = 0; i < n; i++) {
      const start = stem(i);
      d.beam(id + ".branch", "ReliefLeaf", "plaster", start, stem(i + 1), radius * 0.085, 0.219, {
        parent: id,
      });
      const scale = radius * (1 - (0.64 * i) / n);
      for (const side of [-1, 1]) {
        const tip: V = [
          start[0] + step * sign * 1.6,
          start[1] + scale * (side > 0 ? 0.68 : -0.44),
          front + 0.145,
        ];
        const axis: V = [
          start[0] + step * sign * 0.7,
          start[1] + side * scale * 0.22,
          front + 0.29,
        ];
        for (const direction of [-1, 1]) {
          const blade: V = [
            axis[0] + sign * direction * step * 0.53,
            axis[1] - side * direction * scale * 0.176,
            front + 0.01,
          ];
          for (const end of [start, tip])
            d.face(id + ".spray", "ReliefLeaf", "brick", [0, 0, 1], [blade, axis, end], {
              parent: id,
            });
        }
      }
    }
  }
}

/** @param c - Survey. @param parent - Supporting column cap.
 * @param x - Individual axis. @param y - Crown base. @param z - Projection.
 * @param width - Available bay. Star tips and moulded plinth are independent
 * architectural accents rather than a fixed association with an era. */
export function crown(c: Datum, parent: string, x: number, y: number, z: number, width: number) {
  const { p, d, rank } = c;
  let w = width * p.crowns;
  if (w < 0.12) return;
  const id = parent + ".crown";
  d.group(id, "RoofCrest", [x, y, z], "portico");
  const full = width * 0.94,
    h = Math.max(0, c.top + p.penthouse + p.parapet - y);
  // Elevate every crest to the parapet on a dedicated stepped pier. The
  // star's lowest rays penetrate the coping; none cross the panel face.
  if (h > 0) {
    d.box(
      id + ".pier",
      "Pedestal",
      "stone",
      [x, y + h / 2, z],
      [full * 0.86, h, Math.min(z, 1.6)],
      { parent: id },
    );
    for (const v of [0, h])
      d.box(id + ".step", "Coping", "plaster", [x, y + v, z], [full, 0.35, Math.min(z, 1.85)], {
        parent: id,
      });
    if (rank >= 0 && h > 1.32)
      d.box(
        id + ".tablet",
        "Medallion",
        "brick",
        [x, y + h * 0.51, z + Math.min(z, 1.6) * 0.5],
        [full * 0.56, h * 0.65, 0.125],
        { parent: id },
      );
  }
  y += h;
  w *= 0.68;
  d.box(id + ".base", "Pedestal", "stone", [x, y + w * 0.39, z], [w * 0.75, w * 0.78, w * 0.46], {
    parent: id,
  });
  d.box(id + ".cap", "Coping", "plaster", [x, y + w * 0.78, z], [w * 0.87, w * 0.093, w * 0.57], {
    parent: id,
  });
  d.box(
    id + ".inlay",
    "Medallion",
    "rail",
    [x, y + w * 0.43, z + w * 0.231],
    [w * 0.57, w * 0.57, 0.045],
    { parent: id },
  );
  if (rank >= 0) {
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      d.beam(
        id + ".rays",
        "MedallionRay",
        "stone",
        [x, y + w * 0.43, z + w * 0.264],
        [x + w * 0.26 * Math.cos(a), y + w * (0.43 + 0.26 * Math.sin(a)), z + w * 0.264],
        0.065 * w,
        0.066 * w,
        { parent: id },
      );
    }
  }
  const point = (k: number): V => {
    const r = (k % 2 === 0 ? 0.317 : 0.14) * w;
    return [
      x + r * Math.sin((k * Math.PI) / 5),
      y + w * 1.047 + r * Math.cos((k * Math.PI) / 5),
      z,
    ];
  };
  for (const sign of [-1, 1])
    for (let k = 0; k < 10; k++)
      d.face(
        id + ".star",
        "StarRelief",
        "plaster",
        [0, 0, sign],
        [[x, y + w * 1.047, z + sign * 0.113 * w], point(k), point(k + 1)],
        { parent: id },
      );
  if (rank >= 0)
    for (const s of [-1, 1])
      for (let k = 0; k < 4; k++) {
        d.box(
          id + ".palm",
          "ReliefLeaf",
          "brick",
          [x + s * (0.32 + 0.061 * k) * w, y + w * (0.5 - 0.06 * k), z],
          [w * 0.06, w * (1 - 0.16 * k), w * 0.41],
          { parent: id, rotateZ: -s * (0.095 + 0.086 * k) },
        );
      }
}
