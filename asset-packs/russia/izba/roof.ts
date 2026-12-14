import type { Draft, V } from "@scenurgy/buildings-pack/houses/draft";
import { Elevation } from "../elevation";
import type { Izba } from "./parameters";

/** Wall front and rear below a common gable. Board lengths reach the exact
 * rake line. Windows fit into its narrower upper chord, not the eave width. */
function gable(e: Elevation, p: Izba, plate: number, rise: number, id: string) {
  const { d } = e,
    b = p.width / 2,
    top = plate + rise;
  d.face(
    id,
    "GableWall",
    "wood",
    [e.nx, 0, e.nz],
    [e.at(-b, plate), e.at(0, top), e.at(b, plate)],
    { parent: "roof" },
  );
  if (!d.level) {
    const n = 2 * Math.ceil(b / p.plank);
    for (let i = 0; i < n; i++) {
      const a = -b + (i * 2 * b) / n,
        c = a + ((2 * b) / n) * 0.94,
        u = (a + c) / 2;
      const height = rise * (1 - Math.max(Math.abs(a), Math.abs(c)) / b);
      if (height > 0.005)
        e.box(
          "roof",
          id + ".board" + String(i),
          "GableBoard",
          "wood",
          u,
          plate + height / 2,
          0.012,
          height > 0.01 ? c - a : (c - a) * 0.9,
          height,
          0.026,
        );
    }
  }
  const n = p.attic,
    w = Math.min(0.77, (p.width * 0.39) / Math.max(1, n)),
    h = Math.min(1.18, 0.42 * rise);
  if (h > 0.32)
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5 - n / 2) * w * 1.29,
        v = plate + rise * 0.42,
        key = id + ".window" + String(i);
      d.group(key, "Window", e.at(u, v), "roof");
      e.box(key, key + ".frame", "WindowFrame", "trim", u, v, 0.038, w, h, 0.11);
      e.box(key, key + ".pane", "WindowPane", "glass", u, v, 0.103, w * 0.78, h * 0.8, 0.019);
      if (d.level < 2) {
        e.box(key, key + ".m", "GlazingBar", "light", u, v, 0.115, 0.032, h * 0.81, 0.018);
        e.box(
          key,
          key + ".t",
          "GlazingBar",
          "light",
          u,
          v + h * 0.146,
          0.115,
          w * 0.79,
          0.032,
          0.018,
        );
        e.box(
          key,
          key + ".sill",
          "WindowSill",
          "accent",
          u,
          v - h * 0.5,
          0.09,
          w + 0.11,
          0.08,
          0.14,
        );
      }
    }
  if (p.apron > 0.025) {
    const a = Math.atan(0.3),
      run = p.apron;
    e.box(
      "roof",
      id + ".apron",
      "Canopy",
      "roof",
      0,
      plate + 0.07 - run * 0.15,
      run / 2,
      p.width + 0.41,
      0.064,
      run / Math.cos(a),
      false,
      a,
    );
    e.box(
      "roof",
      id + ".lip",
      "CanopyTrim",
      "trim",
      0,
      plate + 0.04 - run * 0.3,
      run,
      p.width + 0.44,
      0.097,
      0.065,
    );
    if (!d.level)
      for (let j = 0; j < p.width / p.ribPitch; j++) {
        const at = j * p.ribPitch - b;
        e.box(
          "roof",
          id + ".folds",
          "RoofRib",
          "roof",
          at,
          plate + 0.106 - run * 0.15,
          run / 2,
          0.032,
          0.024,
          run / Math.cos(a),
          false,
          a,
        );
      }
  }
}
/** @param plate - Top of the wall plate. @param d - Requested detail. The
 * roof is ruled from a sagging ridge line to independently overhung eaves.
 * Each half has a continuous underdeck; corrosion can remove a finish
 * strip, never the entire support underneath a chimney or dormer. */
export function crown(d: Draft, p: Izba, plate: number) {
  const x = p.width / 2 + p.overhang,
    z = p.depth / 2 + p.verge;
  const hip = p.hip > 0,
    inset = hip ? Math.max(p.verge + 0.33, p.hip * z * 0.96) : 0;
  const ridge = z - inset,
    slope = Math.tan((p.pitch * Math.PI) / 180),
    rise = x * slope;
  const sag = Math.min(0.47, 0.33 * rise) * (p.sag * 0.84 + 0.16 * p.abandonment);
  const edge = plate + 0.05,
    top = edge + rise,
    opts = { parent: "roof" };
  d.group("roof", "Roof", [0, plate, 0], "building");
  d.box(
    "roof.plate",
    "RoofDeck",
    "floor",
    [0, plate - 0.06, 0],
    [p.width + 0.17, 0.17, p.depth + 0.17],
    { ...opts, solid: true },
  );
  const n = d.level === 2 ? 4 : d.level === 1 ? 10 : Math.ceil((z * 2) / p.ribPitch);
  for (const sign of [-1, 1]) {
    const id = sign > 0 ? "roof.east" : "roof.west";
    // v is longitudinal position (-1..1), t runs from ridge to eaves.
    // Settling bends the ridge but the lower seam still meets a level plate.
    const point = (v: number, t: number, dy = 0): V => [
      sign * x * t,
      edge + (rise - sag * (1 - v * v)) * (1 - t) + dy,
      v * (ridge + t * inset),
    ];
    const outward: V = [sign * slope, 1, 0];
    for (let i = 0; i < n; i++) {
      const a = (2 * i) / n - 1,
        b = (2 * (i + 1)) / n - 1,
        part = id + ".run" + String(i);
      const stripped =
        d.random(part + ".loss") < 0.35 * p.damage + 0.14 * p.abandonment &&
        d.random(part + ".patch") >= p.repairs;
      // The topology of a lower LOD changes. Keep the strips owned by the
      // same roof plane so its semantic/material pair also survives culling.
      const layer = (dy: number, skin: boolean) => {
        const role = skin ? "roof" : "floor",
          owner = skin ? id : id + ".deck",
          type = skin ? "RoofPlane" : "RoofDeck";
        const v: V = skin ? outward : [-outward[0], -1, 0];
        const A = point(a, 0, dy),
          B = point(b, 0, dy),
          C = point(b, 1, dy),
          D = point(a, 1, dy);
        d.face(owner, type, role, v, [A, B, C], opts);
        d.face(owner, type, role, v, [A, C, D], opts);
        if (!skin && stripped && !d.level) {
          const E = point(a, 0, dy + 0.024),
            F = point(b, 0, dy + 0.024),
            G = point(b, 1, dy + 0.024),
            H = point(a, 1, dy + 0.024);
          d.face(owner, type, role, outward, [E, F, G], opts);
          d.face(owner, type, role, outward, [E, G, H], opts);
        }
      };
      layer(-0.064, false);
      if (d.level > 0 || !stripped) layer(0.018, true);
      else {
        // Expose broken-backed strips only over part of a slope.
        const t = 0.29 + 0.5 * d.random(part + ".remnant");
        d.face(
          id,
          "RoofPlane",
          "roof",
          outward,
          [point(a, 0, 0.018), point(b, 0, 0.018), point(b, t, 0.018), point(a, t, 0.018)],
          opts,
        );
      }
      if (sign > 0)
        d.beam(
          "roof.ridge",
          "RoofRidge",
          "roof",
          point(a, 0, 0.051),
          point(b, 0, 0.051),
          0.114,
          0.21,
          opts,
        );
      if (d.level === 0 && !stripped) {
        const fold = p.roof === "corrugated",
          foldHalf = Math.min(0.036, p.ribPitch * 0.23);
        if (fold) {
          const l = foldHalf / z,
            m = (a + b) / 2;
          for (const side of [-1, 1]) {
            const at = m + l * side;
            d.face(
              id + ".ribs",
              "RoofRib",
              "roof",
              outward,
              [
                point(at, 0, 0.018),
                point(m, 0, 0.018 + p.ribHeight),
                point(m, 1, 0.018 + p.ribHeight),
                point(at, 1, 0.018),
              ],
              opts,
            );
          }
        } else if (p.roof !== "slate")
          d.beam(
            id + ".ribs",
            "RoofRib",
            "roof",
            point(a, 0, 0.024),
            point(a, 1, 0.024),
            p.ribHeight * 1.85,
            0.035,
            opts,
          );
      }
    }
    d.box(
      id + ".edge",
      "Eaves",
      "trim",
      [sign * x, edge - 0.041, 0],
      [0.117, 0.179, z * 2 + 0.094],
      opts,
    );
    const key = sign > 0 ? "roof.front" : "roof.rear",
      peak: V = [0, top, sign * ridge];
    for (const side of [-1, 1]) {
      const end: V = [side * x, edge, sign * z];
      d.beam(
        key + ".rake" + String(side),
        "HipRafter",
        hip ? "roof" : "trim",
        peak,
        end,
        0.145,
        0.177,
        opts,
      );
      if (!hip && d.level < 2) {
        d.beam(
          key + ".band" + String(side),
          "Bargeboard",
          "accent",
          [0, top - 0.117, sign * z],
          [side * x, edge - 0.117, sign * z],
          0.083,
          0.149,
          opts,
        );
        if (!d.level && p.lace > 0.1) {
          const count = Math.floor(6 * x * p.lace);
          for (let j = 0; j < count; j++) {
            const t = (j + 0.43) / count;
            if (d.random(key + ".loss" + String(j)) < p.damage) continue;
            d.box(
              key + ".lace",
              "CarvedMotif",
              "trim",
              [x * t * side, top - rise * t - 0.167, sign * z],
              [0.088, 0.093, 0.117],
              { ...opts, rotateZ: 0.785 },
            );
          }
        }
      }
    }
    if (hip) {
      d.face(
        key,
        "RoofPlane",
        "roof",
        [0, 1, sign],
        [
          [-x, edge + 0.018, sign * z],
          [x, edge + 0.018, sign * z],
          [0, top + 0.018, sign * ridge],
        ],
        opts,
      );
      d.face(
        key + ".deck",
        "RoofDeck",
        "floor",
        [0, -1, 0],
        [
          [-x, edge - 0.064, sign * z],
          [x, edge - 0.064, sign * z],
          [0, top - 0.064, sign * ridge],
        ],
        opts,
      );
      d.box(key + ".edge", "Eaves", "trim", [0, edge - 0.04, sign * z], [2 * x, 0.19, 0.1], opts);
      if (!d.level)
        for (let i = 1; i < (2 * x) / p.ribPitch; i++) {
          const u = i * p.ribPitch - x,
            t = Math.abs(u) / x;
          d.beam(
            key + ".ribs",
            "RoofRib",
            "roof",
            [u, top - rise * t + 0.02, sign * (ridge + t * inset)],
            [u, edge + 0.02, sign * z],
            0.042,
            0.034,
            opts,
          );
        }
    } else {
      const facing = new Elevation(d, sign === 1 ? 0 : Math.PI, p.depth / 2);
      const heel = top - (slope * p.width) / 2;
      facing.box(
        "roof",
        key + ".heel",
        "GableWall",
        "wood",
        0,
        (heel + plate) / 2,
        -0.04,
        p.width,
        heel - plate,
        0.09,
      );
      gable(facing, p, heel, (p.width / 2) * slope, key);
    }
  }
  for (let j = 0; j < p.flues; j++) {
    const id = "roof.flue" + String(j),
      u = (-p.stackOffset * p.width) / 2,
      v = (j - (p.flues - 1) / 2) * Math.min(2.48, p.depth * 0.3),
      y = Math.max(edge, top + p.chimneyHeight - Math.abs(u) * slope);
    d.box(id, "Chimney", "brick", [u, (plate + y) / 2, v], [0.52, y - plate, 0.57], opts);
    d.box(id + ".cap", "ChimneyCap", "brick", [u, y, v], [0.66, 0.17, 0.71], opts);
    if (d.level < 2)
      d.box(id + ".bore", "VentilationSlot", "dark", [u, y + 0.087, v], [0.31, 0.021, 0.34], opts);
  }
  if (p.dormer) {
    // A real cheek and a small shed roof intersect the main slope. Clamp the
    // width to the available hip chord so the dormer does not hang over an end.
    const u = x * 0.64,
      w = Math.min(2.1, z * 0.56),
      base = edge + (rise - sag) * 0.36,
      h = Math.min(1.29, 0.56 * rise);
    const e = new Elevation(d, Math.PI / 2, u),
      id = "roof.dormer",
      run = 0.58 * x;
    d.group(id, "Window", e.at(0, base + h / 2), "roof");
    e.box(id, id + ".cheek", "Dormer", "wood", 0, base + h / 2 - 0.14, -run / 2, w, h + 0.28, run);
    e.box(
      id,
      id + ".frame",
      "WindowFrame",
      "trim",
      0,
      base + h * 0.5,
      0.021,
      w * 0.67,
      h * 0.7,
      0.12,
    );
    e.box(
      id,
      id + ".pane",
      "WindowPane",
      "glass",
      0,
      base + h * 0.5,
      0.092,
      w * 0.59,
      h * 0.56,
      0.028,
    );
    e.box(id, id + ".bar", "GlazingBar", "trim", 0, base + h * 0.5, 0.117, 0.051, h * 0.62, 0.047);
    e.box(
      id,
      id + ".cover",
      "ShedRoof",
      "roof",
      0,
      base + h + 0.14 * run,
      -run / 2,
      w + 0.27,
      0.103,
      run * 1.2,
      false,
      Math.atan(0.28),
    );
  }
}
