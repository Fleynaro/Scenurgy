import { chart, returns, loom, hood } from "./instrumentation";
import {
  Frame,
  beam,
  sides,
  plate,
  octagon,
  mouth,
  rightAngle,
  type Shop,
  type Vec3,
} from "./craft";
import { casing, cap, crown } from "./casing";
import { chair, councilTable, instruments, light, viewport } from "./fixtures";
import type { Settings } from "./recipe";

/** @returns Finished length with human circulation at both ends. The taper
 * above the glazing adds no obstruction at chair or shoulder height. */
export const councilDepth = (c: Settings) => c.seats * c.spacing + 6.4;

/** @param f - Lower wall midpoint, +Z toward the room. The opening is
 * omitted from *both* build passes. A window is not an alternative door. */
function endWall(w: Shop, id: string, f: Frame, width: number, c: Settings) {
  const gap = c.gateWidth,
    h = c.gateHeight,
    bay = (width - gap) / 2;
  if (bay < 0.42) throw RangeError("Narrow threshold return");
  for (const s of sides) {
    const name = id + (s < 0 ? ".left" : ".right");
    w.box(
      name,
      "wall",
      "wall",
      f.at((s * (gap + bay)) / 2, 2.4, 0.11),
      [bay, 4.8, 0.22],
      true,
      f.yaw,
    );
    w.box(
      name + ".stile",
      "frame",
      "frame",
      f.at(s * (gap / 2 + 0.145), h / 2, 0.25),
      [0.29, h, 0.2],
      true,
      f.yaw,
    );
    if (w.lod < 2)
      light(w, name + ".key", f.moved(s * (gap / 2 + 0.145), h * 0.67, 0.372), h * 0.458, 0.064);
    if (bay > 1.55) {
      const x = s * (gap / 2 + bay / 2 + 0.08);
      chart(
        w,
        name + ".readout",
        f.moved(x, 2.64, 0.344),
        bay - 0.845,
        Math.min(1.58, 0.41 * bay + 0.45),
      );
      returns(w, name + ".vent", f.moved(x, 0, 0.223), c, bay - 0.65);
      if (w.lod < 2)
        for (const side of sides) {
          w.box(
            name + (side < 0 ? ".low" : ".high"),
            "trim",
            "alloy",
            f.at(x, 2.63 + side * 0.984, 0.261),
            [bay - 0.613, 0.173, 0.143],
            false,
            f.yaw,
          );
        }
    }
  }
  w.box(
    id + ".head",
    "wall",
    "frame",
    f.at(0, (4.8 + h) / 2, 0.11),
    [gap, 4.8 - h, 0.22],
    true,
    f.yaw,
  );
  if (!w.lod)
    for (let i = 0; i < 11; i++)
      w.box(
        id + ".bar." + String(i),
        "grille",
        "alloy",
        f.at((i - 5) * gap * 0.073, h + 0.31, 0.24),
        [gap * 0.045, 0.2, 0.11],
        false,
        f.yaw,
      );
}

/** Slab, panels, overhead cross members and a continuous pair of suspended
 * emission slots. Only parts prefixed roof are removed by the survey.
 * @param wing - Optional eave above splayed windows, never floor area. */
function envelope(w: Shop, x: number, z: number, c: Settings, wing = 0, corner = 0) {
  if (corner) {
    plate(w, "floor", "deck", "deck", octagon(new Frame(), x, z, corner), 0.48, true);
    plate(w, "roof", "plate", "wall", octagon(new Frame([0, 5.12, 0]), x, z, corner), 0.32, true);
  } else {
    w.box("floor", "deck", "deck", [0, -0.24, 0], [2 * x, 0.48, 2 * z], true);
    w.box("roof", "plate", "wall", [0, 4.96, 0], [2 * (x + wing), 0.32, 2 * z], true);
  }
  // The terrace can fall away below the edge of the landing. Sink the
  // supporting plinth into the permitted dry strata and leave the service
  // bracing exposed. This is a massive base, not a second occupiable room.
  const rootX = 0.68 * x,
    rootZ = z - 0.78;
  w.box("pedestal", "post", "frame", [0, -3.234, 0], [rootX * 2, 5.532, 2 * rootZ], true);
  w.box("footing", "plate", "wall", [0, -0.63, 0], [1.85 * x, 0.32, 2 * z - 0.31], true);
  const n = Math.max(2, Math.round(((z - corner) * 2) / c.fixturePitch));
  for (const s of sides) {
    const a = s < 0 ? "westGusset" : "eastGusset";
    for (let i = 0; i < n; i++) {
      const axis = ((i - (n - 1) / 2) * (z - corner) * 2) / n;
      const id = a + "." + String(i);
      const dx = (s * (x * 0.94 - rootX)) / 2;
      beam(
        w,
        id,
        "post",
        "alloy",
        [s * rootX + dx, -1.89, axis],
        [0.16, 0, 0],
        [dx, 1.4, 0],
        [0, 0, 0.13],
        true,
      );
      if (!w.lod)
        w.box(id + ".mount", "post", "wall", [s * rootX, -2.98, axis], [0.44, 0.58, 0.62]);
    }
  }
  cap(w, x + wing, 2 * (z - corner), n);
  loom(w, x, z - corner, n);
  const d = (2 * (z - corner)) / n;
  for (const s of sides) {
    const a = s < 0 ? "left" : "right";
    w.box("roof." + a, "frame", "frame", [s * x * 0.43, 4.65, 0], [0.44, 0.3, 2 * z], false);
    w.box(
      "roof." + a + ".lens",
      "light",
      "warm",
      [s * x * 0.43, 4.49, 0],
      [0.086, 0.04, 2 * z - 0.8],
    );
    if (w.lod < 2) {
      w.box(
        "floor." + a,
        "trim",
        "alloy",
        [s * (x - 0.83), 0.002, 0],
        [0.071, 0.006, 2 * (z - corner)],
      );
      w.box(
        "floor." + a + ".inset",
        "trim",
        "ink",
        [s * (x - 0.96), 0.002, 0],
        [0.11, 0.006, 2 * (z - corner)],
      );
    }
  }
  for (let i = 0; i < n; i++) {
    const v = (i - (n - 1) / 2) * d;
    w.box(
      "roof.cross." + String(i),
      "frame",
      "frame",
      [0, 4.62, v],
      [2 * (x + wing) - 0.25, 0.34, 0.17],
    );
    if (w.lod < 2) {
      w.box(
        "roof.cross." + String(i) + ".edge",
        "trim",
        "alloy",
        [0, 4.432, v],
        [2 * x - 0.3, 0.05, 0.08],
      );
      w.box("floor.joint." + String(i), "trim", "ink", [0, 0.001, v], [2 * x - 0.16, 0.003, 0.024]);
      if (!w.lod)
        for (const s of sides)
          for (let j = 0; j < 4; j++)
            w.box(
              "roof.cross." + String(i) + (s > 0 ? ".p" : ".m") + String(j),
              "grille",
              "ink",
              [x * s * 0.705, 4.75, v + (j + 0.6) * d * 0.094],
              [0.3 * x, 0.112, 0.069],
            );
    }
  }
  if (!w.lod)
    for (let j = -2; j <= 2; j++)
      w.box(
        "floor.seam." + String(j + 2),
        "trim",
        "ink",
        [j * x * 0.34, 0.001, 0],
        [0.019, 0.004, 2 * z - 0.34],
      );
}

/** @param c - Place pitch also drives the number and width of continuous
 * viewports. The end across from the entrance is glazed, not a fourth exit. */
export function conference(w: Shop, c: Settings) {
  const x = c.conferenceWidth / 2,
    z = councilDepth(c) / 2;
  // The chair back and grille must face in opposite directions. The local
  // +Z of *both* builders looks toward the table, so the -Z back remains
  // outside the seat. Sign reversal would put the backs against the table.
  envelope(w, x, z, c, c.splay + 0.17);
  const count = Math.max(3, Math.round((z * 2) / c.fixturePitch));
  const pitch = (z * 2) / count;
  for (const s of sides) {
    const id = s < 0 ? "west" : "east";
    for (let i = 0; i < count; i++)
      viewport(
        w,
        id + "." + String(i),
        new Frame([s * x, 0, (i - (count - 1) / 2) * pitch], s * rightAngle),
        c,
        pitch,
      );
    for (let i = 0; i < c.seats; i++)
      chair(
        w,
        id + ".seat." + String(i),
        new Frame(
          [s * (c.tableWidth / 2 + 0.49), 0, (i - (c.seats - 1) / 2) * c.spacing],
          s * rightAngle,
        ),
        c.backHeight,
      );
    for (const face of sides)
      w.box(
        id + (face < 0 ? ".near" : ".far"),
        "wall",
        "frame",
        [s * (x + c.splay / 2), 2.4, face * (z - 0.1)],
        [c.splay + 0.34, 4.8, 0.2],
        true,
      );
  }
  // A rear viewing bay and two solid returns close the occupied footprint.
  for (const s of sides)
    w.box(
      s < 0 ? "leftAft" : "rightAft",
      "wall",
      "wall",
      [s * x * 0.7, 2.4, z - 0.18],
      [0.6 * x, 4.8, 0.36],
      true,
    );
  const rear = new Frame([0, 0, z - c.splay - 0.16], Math.PI);
  viewport(w, "rear", rear, c, x * 0.8);
  for (const s of sides)
    w.box(
      s < 0 ? "railA" : "railB",
      "wall",
      "frame",
      [s * x * 0.4, 2.4, z - c.splay / 2 - 0.16],
      [0.27, 4.8, c.splay + 0.3],
      true,
    );
  endWall(w, "entry", new Frame([0, 0, -z]), 2 * x, c);
  councilTable(w, "council", new Frame(), c);
  return [mouth("south", [0, 0, -z], -rightAngle, c)];
}

/** @param c - Centreline of each bank remains beyond the straight east
 * passage and beyond both straight longitudinal approaches even at maximum
 * width. Three public sockets connect the tunnel, council room and balcony. */
export function operations(w: Shop, c: Settings) {
  const x = c.chamberWidth / 2,
    z = c.chamberDepth / 2,
    cut = 2.45;
  envelope(w, x, z, c, 0, cut);
  crown(w, x, z - cut, c);
  for (const s of sides) {
    casing(
      w,
      s > 0 ? "outerNorth" : "outerSouth",
      new Frame([0, 0, s * z], s > 0 ? 0 : Math.PI),
      2 * (x - cut),
      true,
      c,
    );
    casing(
      w,
      s > 0 ? "outerEast" : "outerWest",
      new Frame([s * x, 0, 0], -s * rightAngle),
      2 * (z - cut),
      s > 0,
      c,
    );
  }
  endWall(w, "entry", new Frame([0, 0, -z]), 2 * (x - cut), c);
  endWall(w, "council", new Frame([0, 0, z], Math.PI), 2 * (x - cut), c);
  endWall(w, "terrace", new Frame([x, 0, 0], rightAngle), 2 * (z - cut), c);
  // Behind the operator rows a standing readout rises from the floor; the
  // transparent panel is not a portal into a nonexistent annex.
  w.box("map", "wall", "wall", [-x + 0.12, 2.4, 0], [0.24, 4.8, 2 * (z - cut)], true);
  const width = (z - cut) * 1.28;
  w.box("map.housing", "frame", "frame", [-x + 0.36, 2.4, 0], [0.3, 3.2, width], true);
  chart(w, "map.scope", new Frame([-x + 0.613, 2.49, 0], -rightAngle), width - 0.21, 2.72, true);
  returns(w, "map.intake", new Frame([-x + 0.44, 0, 0], -rightAngle), c, width);
  // Four mitred returns. The operator sightline crosses the central aisle;
  // no fictitious blocking hologram or furniture in that walk corridor.
  for (const s of sides)
    for (const t of sides) {
      const id = (s < 0 ? "port" : "starboard") + (t < 0 ? "Near" : "Far");
      const f = new Frame([s * (x - cut / 2), 0, t * (z - cut / 2)], Math.atan2(s, -t));
      const span = cut * Math.SQRT2;
      w.box(id, "wall", "wall", f.at(0, 2.4, 0.134), [span, 4.8, 0.29], true, f.yaw);
      w.box(
        id + ".panel",
        "frame",
        "frame",
        f.at(0, 2.45, 0.35),
        [span - 0.31, 3.9, 0.22],
        false,
        f.yaw,
      );
      if (w.lod < 2) {
        chart(w, id + ".panel.scope", f.moved(0, 2.56, 0.57), span - 1.09, 1.49);
        returns(w, id + ".console", f.moved(0, 0, 0.33), c, span - 0.49);
        for (const u of sides)
          light(
            w,
            id + (u > 0 ? ".lightA" : ".lightB"),
            f.moved(u * (span / 2 - 0.31), 2.5, 0.47),
            3.15,
            0.067,
            "accent",
          );
        for (let j = 0; j < (w.lod ? 2 : 6); j++)
          w.box(
            id + ".tile." + String(j),
            "panel",
            j % 2 ? "ink" : "wall",
            f.at(0, 1.15 + j * 0.52, 0.46),
            [span - 1.1, 0.41, 0.105],
            false,
            f.yaw,
          );
      }
    }
  for (const t of sides) {
    const name = t < 0 ? "near" : "far";
    for (let i = 0; i < c.consoleBanks; i++) {
      const u = 4.52 + (i - (c.consoleBanks - 1) / 2) * 1.42;
      const s = t < 0 ? 1 : -1;
      // Curved banks of short terminals conform to the wall rather than
      // occupying the radial walkway. A second row faces the other wall.
      for (const side of sides) {
        const f = new Frame(
          [side * u, 0, t * (z * 0.579 + 0.14 * Math.abs(i - 1))],
          s > 0 ? 0 : Math.PI,
        );
        const desk = name + (side < 0 ? ".left." : ".right.") + String(i);
        instruments(w, desk, f, c, 1.39);
        chair(w, desk + ".seat", f.moved(0, 0, 1.12, Math.PI), 1.11);
      }
    }
  }
  // Paired recessed luminous status wells, outside both traversal lanes.
  for (const t of sides) {
    const name = t < 0 ? "northWell" : "southWell";
    const f = new Frame([-x * 0.79, 0.048, t * 2.22]);
    plate(w, name, "frame", "alloy", octagon(f, 1.43, 0.64, 0.28), 0.048, true);
    plate(
      w,
      name + ".lens",
      "light",
      "blue",
      octagon(f.moved(0, 0.008, 0), 1.29, 0.51, 0.25),
      0.011,
    );
  }
  return [
    mouth("approach", [0, 0, -z], -rightAngle, c),
    mouth("conference", [0, 0, z], rightAngle, c),
    mouth("balcony", [x, 0, 0], 0, c),
  ];
}

/** @param c - Axis spacing of the paired ribs. A true ceiling and inclined
 * liners surround the centre without hanging into the official clear box. */
export function corridor(w: Shop, c: Settings) {
  const x = c.passageWidth / 2,
    z = c.passageDepth / 2,
    count = Math.round((z * 2) / c.fixturePitch),
    pitch = (z * 2) / count;
  envelope(w, x, z, c);
  hood(w, "hood", new Frame([0, 0, -z + 0.61], Math.PI), c.gateWidth, c);
  for (const s of sides) {
    const name = s < 0 ? "port" : "starboard";
    casing(w, name + ".shell", new Frame([s * x, 0, 0], -s * rightAngle), 2 * z, false, c);
    w.box(name, "wall", "wall", [s * (x - 0.09), 2.4, 0], [0.18, 4.8, 2 * z], true);
    for (let i = 0; i < count; i++) {
      const v = (i - (count - 1) / 2) * pitch,
        id = name + ".bay." + String(i);
      const o = x - 0.32;
      w.box(id, "panel", "frame", [s * (x - 0.194), 2.37, v], [0.064, 4.55, pitch - 0.088]);
      w.box(id + ".insert", "plate", "wall", [s * (x - 0.23), 2.3, v], [0.05, 2.17, pitch - 0.39]);
      const beamTop: Vec3 = [-s * 0.52, 0.43, 0];
      beam(
        w,
        id + ".rib",
        "frame",
        "alloy",
        [s * (o - 0.52), 4.32, v],
        beamTop,
        [s * 0.06, 0.073, 0],
        [0, 0, 0.095],
        true,
      );
      w.box(id + ".post", "frame", "alloy", [s * o, 1.95, v], [0.156, 3.9, 0.195], true);
      if (w.lod < 2) {
        if (i % 3 === 1)
          chart(
            w,
            id + ".monitor",
            new Frame([s * (x - 0.3), 2, v + pitch * 0.19], s * rightAngle),
            pitch * 0.45,
            0.89,
          );
        w.box(id + ".signal", "light", "warm", [s * (o - 0.085), 2.28, v], [0.035, 2.91, 0.056]);
        w.box(
          id + ".sill",
          "frame",
          "frame",
          [s * (x - 0.313), 0.38, v],
          [0.143, 0.7, pitch - 0.04],
        );
        if (!w.lod)
          for (let j = 0; j < c.shellFins; j++)
            w.box(
              id + ".slat." + String(j),
              "grille",
              "alloy",
              [
                s * (x - 0.401),
                0.413,
                v + ((j - (c.shellFins - 1) / 2) * pitch * 0.82) / c.shellFins,
              ],
              [0.047, 0.52, 0.041],
            );
      }
    }
  }
  return [mouth("entry", [0, 0, -z], -rightAngle, c), mouth("exit", [0, 0, z], rightAngle, c)];
}

/** @param c - Finished gap width, height and shell depth. The leaves are
 * built in the open position, inside real pockets. Only the leaf owners
 * move in Models; their static contact remains the open walk contract. */
export function portal(w: Shop, c: Settings) {
  const x = c.gateWidth / 2,
    z = c.gateDepth / 2,
    h = c.gateHeight;
  w.box("floor", "deck", "deck", [0, -0.23, 0], [4 * x + 0.56, 0.46, 2 * z], true);
  for (const s of sides) {
    const leaf = s < 0 ? "port" : "starboard";
    // Set independent posts back from each leaf, leaving a tunnel in each
    // pocket. A solid full-depth wall here would swallow the moving door.
    for (const t of sides) {
      const id = leaf + (t < 0 ? "Near" : "Far");
      w.box(
        id,
        "frame",
        "frame",
        [s * (1.5 * x + 0.14), h / 2, (t * (z + 0.21)) / 2],
        [x + 0.28, h, z - 0.21],
        true,
      );
      if (w.lod < 2)
        light(
          w,
          id + ".button",
          new Frame([s * (x + 0.184), 1.74, t * (z + 0.008)], t < 0 ? Math.PI : 0),
          1.58,
          0.073,
          "warm",
        );
    }
    w.box(leaf + ".stop", "frame", "wall", [s * (2 * x + 0.196), h / 2, 0], [0.168, h, 0.42], true);
    const name = "leaf." + leaf;
    w.box(name, "hatch", "wall", [s * (1.5 * x + 0.047), h / 2, 0], [x, h, 0.174], true);
    if (w.lod < 2)
      for (const t of sides) {
        const n = name + (t < 0 ? ".front" : ".rear");
        w.box(
          n,
          "panel",
          "frame",
          [s * (1.5 * x + 0.047), h / 2, 0.103 * t],
          [x - 0.16, h - 0.21, 0.056],
        );
        if (!w.lod)
          w.box(
            n + ".face",
            "plate",
            "alloy",
            [s * (1.5 * x + 0.047), h / 2, 0.144 * t],
            [x - 0.31, h - 0.43, 0.042],
          );
      }
    w.box(name + ".line", "light", "accent", [s * (x + 0.03), h / 2, 0], [0.053, h * 0.76, 0.16]);
  }
  w.box("head", "wall", "wall", [0, (4.9 + h) / 2, 0], [4 * x + 0.56, 4.9 - h, 2 * z], true);
  return [mouth("back", [0, 0, -z], -rightAngle, c), mouth("front", [0, 0, z], rightAngle, c)];
}
