import { clubMark } from "./crest";
import { Draft, type V } from "../houses/draft";
import type { Commercial } from "./parameters";
import type { GymPlan } from "./gym";
import { entrance } from "./facade/entrance";
import { Elevation, entryHead } from "./facade/wall";
import { legend } from "./facade/lettering";
import { court } from "./court";

const room = "gym.f0",
  bar = room + ".club",
  frame = "gym.roof";

/** @param d - Single site. @param g - Cut and folded roof in transverse section.
 * @param p - Admitted design, not the name of the gallery example.
 * Each end closure follows every turn in the section. Glazed roof returns
 * are physical panels, not bright material baked into an otherwise flat lid.
 */
function cover(d: Draft, g: GymPlan, p: Commercial) {
  const { hall, section, vault } = g;
  d.group(frame, "Roof", [0, hall.height, hall.z], "gym");
  for (let i = 1; i < section.length; i++) {
    const a = section[i - 1],
      b = section[i];
    if (!a || !b) continue;
    const light = !vault && b[1] < a[1],
      key = frame + ".sheet" + String(i);
    d.beam(
      key,
      "CourtRoof",
      light ? "glass" : "roof",
      [a[0], a[1], hall.z],
      [b[0], b[1], hall.z],
      0.16,
      hall.depth + 0.36,
      { parent: frame, solid: true },
    );
    if (d.level < 2)
      d.box(
        key + ".cap",
        "RidgeCap",
        "panel",
        [a[0], a[1] + 0.051, hall.z],
        [0.094, 0.13, hall.depth + 0.38],
        { parent: frame },
      );
    for (const sign of [-1, 1]) {
      const z = hall.z + (sign * hall.depth) / 2,
        id = key + ".end" + String(sign);
      const stations: V[] = [
        [a[0], hall.height, z],
        [b[0], hall.height, z],
      ];
      if (b[1] > hall.height) stations.push([b[0], b[1], z]);
      if (a[1] > hall.height) stations.push([a[0], a[1], z]);
      d.face(id, "VaultEnd", vault ? "glass" : "panel", [0, 0, sign], stations, { parent: frame });
      if (p.interior && !d.level)
        d.face(
          id + ".in",
          "VaultEnd",
          vault ? "glass" : "panel",
          [0, 0, -sign],
          stations.map(([x, y]) => [x, y, z - sign * 0.072] as V),
          { parent: frame },
        );
      d.beam(
        id + ".fascia",
        "CourtRib",
        "accent",
        [a[0], a[1], z + 0.14 * sign],
        [b[0], b[1], z + 0.14 * sign],
        0.28,
        0.21,
        { parent: frame },
      );
      if (!d.level && a[1] > hall.height)
        d.box(
          id + ".brace",
          "CourtRib",
          "panel",
          [a[0], (a[1] + hall.height) / 2, z],
          [0.071, a[1] - hall.height, 0.16],
          { parent: frame },
        );
    }
    if (d.level < 2) {
      const divisions = Math.ceil(hall.depth / (d.level ? 6.5 : 3.4));
      for (let j = 1; j < divisions; j++) {
        const z = hall.z + hall.depth * (j / divisions - 0.5);
        d.beam(
          key + ".rib" + String(j),
          "CourtRib",
          "panel",
          [a[0], a[1] - 0.052, z],
          [b[0], b[1] - 0.052, z],
          0.37,
          0.112,
          { parent: frame },
        );
      }
    }
  }
}

/** @param d - Owned building schedule. @param g - The exercise volume.
 * @param p - Overrides controlling stock, aperture and finishing.
 * Four real high windows keep low sunlight off the playing surface. The
 * low front wall is split around the connection through to the foyer.
 */
function skin(d: Draft, g: GymPlan, p: Commercial) {
  const { hall, sill } = g,
    t = p.wallThickness,
    half = hall.width / 2,
    run = hall.depth / 2;
  for (const side of [-1, 1]) {
    const front = side > 0,
      id = room + ".end" + String(side),
      z = hall.z + side * (run - t / 2);
    const options = { parent: room, solid: true };
    if (front) {
      const link = 3.5;
      for (const j of [-1, 1])
        d.box(
          id + ".wall" + String(j),
          "AthleticCladding",
          "wall",
          [(j * (hall.width + link)) / 4, sill / 2, z],
          [(hall.width - link) / 2, sill, t],
          options,
        );
      d.box(
        id + ".head",
        "Lintel",
        "wall",
        [0, (sill + 2.8) / 2, z],
        [link, sill - 2.8, t],
        options,
      );
    } else
      d.box(
        id + ".wall",
        "AthleticCladding",
        "wall",
        [0, sill / 2, z],
        [hall.width, sill, t],
        options,
      );
    const high = (hall.height + sill) / 2;
    d.box(
      id + ".light",
      "Clerestory",
      "glass",
      [0, high, z],
      [hall.width, hall.height - sill, t],
      options,
    );
    const x = side * (half - t / 2),
      span = hall.depth - 2 * t;
    d.box(
      id + ".return",
      "AthleticCladding",
      "wall",
      [x, sill / 2, hall.z],
      [t, sill, span],
      options,
    );
    d.box(
      id + ".sky",
      "Clerestory",
      "glass",
      [x, high, hall.z],
      [t, hall.height - sill, span],
      options,
    );
    for (const y of [sill, hall.height]) {
      d.box(id + ".edge", "StringCourse", "panel", [0, y, z], [hall.width + 0.24, 0.17, t + 0.18], {
        parent: room,
      });
      d.box(id + ".wrap", "StringCourse", "panel", [x, y, hall.z], [t + 0.18, 0.17, hall.depth], {
        parent: room,
      });
    }
    // The running-track motif belongs to the closed return. It stops
    // below the daylight ribbon and never covers a door or high light.
    const length = Math.min(7, span * 0.32);
    for (let k = 0; k < 3; k++) {
      const xx = x + side * (t / 2 + 0.016),
        a = hall.z - length + k * 0.61,
        b = a + length,
        y = 0.81 + 0.31 * k;
      d.face(
        id + ".lane" + String(k),
        "RunMarker",
        k === 1 ? "trim" : "accent",
        [side, 0, 0],
        [
          [xx, y, a],
          [xx, y + 1.48, b],
          [xx, y + 1.65, b],
          [xx, y + 0.17, a],
        ],
        { parent: room },
      );
    }
    const bays = Math.ceil(hall.width / 3.45),
      supports = Math.ceil(hall.depth / 3.75);
    const spacing = d.level === 2 ? 2 : 1;
    if (front && p.signage > 0.05) {
      const span = (hall.width - 0.19) / bays;
      const x = ((g.lobby.x < 0 ? 1 : -1) * (hall.width - 0.19 - span)) / 2;
      if (Math.abs(x - g.lobby.x) > g.lobby.width / 2 + span * 0.44 + 0.22)
        clubMark(d, g, x, span, room);
    }
    for (let j = 0; j <= bays; j += spacing) {
      const at = (hall.width - 0.19) * (j / bays - 0.5);
      const low = front && Math.abs(at - g.lobby.x) < g.lobby.width / 2 + 0.14 ? g.lobby.height : 0;
      d.box(
        id + ".pier" + String(j),
        "CourtRib",
        "panel",
        [at, (hall.height + low) / 2, z + (side * t) / 2],
        [0.16, hall.height - low, 0.234],
        { parent: room },
      );
    }
    for (let j = 0; j <= supports; j += spacing) {
      const at = hall.z + (hall.depth - 0.21) * (j / supports - 0.5);
      d.box(
        id + ".post" + String(j),
        "CourtRib",
        "panel",
        [x + (side * t) / 2, hall.height / 2, at],
        [0.234, hall.height, 0.16],
        { parent: room },
      );
      if (!d.level && j < supports)
        for (let k = 1; k < 3; k++)
          d.box(
            id + ".bar" + String(j) + "." + String(k),
            "Mullion",
            "trim",
            [x + (side * t) / 2, high, at + (hall.depth * k) / (3 * supports)],
            [0.117, hall.height - sill, 0.049],
            { parent: room },
          );
    }
  }
}

/** @param d - Native lobby seen from +Z. @param g - Eave and actual entry.
 * @param p - Shared opening and material controls. Keep both public doors
 * at x=0 even when the clubhouse slides towards a corner of a narrow site.
 */
function clubhouse(d: Draft, g: GymPlan, p: Commercial) {
  const { lobby } = g,
    { x, z, width, height: h, depth } = lobby;
  const t = p.wallThickness,
    front = z + depth / 2;
  d.group(bar, "Clubhouse", [x, 0, z], room, "civic");
  const wall = new Elevation(d, p, {
    id: bar + ".door",
    parent: bar,
    a: [x - width / 2, front - t],
    b: [x + width / 2, front - t],
    floor: 0,
    count: 1,
    contacts: [],
    entrance: width / 2 - x,
  });
  const u = width / 2 - x;
  entrance(wall, {
    u,
    width: p.doorWidth,
    head: entryHead,
    kind: "door",
    margin: 0.17,
    sill: 0,
    bays: 2,
  });
  const options = { parent: bar, solid: true },
    threshold = p.doorWidth / 2;
  const clear = 2.49;
  d.box(
    bar + ".header",
    "GymFacade",
    "panel",
    [x, (h + clear) / 2, front - t / 2],
    [width, h - clear, t],
    options,
  );
  d.box(
    bar + ".fan",
    "Transom",
    "glass",
    [0, (clear + entryHead) / 2, front - t / 2],
    [p.doorWidth, clear - entryHead, t],
    options,
  );
  d.box(bar + ".soffit", "CourtRoof", "roof", [x, h, z], [width + 0.23, 0.17, depth], options);
  for (const s of [-1, 1]) {
    const end = x + (s * width) / 2,
      w = Math.abs(end) - threshold,
      middle = (end + s * threshold) / 2,
      key = bar + ".side" + String(s);
    d.box(
      key + ".base",
      "GymFacade",
      "panel",
      [middle, 0.24, front - t / 2],
      [w, 0.48, t],
      options,
    );
    // Give each two-bay section its own room projection. Stretching
    // one projection down an entire wing repeats the same desk at every
    // mullion. The reception end retains a public waiting space; stairs
    // and administration glazing share the smaller outer return.
    const n = Math.ceil(w / 1.42);
    for (let i = 0; i < n; i += 2) {
      const panes = Math.min(2, n - i);
      const pos = s * (threshold + (w * (i + panes * 0.5)) / n);
      const frameId = key + ".bay" + String(i);
      const use = i === 0 ? "civic" : i + panes === n ? "office" : "landing";
      d.group(frameId, "Window", [pos, (0.48 + clear) / 2, front], bar, use);
      d.box(
        frameId + ".pane",
        "WindowPane",
        "glass",
        [pos, (0.48 + clear) / 2, front - t / 2],
        [(panes * w) / n, clear - 0.48, t],
        { parent: frameId, solid: true },
      );
    }
    d.box(
      key + ".end",
      "GymFacade",
      "wall",
      [end - (s * t) / 2, h / 2, z - t / 2],
      [t, h, depth - t],
      options,
    );

    for (let i = 1; i <= n; i++)
      d.box(
        key + ".lite" + String(i),
        "Mullion",
        "panel",
        [s * (threshold + ((w - 0.06) * i) / n), clear / 2, front],
        [0.095, clear, 0.117],
        { parent: bar },
      );
    if (d.level < 2) {
      for (let j = 0; j < Math.min(14, Math.floor(depth / 0.3)); j++)
        d.box(
          key + ".fins" + String(j),
          "SunFin",
          "accent",
          [end + s * 0.052, h * 0.5, front - 0.32 - 0.232 * j],
          [0.186, h - 0.16, 0.069],
          { parent: bar },
        );
      const glow = p.lighting * (1 - p.abandonment);
      if (glow > 0.1)
        d.box(
          key + ".lamp",
          "EntranceLamp",
          "light",
          [s * 2.09, 2.589, front + 0.54],
          [0.68, 0.054, 0.12],
          { parent: bar },
        );
    }
  }
  const projection = 0.55 + 0.84 * p.canopy;
  d.box(
    bar + ".canopy",
    "EntranceCanopy",
    "accent",
    [0, 2.69, front + projection / 2],
    [6, 0.175, projection],
    options,
  );
  if (p.signage > 0.05) {
    const id = bar + ".sign",
      y = (h + 2.78) / 2;
    d.box(id, "Sign", "panel", [0, y, front + 0.044], [5.4, h - 2.8, 0.108], { parent: bar });
    legend(wall, id, "SPORT", u, y, 0.099, 4.98, h - 2.84, false);
  }
}

/** @param p - Physical recipe. @param seed - Stable stock seed.
 * @param level - Requested native representation. @param cut - Requested section.
 * @param interactive - Gallery articulation, not a source of geometry.
 * @param g - Shared entrance and court plan. @returns Real two-volume sport kit.
 */
export function gymnasium(
  p: Commercial,
  seed: number,
  level: number,
  cut: number,
  interactive: boolean,
  g: GymPlan,
) {
  const d = new Draft(level, seed, interactive);
  d.group("gym", "CommercialWing", [0, 0, 0], "building");
  d.group("gym.use", "SportsHall", [0, 0, 0], "gym");
  d.group(room, "Storey", [0, 0, 0], "gym.use");
  for (const [name, body] of [
    ["hall", g.hall],
    ["lobby", g.lobby],
  ] as const) {
    d.box(
      room + "." + name + ".slab",
      "CourtSlab",
      name === "hall" ? "wood" : "floor",
      [body.x, -0.09, body.z],
      [body.width, 0.18, body.depth],
      { parent: room, solid: true },
    );
  }
  skin(d, g, p);
  clubhouse(d, g, p);
  if (p.interior && !level) {
    const inside = room + ".inside";
    d.group(inside, "Interior", [0, 0, g.hall.z], room);
    d.group(inside + ".pitch", "ExerciseHall", [0, 0, g.hall.z], inside);
    court(d, g.hall, inside + ".pitch");
  }
  if (!cut || level || !p.interior) cover(d, g, p);
  const entries: [{ id: string; position: V; yaw: number }] = [
    { id: "gym.public", position: [0, 0, g.lobby.z + g.lobby.depth / 2], yaw: 0 },
  ];
  return {
    d,
    entries,
    bearings: [],
    area: g.hall.width * g.hall.depth + g.lobby.width * g.lobby.depth,
  };
}
