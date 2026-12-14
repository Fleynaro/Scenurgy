import type { Draft, Finish } from "../houses/draft";
import type { Industrial } from "./parameters";
import type { Bearing, Hall } from "./plan";
import { Drum, pipe } from "./roundStock";

/** Functional owners remain distinct even if all their skins batch as metal. */
export const serviceTypes = [
  "Chimney",
  "Flue",
  "FlueLining",
  "ChimneyBand",
  "ChimneyCrown",
  "ObstructionLight",
  "InspectionRing",
  "Foundation",
  "Silo",
  "SiloBarrel",
  "HopperRoof",
  "Headhouse",
  "StorageTank",
  "TankShell",
  "TankRoof",
  "StiffeningRing",
  "BundWall",
  "PipeRack",
  "PipeRun",
  "PipeShoe",
  "PipeCoupling",
  "LadderRail",
  "LadderRung",
  "PipeBent",
  "KneeBrace",
  "CoolingTower",
  "TowerShell",
  "TowerRim",
  "ServiceTower",
  "TowerLeg",
  "TowerBrace",
  "TowerFloor",
  "TowerHead",
  "ClockFace",
  "ClockHand",
  "TowerWindow",
  "CladdingPanel",
];

/** @param u - Chimney axis, identity and reference collider inventory.
 * @param p - Physical and style pins. Build the bore explicitly. A dark
 * disk at depth hides the unmodelled flue shaft, leaving a visible hollow lip. */
function chimney(u: Drum, p: Industrial) {
  const { d, id, x, z } = u,
    r = p.stackRadius,
    h = p.stackHeight;
  const foot = Math.min(h * 0.11, r * 1.25),
    top = r * (1 - 0.55 * p.stackTaper);
  const brick =
    p.stackPattern === "brick" ||
    (p.stackPattern === "auto" && p.victorian + p.artDeco + p.medieval + p.steampunk > 0.42);
  const striped = p.stackPattern === "striped" || (p.stackPattern === "auto" && p.soviet > 0.5);
  const paint: Finish = brick
    ? "brick"
    : p.stackPattern === "dark"
      ? "dark"
      : striped
        ? "plaster"
        : "metal";
  d.box(id + ".foot", "Foundation", "stone", [x, foot / 2, z], [r * 2.4, foot, r * 2.4], {
    parent: id,
    solid: true,
  });
  const radius = (t: number) => r + (top - r) * t;
  const rows = striped ? 7 : 1;
  for (let j = 0; j < rows; j++) {
    const a = j / rows,
      b = (j + 1) / rows;
    u.shell(
      ".barrel",
      "Flue",
      striped && j % 2 === 0 ? "accent" : paint,
      foot + (h - foot) * a,
      (h - foot) / rows,
      radius(a),
      radius(b),
    );
  }
  // Three shrinking sections keep the high flue from blocking space near
  // a tapered top, independently of the meridian count of a displayed LOD.
  for (let i = 0; i < 3; i++)
    u.contact(".barrel", foot + (i * (h - foot)) / 3, (h - foot) / 3, radius((i + 1) / 3));
  if (d.level < 2)
    for (let j = 1; j <= p.stackBands; j++) {
      const t = j / (p.stackBands + 1),
        at = foot + (h - foot) * t;
      if (d.level === 1 && j % 2 === 0) continue;
      const m = radius(t);
      u.shell(
        ".band" + String(j),
        "ChimneyBand",
        brick ? "stone" : "rail",
        at,
        Math.min(0.15, h * 0.01),
        m + 0.054,
        m + 0.054,
        true,
      );
    }
  const rim = top * (p.stackCap === "straight" ? 1.04 : p.stackCap === "crowned" ? 1.34 : 1.18);
  const lip = Math.min(top * 0.6, h * 0.055);
  u.shell(".rim", "ChimneyCrown", brick ? "stone" : "dark", h - lip, lip, top, rim, true);
  u.shell(".bore", "FlueLining", "dark", h + 0.008, lip * 0.35, rim * 0.8, rim * 0.8, false, true);
  u.shell(".neck", "ChimneyCrown", paint, h, lip * 0.35, rim, rim);
  for (let i = 0; i < u.sides; i++) {
    const cap = h + lip * 0.35;
    d.face(
      id + ".neck",
      "ChimneyCrown",
      paint,
      [0, 1, 0],
      [
        u.at(i, cap, rim),
        u.at(i + 1, cap, rim),
        u.at(i + 1, cap, rim * 0.8),
        u.at(i, cap, rim * 0.8),
      ],
      { parent: id },
    );
  }
  if (!d.level && p.stackCap === "crowned")
    for (let i = 0; i < 8; i++)
      d.box(
        id + ".fin" + String(i),
        "ChimneyCrown",
        "stone",
        u.at(i * 3, h + lip * 0.4, rim * 0.93),
        [rim * 0.12, lip * 0.55, rim * 0.22],
        { parent: id, rotateY: (-i * Math.PI) / 4 },
      );
  if (p.stackGallery && d.level < 2) {
    const deck = h * 0.78,
      reach = radius((deck - foot) / (h - foot)) + 0.68;
    u.shell(".deck", "InspectionRing", "rail", deck, 0.12, reach, reach, true);
    const n = u.sides / 8;
    for (let j = 0; j < 8; j++) {
      const k = id + ".g" + String(j),
        a = u.at(j * n, deck + 1, reach);
      d.beam(k, "Handrail", "accent", a, u.at((j + 1) * n, deck + 1, reach), 0.075, 0.075, {
        parent: id,
      });
      if (!d.level)
        d.box(k + ".post", "GuardPost", "rail", u.at(j * n, deck + 0.5, reach), [0.055, 1, 0.055], {
          parent: id,
        });
    }
  }
  if (p.beacons > 0 && d.level < 2)
    d.box(
      id + ".lamp",
      "ObstructionLight",
      "light",
      [x + rim * 0.9, h + lip * 0.35 + 0.12, z],
      [0.16, 0.24, 0.16 + 0.18 * p.beacons],
      { parent: id },
    );
}

/** @param u - Circular storage shell. @param p - Facility controls.
 * @param silo - Shared classifier for fixed vertical cells versus bunded low tanks.
 * Horizontal belt locations stay stable when their drawing density changes. */
function vessel(u: Drum, p: Industrial, silo: boolean) {
  const { d, x, z, id } = u,
    r = silo ? p.siloRadius : p.tankRadius,
    h = silo ? p.siloHeight : p.tankHeight;
  const opts = { parent: id, solid: true };
  u.shell(".pad", "Foundation", "stone", 0, 0.28, r + 0.17, r + 0.17, true);
  u.shell(".shell", silo ? "SiloBarrel" : "TankShell", silo ? "wall" : "metal", 0.28, h - 0.28, r);
  u.contact(".shell", 0, h, r);
  const rows = silo ? Math.max(2, Math.round(h / 3)) : p.tankRibs;
  if (d.level !== 2)
    for (let j = 0; j < rows; j++) {
      if (d.level === 1 && j % 3) continue;
      u.shell(
        ".belt" + String(j),
        "StiffeningRing",
        silo ? "trim" : "panel",
        h - 0.18 - ((h - 0.75) * j) / rows,
        0.11,
        r + 0.045,
        r + 0.045,
        true,
      );
    }
  const type = silo ? "HopperRoof" : "TankRoof";
  const shape = silo ? p.siloRoof : "domed";
  if (shape === "domed") {
    // Latitude sections of a shallow ellipsoid. Stop before the pole,
    // closing the last ring with a lid to avoid zero-area fan triangles.
    const n = d.level === 0 ? 5 : d.level === 1 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const a = (1.44 * i) / n,
        b = (1.44 * (i + 1)) / n;
      u.shell(
        ".cap",
        type,
        silo ? "roof" : "trim",
        h + r * 0.32 * Math.sin(a),
        r * 0.32 * (Math.sin(b) - Math.sin(a)),
        r * Math.cos(a),
        r * Math.cos(b),
        i === n - 1,
      );
    }
  } else
    u.shell(
      ".cap",
      type,
      "roof",
      h,
      shape === "flat" ? 0.15 : r * 0.46,
      r,
      shape === "flat" ? r : 0.14 * r,
      true,
    );
  if (!d.level) {
    // Embedded inspection ladders. Individual strings are addressable and
    // spaced rungs share a single ladder flight under the vessel.
    for (const sign of [-1, 1])
      d.box(
        id + ".guide" + String(sign),
        "LadderRail",
        "dark",
        [x + sign * 0.23, h / 2, z + r + 0.07],
        [0.05, h, 0.16],
        opts,
      );
    for (let j = 1; j * 0.36 < h; j++)
      d.box(
        id + ".step" + String(j),
        "LadderRung",
        "rail",
        [x, j * 0.36, z + r + 0.12],
        [0.48, 0.036, 0.05],
        { parent: id },
      );
  }
  if (!silo && p.containment)
    for (const s of [-1, 1]) {
      const a = r + 0.64;
      d.box(
        id + ".bundX" + String(s),
        "BundWall",
        "stone",
        [x + a * s, 0.34, z],
        [0.18, 0.68, 2 * a],
        opts,
      );
      d.box(
        id + ".bundZ" + String(s),
        "BundWall",
        "stone",
        [x, 0.34, z + a * s],
        [2 * a + 0.18, 0.68, 0.18],
        opts,
      );
    }
}

/** @param u - One independent structural tower at the end of the rack.
 * @param p - Controls. A cooling shell follows a hyperboloid of revolution,
 * whilst rectilinear towers share corner legs and diaphragms. */
function tower(u: Drum, p: Industrial) {
  const { d, id, x, z } = u,
    h = p.towerHeight,
    w = p.towerWidth,
    r = w / 2;
  const opts = { parent: id, solid: true };
  if (p.tower === "cooling") {
    const n = [16, 8, 4][d.level] ?? 4;
    // Set throat at three quarters height and bottom radius to r.
    const at = (t: number) => r * Math.sqrt(0.34 + 0.66 * ((t - 0.75) / 0.75) ** 2);
    for (let j = 0; j < n; j++)
      u.shell(".skin", "TowerShell", "wall", (j * h) / n, h / n, at(j / n), at((j + 1) / n));
    u.shell(".lip", "TowerRim", "trim", h, 0.25, at(1) + 0.08, at(1) + 0.08, true);
    u.shell(".inside", "FlueLining", "dark", h + 0.25, 0.02, at(1) - 0.1, at(1) - 0.1, true);
    for (let j = 0; j < 4; j++)
      u.contact(".skin", (h * j) / 4, h / 4, Math.min(at(j / 4), at((j + 1) / 4)));
    return;
  }
  const full = p.tower !== "lattice";
  const pitch = h / p.towerTiers;
  if (full)
    d.box(id + ".shaft", "CladdingPanel", "wall", [x, h / 2, z], [w - 0.2, h, w - 0.2], opts);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const k = id + ".leg" + String(sx) + "." + String(sz);
      d.box(
        k,
        "TowerLeg",
        "panel",
        [x + sx * (r - 0.12), h / 2, z + sz * (r - 0.12)],
        [0.26, h, 0.26],
        opts,
      );
    }
  for (let j = 0; j < p.towerTiers; j++) {
    const y = j * pitch,
      k = id + ".tier" + String(j);
    d.box(k, "TowerFloor", "trim", [x, y + pitch - 0.12, z], [w + 0.36, 0.24, w + 0.36], opts);
    for (const s of [-1, 1]) {
      const a = k + "." + String(s),
        sign = j % 2 ? 1 : -1;
      if (full && d.level !== 2) {
        d.box(
          a + ".lamp",
          "TowerWindow",
          "glass",
          [x, y + pitch * 0.64, z + s * (r - 0.08)],
          [w * 0.67, pitch * 0.36, 0.08],
          { parent: id },
        );
        d.box(
          a + ".side",
          "TowerWindow",
          "glass",
          [x + s * (r - 0.08), y + pitch * 0.64, z],
          [0.08, pitch * 0.36, w * 0.67],
          { parent: id },
        );
      }
      if (!full || (p.tower === "stair" && d.level < 2)) {
        d.beam(
          a + ".web",
          "TowerBrace",
          "accent",
          [x - sign * r, y, z + r * s],
          [x + sign * r, y + pitch, z + r * s],
          0.18,
          0.14,
          { parent: id },
        );
        d.beam(
          a + ".sideWeb",
          "TowerBrace",
          "accent",
          [x + s * r, y, z - sign * r],
          [x + r * s, y + pitch, z + sign * r],
          0.18,
          0.14,
          { parent: id },
        );
      }
    }
  }
  const top = h + w * 0.42;
  d.box(id + ".head", "TowerHead", "panel", [x, top, z], [w + 0.1, w * 0.84, w + 0.1], opts);
  d.box(
    id + ".edge",
    "TowerRim",
    "roof",
    [x, top + w * 0.46, z],
    [w + 0.62, w * 0.08, w + 0.62],
    opts,
  );
  if (p.tower === "clock") {
    u.shell(".spire", "TowerRim", "roof", top + w * 0.5, w * 0.58, w * 0.63, w * 0.06, true);
    for (const s of [-1, 1]) {
      const key = id + ".face" + String(s),
        plane = z + s * (r + 0.07);
      d.face(
        key,
        "ClockFace",
        "plaster",
        [0, 0, s],
        Array.from({ length: u.sides }, (_, j) => {
          const t = (2 * Math.PI * j) / u.sides;
          return [x + w * 0.32 * Math.sin(t), top + w * 0.32 * Math.cos(t), plane] as const;
        }),
        { parent: id },
      );
      if (d.level < 2)
        for (const arm of [-1, 1])
          d.beam(
            key + "." + String(arm),
            "ClockHand",
            "dark",
            [x, top, plane + s * 0.035],
            [x + arm * w * 0.18, top + (arm > 0 ? 0.2 : 0.062) * w, plane + s * 0.035],
            0.04 * w,
            0.05,
            { parent: id },
          );
    }
  }
}

/** @param d - Requested stock. @param p - Utility controls.
 * @param rear - Rear face of the deepest hall. @param span - Length of the manifold.
 * @param bearings - Physical pipe cores independent of render tessellation.
 * The entire rack lives behind the rear wall. Keep the underside clear of
 * the service lane even when a very low single-storey plant requests wide pipes. */
function rack(d: Draft, p: Industrial, rear: number, span: number, bearings: Bearing[]) {
  const parent = "rack",
    r = p.pipeRadius,
    gap = r * 2 + 0.32;
  const z = rear - 0.65 - ((p.pipes - 1) * gap) / 2 - r,
    depth = (p.pipes - 1) * gap + 2 * r + 0.56;
  const y = Math.max(2.85 + r, p.storeyHeight * p.floors * p.rackHeight);
  const bays = Math.ceil(span / 8);
  d.group(parent, "PipeRack", [0, y, z], "building");
  for (let i = 0; i <= bays; i++) {
    const x = (i / bays - 0.5) * span,
      id = "rack.b" + String(i),
      opts = { parent, solid: true };
    d.box(id, "PipeBent", "panel", [x, y - r - 0.12, z], [0.26, 0.24, depth], opts);
    for (const s of [-1, 1]) {
      const at = z + s * (depth / 2 - 0.12),
        k = id + "." + String(s);
      d.box(k, "PipeBent", "panel", [x, (y - r - 0.24) / 2, at], [0.2, y - r - 0.24, 0.2], opts);
      if (p.rackBracing && d.level < 2)
        d.beam(
          k + ".k",
          "KneeBrace",
          "trim",
          [x, y - r - 0.9, at],
          [x, y - r - 0.18, at - s * Math.min(0.8, depth * 0.45)],
          0.12,
          0.12,
          { parent },
        );
    }
  }
  for (let j = 0; j < p.pipes; j++) {
    const k = ".line" + String(j),
      v = z + gap * (j - (p.pipes - 1) / 2);
    const role =
      p.pipeColour === "steel"
        ? "metal"
        : p.pipeColour === "alternating"
          ? j % 2
            ? "accent"
            : "metal"
          : p.pipeColour;
    const start = -span / 2 - 0.8,
      end = -start;
    pipe(d, parent, k, role, [start, y, v], end - start, r, 0);
    // Return legs meet the buried utility line outside the last support bent.
    for (const s of [-1, 1]) {
      const x = s * end;
      pipe(d, parent, k, role, [x, 0, v], y, r, 1);
      if (!d.level)
        bearings.push({ id: parent + k, center: [x, y / 2, v], size: [r * 1.6, y, r * 1.6] });
    }
    if (!d.level) {
      bearings.push({ id: parent + k, center: [0, y, v], size: [end - start, r * 1.6, r * 1.6] });
      for (let i = 0; i <= bays; i++) {
        const x = (i / bays - 0.5) * span;
        d.box(
          parent + k + ".shoe" + String(i),
          "PipeShoe",
          "rail",
          [x, y - r, v],
          [0.3, 0.1, 2 * r],
          { parent },
        );
        pipe(d, parent, k + ".joint" + String(i), "dark", [x + 0.25, y, v], 0.12, r + 0.04, 0);
      }
    }
  }
}

/** @param d - Single LOD. @param all - Fitted halls with absolute clear faces.
 * @param p - Aggregate counts across this campus, never multiplied per body.
 * @param bearings - Stable contact strips for analytic stock.
 * Allocate one dimensional plots before construction. Radii include the
 * overhanging head, inspection belt or bund, so varying a count cannot push
 * the next silo through an existing obstruction. */
export function services(d: Draft, all: readonly Hall[], p: Industrial, bearings: Bearing[] = []) {
  const rear = Math.min(...all.map((h) => h.z - h.p.depth / 2 - p.wallThickness));
  const features: Array<{ id: string; type: string; width: number; emit: (u: Drum) => void }> = [];
  for (let i = 0; i < p.stacks; i++)
    features.push({
      id: "chimney" + String(i),
      type: "Chimney",
      width: p.stackRadius * 2.8 + 2,
      emit: (u) => {
        chimney(u, p);
      },
    });
  const first = features.length;
  for (let i = 0; i < p.silos; i++)
    features.push({
      id: "silo" + String(i),
      type: "Silo",
      width: p.siloRadius * 2 + 0.48,
      emit: (u) => {
        vessel(u, p, true);
      },
    });
  for (let i = 0; i < p.tanks; i++)
    features.push({
      id: "tank" + String(i),
      type: "StorageTank",
      width: p.tankRadius * 2 + 1.96,
      emit: (u) => {
        vessel(u, p, false);
      },
    });
  if (p.tower !== "none")
    features.push({
      id: "tower",
      type: p.tower === "cooling" ? "CoolingTower" : "ServiceTower",
      width: p.towerWidth * 1.32 + 1,
      emit: (u) => {
        tower(u, p);
      },
    });
  const length = features.reduce((sum, f) => sum + f.width, 0);
  const rackDepth = p.pipes ? 1.6 + (p.pipeRadius * 2 + 0.32) * p.pipes : 0;
  const z = rear - rackDepth - p.serviceSpacing - Math.max(0, ...features.map((f) => f.width / 2));
  let x = -length / 2;
  const span = Math.max(p.width * 0.84, length);
  if (p.pipes) rack(d, p, rear, span, bearings);
  for (const [index, f] of features.entries()) {
    const center = x + f.width / 2;
    d.group(f.id, f.type, [center, 0, z], "building");
    f.emit(new Drum(d, f.id, center, z, bearings));
    if (index === first && p.silos && p.headhouse > 0) {
      const h = 0.3 + 2.6 * p.headhouse,
        w = p.silos * f.width - 0.48;
      const high =
        p.siloHeight +
        (p.siloRoof === "cone"
          ? p.siloRadius * 0.46
          : p.siloRoof === "flat"
            ? 0.15
            : p.siloRadius * 0.32 * Math.sin(1.44));
      d.box(
        "cellGallery",
        "Headhouse",
        "panel",
        [x + 0.24 + w / 2, high + h / 2, z],
        [w, h, p.siloRadius * 0.78],
        { parent: f.id, solid: true },
      );
      if (d.level < 2)
        d.box(
          "cellBand",
          "TowerWindow",
          "glass",
          [x + 0.24 + w / 2, high + h * 0.64, z + p.siloRadius * 0.39],
          [w * 0.94, h * 0.36, 0.05],
          { parent: f.id },
        );
    }
    x += f.width;
  }
}
