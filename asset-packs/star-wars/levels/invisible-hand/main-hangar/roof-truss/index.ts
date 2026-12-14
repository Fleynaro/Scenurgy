import { need } from "../identity";
import type { Foundry } from "../metal";
import { Plane, along, down, fore, up } from "../metal";

/** Square-ended strips project half their width onto the vertical axis.
 * Keep the original centreline and narrow only trims that would pierce a
 * shallow girder. The load-bearing plates and all seats remain unchanged.
 * @param width - Nominal strip width in metres.
 * @param run - Horizontal distance between the two ends.
 * @param rise - Vertical distance between the two ends.
 * @param margin - Smaller end clearance to the reserved envelope. */
function webWidth(width: number, run: number, rise: number, margin: number): number {
  return Math.min(width, (2 * margin * Math.hypot(run, rise)) / run);
}

/** @param f - Shared foundry. The deckhead supports transverse box girders
 * at beamY. Two lower longitudinal rail feet are the actual −Y carriage
 * datums. No optical rivet is allowed to displace a mating surface. */
export function roofTruss(f: Foundry) {
  const { p, lod } = f,
    { c, x, h, top, cross, beamY, railX, z } = p;
  const g = new Plane(f, [0, h, 0], along, fore, down);
  f.partAt("main.roof", "roof", g.origin);
  g.plate("main.roof.skin", "roof", "cut", 0, 0, 2 * x, 2 * z, 0, undefined, 0, true);
  // Transverse plate rows share one central seam, with recessed latch
  // housings on alternating rows and low-cost paint in distant views.
  const DX = (2 * x) / 8,
    DZ = (2 * z) / c.roofPanels;
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < c.roofPanels; j++) {
      const id = "main.roof.sheet." + String(i) + "." + String(j),
        u = -x + DX * (i + 0.5),
        v = -z + DZ * (j + 0.5);
      g.plate(id, "plate", i % 2 === 0 ? "rim" : "rail", u, v, DX - 0.114, DZ - 0.11, 0.122);
      if (lod === 0) {
        g.plate(
          id + ".grille",
          "grille",
          "ink",
          u,
          v,
          DX * 0.54,
          DZ * 0.135,
          0.144,
          undefined,
          0.046,
        );
        for (let m = -1; m <= 1; m++)
          g.plate(
            id + ".slat." + String(m + 1),
            "slat",
            "brass",
            u,
            v + m * 0.031 * DZ,
            DX * 0.391,
            0.023,
            0.152,
          );
      }
    }
  for (const [i, v] of cross.entries()) {
    const id = "main.roof.beam." + String(i),
      D = h - beamY;
    // The actual fan and festoon seats are on the carrier's underside.
    g.plate(id, "beam", "rim", 0, v, 2 * x, 3.38, D, 0.017, 0, true);
    for (const side of [-1, 1]) {
      const k = id + (side < 0 ? ".low" : ".high");
      g.plate(k, "band", "cut", 0, v + side * 1.515, 2 * x, 0.286, D + 0.022);
      // The web occupies the otherwise blank vertical face, offset 2 cm from
      // the load-bearing beam. Gaskets repeat at a common station on both faces.
      // Keeping them off the underside preserves the independent fan seats.
      const face = new Plane(f, [0, beamY, v + side * 1.69], along, up, [0, 0, side]);
      face.plate(k + ".web", "band", "rail", 0, 0.47 * D, 2 * x, 0.786 * D, 0.013);
      face.plate(k + ".trace", "band", "jade", 0, 0.133 * D, 2 * x, 0.143 * D, 0.019);
      for (let j = 0; j < c.roofPanels; j++) {
        const u = ((j + 0.5 - c.roofPanels / 2) * 2 * x) / c.roofPanels;
        const b = k + ".clamp." + String(j);
        const t = Math.min(0.73, (x * 0.29) / c.roofPanels);
        const brace = webWidth(t, 0.86 * t, 0.888 * D, 0.048 * D);
        face.line(
          b,
          "brace",
          "cut",
          [u - 0.43 * t, 0.048 * D],
          [u + 0.43 * t, 0.936 * D],
          brace,
          0.071,
          lod === 0 ? 0.029 : undefined,
        );
        if (lod === 0)
          face.line(
            b + ".bead",
            "trim",
            "rim",
            [u - 0.48 * t, 0.048 * D],
            [u + 0.38 * t, 0.936 * D],
            brace * 0.61,
            0.075,
          );
      }

      for (let j = 0; j < c.roofPanels; j++) {
        const u = ((j + 0.5 - c.roofPanels / 2) * 2 * x) / c.roofPanels;
        if (Math.abs(Math.abs(u) - railX) < c.girder * 0.62) continue;
        g.plate(
          k + ".lamp." + String(j),
          "light",
          "warm",
          u,
          v + side * 1.515,
          0.372,
          0.211,
          D + 0.041,
        );
        if (lod !== 2)
          g.plate(
            k + ".mirror." + String(j),
            "light",
            "warm",
            u + 0.473,
            v + side * 1.515,
            0.177,
            0.211,
            D + 0.041,
          );
      }
    }
  }
  for (const side of [-1, 1]) {
    const X = side * railX,
      w = c.girder,
      id = side < 0 ? "main.roof.port" : "main.roof.starboard",
      D = h - top;
    g.plate(id, "beam", "rail", X, 0, w, 2 * z, D, 0.111, 0, true);
    for (const [i, t] of [-1, 1].entries()) {
      const k = id + ".track." + String(i),
        x = X + t * w * 0.416;
      const flank = new Plane(f, [X + t * w * 0.5, top, 0], fore, up, [t, 0, 0]);
      // Two longitudinal bands and inclined ribs give the dark service trunk
      // a readable side profile from standing eye height, not only from below.
      flank.plate(k + ".side", "band", "rim", 0, D * 0.461, 2 * z, 0.85 * D, 0.014);
      flank.plate(k + ".stripe", "band", "cut", 0, D * 0.173, 2 * z, 0.222 * D, 0.024);
      for (let j = 0; j < c.roofPanels; j++) {
        const v = (j + 0.5 - c.roofPanels / 2) * DZ,
          b = k + ".boot." + String(j);
        flank.line(
          b,
          "rail",
          "rail",
          [v - 0.156 * DZ, D * 0.03],
          [v + 0.045 * DZ, D * 0.9],
          // The rail seat reserves 63 mm below the lower face for trim.
          webWidth(0.732, 0.201 * DZ, 0.87 * D, Math.min(0.1 * D, 0.03 * D + 0.063)),
          0.052,
          lod ? 0.024 : undefined,
        );
        if (lod === 0) {
          flank.line(
            b + ".lip",
            "trim",
            "cut",
            [v - 0.122 * DZ, D * 0.03],
            [v + 0.079 * DZ, D * 0.9],
            0.07,
            0.063,
          );
          flank.plate(b + ".low", "light", "cool", v - 0.3 * DZ, 0.113 * D, 0.219, 0.152, 0.058);
          flank.plate(b + ".high", "light", "cool", v - 0.215 * DZ, 0.113 * D, 0.219, 0.152, 0.058);
        }
      }
      g.plate(k, "track", "ink", x, 0, 0.182, 2 * z, D + 0.033, D);
      if (lod < 2) g.plate(k + ".lip", "rail", "steel", x, 0, 0.052, 2 * z, D + 0.046);
    }
    // Do not print a light through a mounting plate. The end-zone gap
    // derives from the sibling's 2.6m bogie footprint and this pair width.
    for (let i = 0; i < c.roofPanels; i++) {
      const v = -z + DZ * (i + 0.5),
        key = id + ".span." + String(i);
      if (Math.abs(Math.abs(v) - need(p.craneSeats[1]).pose.position[2]) < 1.61) continue;
      if (lod !== 2) {
        g.plate(key, "plate", "cut", X, v, w * 0.604, DZ * 0.53, D + 0.019);
        for (let j = 0; j < 3; j++)
          g.plate(
            key + ".slit." + String(j),
            "slat",
            "brass",
            X,
            v + DZ * (j - 1) * 0.061,
            w * 0.505,
            DZ * 0.022,
            D + 0.03,
          );
      }
      for (let j = 0; j < c.spots; j++) {
        const t = (j + 0.5 - c.spots / 2) / c.spots;
        const z = v + DZ * t;
        if (Math.abs(Math.abs(z) - need(p.craneSeats[1]).pose.position[2]) < 1.38) continue;
        for (const a of [-1, 1])
          g.plate(
            key + ".light." + String(j) + "." + String(a + 1),
            "light",
            "cool",
            X + w * a * 0.33,
            z,
            0.244,
            0.244,
            D + 0.063,
          );
      }
    }
    // A stepped wall cornice, dark straps and sloped outer haunch distinguish
    // each bay while the rail remains continuous over the entire deck.
    for (let j = 0; j < c.bays; j++) {
      const id = "main.roof.return." + String(side + 1) + "." + String(j),
        v = (j + 0.5 - c.bays * 0.5) * p.pitch;
      const a = x - 2.32,
        depth = D - 0.23;
      g.plate(id, "soffit", "rim", side * a, v, 4.64, p.pitch - 0.036, depth, 0.065, 0, true);
      g.plate(
        id + ".cover",
        "vent",
        "wall",
        side * a,
        v,
        3.46,
        p.pitch * 0.46,
        depth + 0.113,
        depth,
      );
      if (lod !== 2)
        for (let i = 0; i < 4; i++) {
          const u = side * (a + (i - 1.5) * 0.677);
          g.plate(
            id + ".slot." + String(i),
            "grille",
            "cut",
            u,
            v,
            0.272,
            p.pitch * 0.28,
            depth + 0.132,
          );
          if (!lod)
            g.plate(
              id + ".inset." + String(i),
              "lens",
              "warm",
              u,
              v,
              0.05,
              p.pitch * 0.19,
              depth + 0.141,
            );
        }
      if (!lod) {
        g.plate(
          id + ".housing",
          "housing",
          "cut",
          side * a,
          v,
          0.634,
          0.674,
          depth + 0.176,
          depth + 0.139,
          0.061,
        );
        for (let m = -1; m <= 1; m++)
          g.plate(
            id + ".pin." + String(m + 1),
            "indicator",
            "pilot",
            side * (a + m * 0.18),
            v,
            0.102,
            0.091,
            depth + 0.19,
          );
      }
    }
  }
}
