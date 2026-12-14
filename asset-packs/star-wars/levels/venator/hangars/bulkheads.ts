import { need } from "../../invisible-hand/main-hangar/identity";
import type { Loop } from "../../invisible-hand/main-hangar/metal";
import { endWall, sideWall, rect, type HangarStock } from "./plating";

const sides = [-1, 1] as const;
/** Repeat a real, recessed servicing volume instead of a luminous rectangle.
 * Each wall face is a trapezoid with raked jambs, a return soffit and its
 * own backplate. Only the edge strips emit; the interior itself stays dark
 * or bright according to the viewer's light rig. */
export function repairBays(w: HangarStock) {
  const { c, x, z, h, pitch, wall, main } = w.p,
    top = h * c.bayHeight;
  for (const s of sides) {
    const g = sideWall(w, s),
      side = s < 0 ? "port" : "starboard",
      D = -wall;
    w.anchor(side, "side", [s * wall, 0, 0]);
    g.plate(side + ".shell", "shell", "cut", 0, h / 2, c.length, h, -x, undefined, 0, true);
    // Solid upper fascia, inset behind the brighter bearing rim.
    g.plate(
      side + ".fascia",
      "fascia",
      "rail",
      0,
      (h + top) / 2,
      c.length,
      h - top,
      D,
      undefined,
      0,
      true,
    );
    for (const t of sides)
      g.plate(
        side + (t < 0 ? ".aft" : ".fore"),
        "post",
        "jade",
        t * (z - (1 + c.reveal) / 2),
        top / 2,
        1 + c.reveal,
        top,
        D,
        undefined,
        0,
        true,
      );
    const half = (pitch * c.bayWidth) / 2,
      rake = half * 2 * c.rake;
    for (let i = 0; i < c.bays; i++) {
      const u = (i + 0.5 - c.bays / 2) * pitch,
        b = side + ".bay." + String(i);
      w.anchor(b, "bay", g.at(u, 0, D));
      const mouth: Loop = [
        [u - half, 0],
        [u + half, 0],
        [u + half - rake, top],
        [u - half + rake, top],
      ];
      // Three sides only: a common continuous deck is already the floor.
      for (const j of [1, 2, 3]) {
        const a = need(mouth[j]),
          t = need(mouth[(j + 1) % 4]);
        w.skin(
          b + ".return." + String(j),
          j === 2 ? "soffit" : "jamb",
          "wall",
          j === 2 ? [0, -1, 0] : [0, 0, j === 1 ? -1 : 1],
          g.at(...a, D),
          g.at(...t, D),
          g.at(...t, -x),
          g.at(...a, -x),
          true,
        );
      }
      g.plate(
        b + ".head",
        "header",
        main ? "guide" : "steel",
        u,
        top + c.strip * 0.5,
        2 * (half - rake),
        c.strip,
        D + 0.055,
      );
      for (const t of sides) {
        const id = b + (t < 0 ? ".left" : ".right");
        const lower = u + t * half,
          upper = lower - t * rake,
          limit = u + (t * pitch) / 2;
        g.panel(
          id,
          "jamb",
          "wall",
          [
            [lower, 0],
            [limit, 0],
            [limit, top],
            [upper, top],
          ],
          D,
          true,
        );
        // Put the light inside the jamb width, never outside the wall envelope.
        const trim = Math.min(c.strip, (pitch / 2 - half) * 0.62);
        g.stripe(
          id + ".rim",
          "lens",
          main ? "guide" : "steel",
          [lower + (t * trim) / 2, 0],
          [upper + (t * trim) / 2, top],
          trim,
          D + 0.056,
        );
        if (w.lod === 2) continue;
        g.stripe(
          id + ".rib",
          "brace",
          "jade",
          [lower + t * trim, 0],
          [upper + t * trim, top],
          trim * 1.8,
          D + 0.02,
        );
      }
      if (main) g.plate(b + ".toe", "light", "cool", u, 0.041, 2 * half, 0.082, D + 0.09, D - 0.07);
      if (w.lod === 2) continue;
      // High-level service paths are broken at the structural ribs, not
      // stretched across arbitrary repeat counts. Rails share one material.
      for (let j = 0; j < c.rails; j++) {
        const y = top + (h - top) * (0.35 + (0.43 * (j + 0.5)) / c.rails);
        g.plate(
          b + ".duct." + String(j),
          "duct",
          j === 0 ? "rim" : "jade",
          u,
          y,
          pitch - 0.18,
          Math.min(0.4, (0.4 * (h - top)) / c.rails),
          D + 0.18,
          D,
        );
      }
      const hb = h - top;
      g.plate(
        b + ".belt",
        "band",
        "jade",
        u,
        top + hb * 0.22,
        pitch - 0.06,
        0.13 * hb,
        D + 0.28,
        D,
      );
      g.plate(b + ".sill", "band", "steel", u, top + hb * 0.17, pitch - 0.1, 0.035 * hb, D + 0.29);
      for (let j = 0; j < c.braces; j++) {
        const at = u + pitch * ((j + 0.5) / c.braces - 0.5),
          k = b + ".stay." + String(j);
        g.plate(
          k,
          "stiffener",
          "rim",
          at,
          top + hb * 0.61,
          Math.min(0.42, pitch * 0.05),
          hb * 0.68,
          D + 0.31,
          D + 0.18,
          0.065,
        );
        if (w.lod === 0) {
          g.plate(
            k + ".pin",
            "fastener",
            "steel",
            at,
            top + hb * 0.54,
            0.13,
            0.24,
            D + 0.33,
            undefined,
            0.035,
          );
          g.plate(k + ".eye", "indicator", "pilot", at, top + hb * 0.32, 0.14, 0.06, D + 0.34);
        }
      }
      // Different pressure doors, multi-plate hatches and telltales in each
      // recess; real support columns sit at the divisions of the silhouette.
      const split = half - rake,
        height = 0.8 * top;
      g.plate(
        b + ".cover",
        "hatch",
        "jade",
        u,
        height / 2,
        split * 1.7,
        height,
        -x + 0.09,
        -x,
        0.42,
      );
      for (const t of sides) {
        const id = b + (t < 0 ? ".in" : ".out"),
          a = u + t * split * 0.402;
        g.plate(
          id,
          "leaf",
          main ? "wall" : "rail",
          a,
          height * 0.49,
          split * 0.78,
          height * 0.92,
          -x + 0.15,
          undefined,
          0.25,
        );
        g.plate(
          id + ".track",
          "rail",
          "steel",
          a + t * split * 0.28,
          height * 0.5,
          0.1,
          height * 0.73,
          -x + 0.17,
        );
        if (w.lod === 0) {
          const cap = Math.min(1.25, split * 0.48);
          for (let j = 0; j < 5; j++)
            g.plate(
              id + ".slat." + String(j),
              "slat",
              "cut",
              a,
              height * (0.76 + 0.028 * j),
              cap,
              height * 0.013,
              -x + 0.18,
            );
          g.plate(id + ".alert", "indicator", "cool", a, height * 0.6, cap, 0.12, -x + 0.2);
          g.plate(
            id + ".strip",
            "light",
            "warm",
            a,
            top * 0.91,
            split * 0.56,
            0.15,
            -x + 0.28,
            -x + 0.05,
          );
        }
      }
    }
    // Full height illuminated compression arches on the smaller side room.
    // Lower and upper flares are real folded stock, not gradients on a wall.
    for (let i = 1; i < c.bays; i++) {
      const u = (i - c.bays / 2) * pitch,
        id = side + ".rib." + String(i),
        span = Math.min(main ? 0.65 : 1.5, pitch * (1 - c.bayWidth) * 0.86);
      const reach = main ? 0.52 : 1.75,
        toe = main ? 0.32 : 1.35;
      const path = [
        [0, reach],
        [toe, 0.35],
        [h - toe, 0.35],
        [h, reach],
      ] as const;
      w.anchor(id, "brace", g.at(u, 0, D));
      for (let j = 0; j < 3; j++) {
        const [y, a] = need(path[j]),
          [v, b] = need(path[j + 1]);
        const edge = (part: string, offset: number, width: number, solid: boolean) => {
          const A = g.at(u - width / 2, y, D + a + offset),
            B = g.at(u + width / 2, y, D + a + offset),
            C = g.at(u + width / 2, v, D + b + offset),
            E = g.at(u - width / 2, v, D + b + offset);
          w.skin(part, solid ? "brace" : "lens", solid ? "jade" : "warm", g.N, A, B, C, E, solid);
          if (solid)
            for (const t of sides)
              w.skin(
                part,
                "brace",
                "rail",
                [0, 0, t],
                t < 0 ? A : B,
                t < 0 ? E : C,
                g.at(u + (t * width) / 2, v, D),
                g.at(u + (t * width) / 2, y, D),
                true,
              );
        };
        edge(id + ".shoe." + String(j), 0, span, true);
        if (!main) edge(id + ".bar." + String(j), 0.025, span * 0.32, false);
      }
    }
  }
}

/** Cut an actual square pressure join across the full wall thickness. All
 * jambs face the void, while the receiving corridor owns everything behind
 * the negative-Z boundary. A sealed forward wall has no phantom socket. */
export function crewWall(w: HangarStock, s: -1 | 1) {
  const { c, x, z, h, crew } = w.p,
    g = endWall(w, s),
    d = -z + c.reveal,
    id = s < 0 ? "crew" : "bow";
  const dx = crew.at[0],
    half = c.doorWidth / 2,
    top = c.doorHeight;
  w.anchor(id, "panel", g.at(0, 0, d));
  if (s > 0) g.plate(id + ".blank", "plate", "rail", 0, h / 2, c.width, h, d, -z, 0, true);
  else {
    for (const t of sides) {
      const u = dx + t * half;
      g.plate(
        id + ".jamb." + String(t),
        "jamb",
        "rail",
        (u + t * x) / 2,
        top / 2,
        x - u * t,
        top,
        d,
        -z,
        0,
        true,
      );
      g.plate(
        id + ".post." + String(t),
        "post",
        "steel",
        u + t * 0.18,
        (top + 0.34) / 2,
        0.36,
        top + 0.34,
        d + 0.23,
        d,
        0,
        true,
      );
      g.plate(
        id + ".guide." + String(t),
        "light",
        "warm",
        u + t * 0.18,
        top * 0.48,
        0.09,
        top * 0.72,
        d + 0.24,
      );
    }
    g.plate(id + ".header", "header", "rail", 0, (h + top) / 2, c.width, h - top, d, -z, 0, true);
    g.plate(id + ".beam", "beam", "wall", dx, top + 0.17, c.doorWidth, 0.34, d + 0.23, d, 0, true);
    g.plate(
      id + ".lamp",
      "indicator",
      "pilot",
      dx,
      top + 0.175,
      c.doorWidth * 0.61,
      0.075,
      d + 0.24,
    );
  }
  // Make the tall end wall readable from the opposite end of a long trench.
  const row = top + 0.96,
    room = h - row;
  for (const t of sides)
    for (let j = 0; j < 3; j++) {
      const u = t * x * (0.19 + 0.23 * j),
        post = id + ".pier." + String(t + 1) + "." + String(j);
      g.plate(post, "post", "jade", u, row + room * 0.43, x * 0.11, room * 0.86, d + 0.33, d, 0.32);
      g.plate(post + ".lens", "light", "guide", u, row + room * 0.44, 0.19, room * 0.66, d + 0.35);
      if (w.lod < 2)
        for (let i = 0; i < 6; i++)
          g.plate(
            post + ".clip." + String(i),
            "fastener",
            "ink",
            u,
            row + room * (0.14 + 0.117 * i),
            0.24,
            0.095,
            d + 0.36,
          );
    }
  g.plate(
    id + ".loft",
    "housing",
    "wall",
    0,
    row + room * 0.75,
    x * 1.42,
    room * 0.21,
    d + 0.64,
    d,
    0.48,
  );
  if (w.lod < 2)
    for (let j = 0; j < 14; j++) {
      const u = (j - 6.5) * x * 0.089;
      g.plate(
        id + ".slot." + String(j),
        "well",
        "cut",
        u,
        row + room * 0.75,
        x * 0.077,
        room * 0.094,
        d + 0.65,
        undefined,
        0.12,
      );
      if (w.lod === 0)
        g.plate(
          id + ".locator." + String(j),
          "indicator",
          j % 3 ? "warm" : "pilot",
          u,
          row + room * 0.74,
          x * 0.036,
          0.085,
          d + 0.66,
        );
    }
}

/** A genuine clipped portal to the outside. Four steel margins and four
 * corner triangles leave a void through the hull. No star image or opaque
 * proxy is painted over the bay: only an optional transmissive optical field. */
export function flightGate(w: HangarStock) {
  const { x, z, h, flightHalf: r, flightTop: t, bevel: k, c } = w.p,
    g = endWall(w, 1),
    d = -z + 0.45;
  const rim = (v: number) => rect(0, t / 2, 2 * r - 2 * v, t - 2 * v, k);
  w.anchor("gate", "seal", [0, 0, z]);
  for (const s of sides) {
    g.plate(
      "gate.jamb." + String(s),
      "jamb",
      "jade",
      (s * (x + r)) / 2,
      h / 2,
      x - r,
      h,
      d,
      -z,
      0,
      true,
    );
    for (const sign of sides) {
      const y = sign > 0 ? t : 0;
      g.panel(
        "gate.clip." + String(s) + "." + String(sign),
        "fillet",
        "jade",
        [
          [s * r, y],
          [s * (r - k), y],
          [s * r, y - sign * k],
        ],
        d,
        true,
      );
    }
    if (w.lod < 2)
      for (let j = 0; j < 4; j++) {
        const zone = w.p.wall - r,
          u = s * (r + zone * (0.14 + 0.23 * j)),
          id = "gate.power." + String(s) + "." + String(j);
        g.plate(id, "post", "rim", u, t / 2, zone * 0.185, t * 0.95, d + 0.19, d, 0.16);
        g.plate(id + ".guide", "lens", "cool", u, t / 2, zone * 0.078, t * 0.84, d + 0.22);
        if (w.lod === 0)
          for (let i = 0; i < 9; i++)
            g.plate(
              id + ".slat." + String(i),
              "slat",
              "ink",
              u,
              t * (0.1 + 0.1 * i),
              zone * 0.2,
              0.21,
              d + 0.25,
            );
      }
  }
  g.plate("gate.head", "header", "jade", 0, (h + t) / 2, 2 * r, h - t, d, -z, 0, true);
  g.band("gate.gasket", "seal", "steel", rim(0), rim(0.48), d, d, true);
  g.band("gate.return", "trim", "wall", rim(0.48), rim(0.48), d, -z, true, true);
  // Two narrow glass inserts bracket the pressure seal. The clear
  // centre is not an emissive decal and remains open in the collider.
  g.band("gate.light", "light", "guide", rim(0.22), rim(0.45), d + 0.03);
  g.band("gate.white", "light", "warm", rim(0.01), rim(0.13), d + 0.025);
  g.band("gate.outer", "lens", "guide", rim(0.08), rim(0.28), -z + 0.01);
  if (c.atmosphere) g.panel("gate.field", "field", "field", rim(0.48), -z + 0.18);
}
