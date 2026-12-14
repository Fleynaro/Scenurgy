import type { Finish } from "@scenurgy/buildings-pack/houses/draft";
import { point, between, turn, type Shop } from "./stock";

/** @param s - Tower workshop. @param id - Platform identity.
 * @param parent - Owning post or ring. @param a - Centre azimuth.
 * @param r - Radial offset. @param y - Footing height.
 * A small stand under the actual lens carries a semantic lighting channel;
 * absence or disuse removes its geometry and its control together. */
function beacon(s: Shop, id: string, parent: string, a: number, r: number, y: number) {
  const { d, p } = s;
  if (d.random(id + ".failure") < p.neglect * 0.62) return;
  d.box(id + ".base", "LampPedestal", "dark", point(a, r, y + 0.115), [0.28, 0.23, 0.28], {
    parent,
    rotateY: a,
  });
  d.box(id, "ObstructionBeacon", "light", point(a, r, y + 0.39), [0.24, 0.32, 0.24], {
    parent,
    rotateY: a,
  });
}

/** @param s - Steelwork and LOD. @param i - Service ring index.
 * @param id - Owner platform. @param y - Walking surface.
 * @param outer - Interior of railing.
 * A fixed inspection cover is a detail of the continuous floor, not a
 * navigation port. Derive its hinge line from the lower ladder's top.
 * Keep its frame clear of the guardrail and of the new run above it. */
function accessCover(s: Shop, i: number, id: string, y: number, outer: number) {
  const { p, d, detail, yaw } = s;
  if (detail < 0 || !p.ladder || p.clock || p.twist) return;
  const { r, g } = s.node(i);
  const start = r + 0.5 * g + 0.16;
  const width = Math.max(0.3, p.ladder) + 0.12;
  const depth = Math.min(
    0.84,
    Math.sqrt(Math.max(0, outer ** 2 - 0.25 * width ** 2)) - start - 0.06,
  );
  if (depth < 0.18) return;
  const path = id + ".cover";
  const at = (t: number, u: number, h: number) => {
    const [x, cy, z] = point(yaw, start + t, y + h);
    return [x + u * Math.cos(yaw), cy, z - u * Math.sin(yaw)] as const;
  };
  const options = { parent: path, rotateY: yaw };
  d.box(path, "AccessCover", "dark", at(depth / 2, 0, 0.018), [width, 0.036, depth], {
    parent: id,
    rotateY: yaw,
  });
  if (detail < 1) return;
  for (const sign of [-1, 1]) {
    d.box(
      path + ".edge" + String(sign),
      "HatchRim",
      "metal",
      at(depth / 2, (sign * (width - 0.045)) / 2, 0.056),
      [0.045, 0.04, depth],
      options,
    );
    d.box(
      path + ".lip" + String(sign),
      "HatchRim",
      "metal",
      at(depth / 2 + (sign * (depth - 0.045)) / 2, 0, 0.056),
      [width - 0.09, 0.04, 0.045],
      options,
    );
  }
  if (detail >= 2 && depth > 0.36) {
    const t = depth * 0.74;
    for (const sign of [-1, 1])
      d.box(
        path + ".socket" + String(sign),
        "PullHandle",
        "metal",
        at(t, sign * 0.085, 0.067),
        [0.03, 0.062, 0.032],
        options,
      );
    d.box(path + ".pull", "PullHandle", "metal", at(t, 0, 0.109), [0.2, 0.022, 0.032], options);
  }
}

/** @param s - Current survey. @param i - Ring datum selected by deck spacing.
 * @param id - Service or cap deck. @returns Working deck height and radius.
 * Only the walked-on plate is continuous. Brackets, rails and their voids
 * are not filled by a hidden support cylinder. */
export function deck(s: Shop, i: number, id: string) {
  const { p, d, detail } = s,
    { r: leg, y } = s.node(i),
    top = i === p.stages;
  const radius = leg + p.overhang + (top ? p.crown : 0),
    upper = y + p.slab;
  d.group(id, "ServicePlatform", [0, y, 0], "building");
  const role = s.band(y);
  s.drum(id + ".floor", "FloorSlab", role, y, p.slab, radius, radius, id, s.segments, true);
  if (detail > -2) {
    // Inclined corbels start on actual chords in the preceding bay.
    const low = s.node(i - 1),
      fraction = Math.min(0.7, (radius - leg + 0.6) / (y - low.y));
    const shift = Math.min(p.twist, Math.max(1, Math.floor(0.3 * p.sides)));
    for (let j = 0; j < p.sides; j++) {
      const a = s.yaw + (j + i * p.clock) * s.step;
      const chord = point(a, leg, y),
        anchor = point(a - (p.clock + shift) * s.step, low.r, low.y);
      d.beam(
        id + ".strut" + String(j),
        "Truss",
        role,
        between(chord, anchor, fraction),
        point(a, radius * 0.94, y),
        0.15,
        0.14,
        { parent: id },
      );
    }
  }
  // Keep rail feet on the top face even under the coarsest octagonal rim.
  const radial = radius * Math.cos(Math.PI / s.segments) - 0.08;
  if (!top) accessCover(s, i, id, upper, radial);
  if (p.rail && detail >= -1)
    for (let j = 0; j < p.posts; j++) {
      const a = (turn * j) / p.posts,
        b = (turn * (j + 1)) / p.posts,
        stem = id + ".post" + String(j);
      d.box(stem, "Baluster", "metal", point(a, radial, upper + p.rail / 2), [0.08, p.rail, 0.08], {
        parent: id,
        rotateY: a,
      });
      for (const t of detail > 0 ? [1, 0.51] : [1]) {
        const h = upper + p.rail * t;
        d.beam(
          stem + (t === 1 ? ".cap" : ".middle"),
          "Handrail",
          role,
          point(a, radial, h),
          point(b, radial, h),
          0.066,
          0.066,
          { parent: id },
        );
      }
    }
  for (let j = 0; j < p.beacons; j++) {
    const a = (turn * j) / p.beacons;
    beacon(s, id + ".lamp" + String(j), id, a, Math.max(0, radial - 0.23), upper);
  }
  return { radius, upper };
}

/** @param s - Tower workshop. @param floor - Top deck surface.
 * @param radius - Top deck outer radius. @returns Actual antenna datum.
 * A lantern is a closed service enclosure, not an accessible navigation
 * space. Every window follows an actual facet in the same plan polygon. */
export function lantern(s: Shop, floor: number, radius: number) {
  const { p, d, detail } = s;
  if (!p.pod) {
    // Many open towers have only the flared equipment collar above the
    // last deck. Its service cover is metal, not a phantom window room.
    if (!p.skirt) return floor;
    const shoulder = radius * 0.81;
    s.drum(
      "fairing",
      "Spandrel",
      "panel",
      floor,
      p.skirt,
      shoulder * 0.55,
      shoulder,
      "crown",
      s.segments,
      true,
    );
    s.drum(
      "fairing.cap",
      "RoofDeck",
      "metal",
      floor + p.skirt,
      0.19,
      shoulder + p.lip,
      shoulder + p.lip,
      "crown",
      s.segments,
      true,
    );
    if (detail >= 0)
      for (let j = 0; j < p.posts; j++) {
        const a = (turn * j) / p.posts;
        d.beam(
          "fairing.rib" + String(j),
          "FairingRib",
          "metal",
          point(a, shoulder * 0.55, floor),
          point(a, shoulder, floor + p.skirt),
          0.09,
          0.1,
          { parent: "fairing" },
        );
      }
    return floor + p.skirt + 0.19;
  }
  const n = p.bays,
    r = radius * 0.69,
    angle = turn / n,
    half = angle / 2;
  const panel = 2 * r * Math.sin(half),
    normal = r * Math.cos(half);
  const h = p.lantern,
    g = h * p.glazing;
  const parent = "lantern";
  d.group(parent, "ObservationLantern", [0, floor, 0], "building");
  if (p.skirt) s.drum("haunch", "Spandrel", "wall", floor, p.skirt, r * 0.68, r, parent, n, true);
  const start = floor + p.skirt;
  for (let i = 0; i < p.pod; i++) {
    const id = "lantern.f" + String(i),
      base = start + i * h;
    s.drum(id, "ExteriorWall", "panel", base, h, r, r, parent, n, true);
    if (detail >= -1)
      s.drum(id + ".belt", "TieBeam", "metal", base, 0.12, r + 0.12, r + 0.12, parent, n);
    for (let j = 0; j < n; j++) {
      const a = j * angle,
        owner = id + ".window" + String(j),
        y = base + h * 0.53;
      const frame = Math.min(panel * 0.14, 0.11);
      d.group(owner, "Window", point(a, normal, y), id);
      d.box(
        owner + ".pane",
        "WindowPane",
        "glass",
        point(a, normal + 0.025, y),
        [panel - frame, g, 0.056],
        { rotateY: a, parent: owner },
      );
      if (detail >= -1)
        d.box(
          owner + ".bar",
          "WindowFrame",
          "metal",
          point(a + half, r + 0.026, y),
          [frame, g + 0.12, 0.11],
          { rotateY: a + half, parent: owner },
        );
      if (detail >= 1)
        for (const sign of [-1, 1]) {
          d.box(
            owner + ".edge" + String(sign),
            "WindowSill",
            "trim",
            point(a, normal + 0.049, y + (sign * g) / 2),
            [panel, 0.083, 0.15],
            { rotateY: a, parent: owner },
          );
        }
    }
  }
  const roof = start + h * p.pod;
  s.drum("visor", "RoofDeck", "roof", roof, 0.32, r + p.lip, r + p.lip, parent, n, true);
  return roof + 0.32;
}

/** @param s - Tower workshop. @param y - Mast start in metres.
 * Telescoping stock with finite collars, sector panels, feed rails and
 * terminal beacon. Each panel sits on two offset brackets, not in midair. */
export function mast(s: Shop, y: number) {
  const { d, p, detail } = s,
    parent = "mast",
    h = p.antenna / p.sections;
  d.group(parent, "AntennaMast", [0, y, 0], "building");
  const radius = (i: number) => p.diameter * 0.5 * (1 - (p.taper * i) / p.sections);
  for (let i = 0; i < p.sections; i++) {
    const id = "mast.section" + String(i),
      z = y + i * h,
      r = radius(i),
      next = radius(i + 1);
    const role: Finish = p.stripes && i % 2 === 0 ? "beam" : "trim";
    const segments = Math.max(6, Math.floor(s.segments * 0.5));
    s.drum(id, "MastSection", role, z, h, r, next, parent, segments, true);
    if (detail >= -1)
      s.drum(
        id + ".band",
        "SpliceBand",
        "metal",
        z,
        Math.min(0.22, h * 0.18),
        r + 0.09,
        r + 0.09,
        parent,
        segments,
      );
  }
  for (let j = 0; j < p.panels; j++) {
    const pitch = (0.72 * p.antenna) / p.panels,
      center = y + 0.12 * p.antenna + pitch * (0.5 + j);
    const r = radius((center - y) / h),
      span = Math.min(0.72, (3.5 * (r + 0.28)) / p.faces);
    for (let i = 0; i < p.faces; i++) {
      const a = (i * turn) / p.faces,
        id = "array" + String(j) + ".panel" + String(i);
      if (d.random(id + ".loss") < p.neglect * 0.58) continue;
      const length = Math.min(3.9, pitch * 0.79);
      d.box(id, "SectorAntenna", "panel", point(a, r + 0.32, center), [span, length, 0.18], {
        parent,
        rotateY: a,
      });
      // Keep the principal mount even at distance so damage uses a real bridge.
      const bracket = (q: number) => {
        d.box(
          id + ".mount" + String(q),
          "AntennaBracket",
          "metal",
          point(a, (r + 0.32) / 2, center + q * length * 0.33),
          [span * 0.5, 0.11, r + 0.32],
          { parent, rotateY: a },
        );
      };
      bracket(0);
      if (detail >= 1) {
        bracket(-1);
        bracket(1);
      }
      if (detail >= 2)
        d.box(
          id + ".strip",
          "AntennaFeed",
          "dark",
          point(a, r + 0.42, center),
          [span * 0.24, length * 0.87, 0.05],
          { parent, rotateY: a },
        );
    }
  }
  if (p.tipLight) beacon(s, "mast.tip", parent, 0, 0, y + p.antenna);
}
