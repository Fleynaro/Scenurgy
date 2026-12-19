import type { GalleryCameraLocation } from "@scenurgy/asset-sdk";
import type { V } from "@scenurgy/buildings-pack/houses/draft";
import { Bay } from "../elevation";
import { lining, type Opening } from "../interiors/lining";
import { fitWell, flight } from "@scenurgy/buildings-pack/architecture";
import type { Datum } from "./datum";
import type { Theatre } from "./parameters";

/** @param p - Fitted theatre.
 * @returns Measured house section. A short venue keeps a full crossing
 * between the balcony edge and the stairs onto the stage. */
function section(p: Theatre) {
  const foyer = Math.max(6.78, Math.min(p.depth * 0.26, 11));
  const pitch = Math.min(p.baseHeight, p.height * 0.44);
  const levels = Math.min(p.storeys + 1, 1 + Math.floor((p.height - 2.85) / pitch));
  const edge = Math.min(3.8, p.width * 0.117);
  const stage = p.depth - Math.min(p.depth * 0.27, Math.max(3.4, p.flyDepth * p.depth * 0.8));
  return { foyer, pitch, levels, edge, stage };
}

/** @param c - Measured apertures and main levels.
 * @param wing - Effective side extension, zero when omitted.
 * @returns Public threshold poses, one per storm door. Project each
 * recorded aperture into the chart which owns it. A podium light is
 * mounted 65 mm outside its wall, so include that perpendicular tolerance. */
export function auditorium(c: Datum, wing: number) {
  const { d, p, base, wingTop, openings } = c,
    half = p.width / 2,
    L = p.depth;
  const { foyer, pitch, levels, edge, stage } = section(p);
  const wall = (
    id: string,
    origin: V,
    yaw: number,
    width: number,
    h: number,
    extra: Opening[] = [],
    windows = true,
  ) => {
    const face = new Bay(d, origin, yaw);
    const holes = [...extra];
    if (windows)
      for (const o of openings) {
        if (o.yaw !== yaw) continue;
        const dx = o.at[0] - origin[0],
          dz = o.at[2] - origin[2];
        if (Math.abs(dx * face.nx + dz * face.nz) > 0.07) continue;
        const x = dx * face.nz - dz * face.nx;
        if (Math.abs(x) + o.w / 2 > width / 2 + 0.001) continue;
        holes.push({ x, y: o.at[1] - base, w: o.w, h: o.h });
      }
    lining(face, id, width, h, 0.28, holes);
  };
  wall("hall", [0, base, 0], 0, p.width, p.height);
  wall("hall", [0, base, -L], Math.PI, p.width, p.height);
  const stair = fitWell(pitch, foyer - 1.82, 2.52),
    axis = -half + edge + 1.6;
  const lip = half - edge;
  const area = { parent: "hall", solid: true };
  // Fit the crossing behind the full entrance row. Only the upper gallery
  // wraps the room. Keep the centre clear all the way up to the roof.
  for (let f = 0; f < levels; f++) {
    const y = base + f * pitch,
      id = "hall.circle" + String(f);
    d.group(id, "Stairwell", [axis, y, -1.7], "hall");
    const deck = (name: string, x0: number, x1: number, a: number, b: number) => {
      if (!f || b - a < 0.001) return;
      d.box(
        id + name,
        "FloorSlab",
        "wood",
        [(x0 + x1) / 2, y - 0.08, -(a + b) / 2],
        [x1 - x0, 0.16, b - a],
        { parent: id, solid: true },
      );
    };
    const end = 1.72 + stair.length;
    deck(".lobby", -half + 0.28, half - 0.28, 0.28, 1.72);
    deck(".west", -half + 0.28, axis - stair.width / 2, 1.72, end);
    deck(".east", axis + stair.width / 2, half - 0.28, 1.72, end);
    deck(".rear", -half + 0.28, half - 0.28, end, foyer);
    flight(d, id, stair, f + 1 < levels ? pitch : undefined, (x, h, z) => [
      x + axis,
      y + h,
      -1.72 - z,
    ]);
    if (!f) continue;
    const rail = (part: string, x: number, z: number, w: number, l: number) => {
      d.box(id + part, "Handrail", "dark", [x, y + 0.46, -z], [w, 0.92, l], area);
      if (d.level < 2)
        for (const delta of [-0.04, 0.93])
          d.box(
            id + part + ".gilt",
            "Fillet",
            "metal",
            [x, y + delta, -z],
            [w + 0.042, 0.068, l + 0.042],
            { parent: id },
          );
    };
    rail(".frontRail", 0, foyer - 0.07, lip * 2, 0.14);
    for (const s of [-1, 1]) {
      const x = s * (half - edge / 2),
        tip = L - 0.28;
      deck(
        ".side" + String(s),
        x - edge / 2 + (s < 0 ? 0.28 : 0),
        x + edge / 2 - (s > 0 ? 0.28 : 0),
        foyer,
        tip,
      );
      rail(".sideRail" + String(s), s * (lip + 0.07), (foyer + tip) / 2, 0.14, tip - foyer);
    }
  }
  // The frontal screen below the first balcony has three full-height
  // passages. Skirt the stair in a narrow house by keeping the portals central.
  const radius = Math.min(2.4, lip * 0.18);
  for (const side of [-1, 1]) {
    const x = side * lip;
    d.box(
      "hall.post" + String(side),
      "Column",
      "plaster",
      [x, base + pitch / 2, -foyer],
      [0.44, pitch, 0.48],
      area,
    );
    const yaw = (side * Math.PI) / 2;
    if (!wing) {
      wall("hall", [side * half, base, -L / 2], yaw, L, p.height);
      continue;
    }
    const key = side < 0 ? "west" : "east",
      width = wing,
      depth = L - p.setback,
      centre = side * (half + width / 2);
    const origin = -(L + p.setback) / 2;
    const height = wingTop - base;
    wall(key, [centre, base, -p.setback], 0, width, height);
    wall(key, [centre, base, -L], Math.PI, width, height);
    wall(key, [side * (half + width), base, origin], yaw, depth, height);
    const doors: Opening[] = [];
    const rooms = Math.max(1, Math.floor(depth / 5.6));
    const bay = depth / rooms;
    for (let f = 0; f < levels; f++) {
      const y = f * pitch;
      if (y + 2.55 > height) break;
      const parent = key + ".rooms" + String(f);
      d.group(parent, "OfficeSuite", [centre, base + y, origin], key);
      const opts = { parent, solid: true };
      if (f)
        d.box(
          parent + ".deck",
          "FloorSlab",
          "wood",
          [centre - side * 0.14, base + y - 0.08, origin],
          [width - 0.28, 0.16, depth - 0.56],
          opts,
        );
      const h = f + 1 < levels && y + pitch + 2.55 <= height ? pitch - 0.16 : height - y;
      for (let j = 0; j < rooms; j++) {
        const t = p.setback + bay * (j + 0.5);
        doors.push({ x: side * (t - L / 2), y, w: 1.55, h: 2.28 });
        if (f)
          d.box(
            parent + ".sill" + String(j),
            "FloorSlab",
            "wood",
            [side * (half - 0.14), base + y - 0.08, -t],
            [0.28, 0.16, 1.55],
            opts,
          );
        if (j)
          d.box(
            parent + ".wall" + String(j),
            "Partition",
            "plaster",
            [centre - side * 0.14, base + y + h / 2, -t + bay / 2],
            [width - 0.28, h, 0.134],
            opts,
          );
      }
    }
    wall("hall", [side * half, base, -L / 2], yaw, L, p.height, doors, false);
  }
  for (const s of [-1, 1]) {
    const x = (s * (radius + lip * 0.48)) / 2;
    const w = lip * 0.48 - radius;
    d.box(
      "hall.screen" + String(s),
      "Partition",
      "plaster",
      [x, base + (pitch - 0.16) / 2, -foyer],
      [w, pitch - 0.16, 0.23],
      area,
    );
    const stop = lip * 0.48 + 2 * radius;
    if (lip - stop > 0.25)
      d.box(
        "hall.return" + String(s),
        "Partition",
        "plaster",
        [(s * (stop + lip)) / 2, base + (pitch - 0.16) / 2, -foyer],
        [lip - stop, pitch - 0.16, 0.23],
        area,
      );
  }
  proscenium(c, stage, lip);
  return openings.flatMap((o) => (o.entry ? [{ id: o.entry, position: o.at, yaw: o.yaw }] : []));
}

/** @param c - Current house. @param t - Stage apron, metres from the entrance.
 * @param half - Distance from centre to side balcony.
 * @returns Nothing. Raised timber deck, stepped approach and a deep
 * architectural frame. Leave the wings and the floor free of scenery. */
function proscenium(c: Datum, t: number, half: number) {
  const { d, p, base } = c,
    opts = { parent: "hall", solid: true };
  const rise = 0.72,
    depth = p.depth - t - 0.28;
  const open = half * (0.56 + 0.31 * p.flyWidth),
    h = Math.min(p.height * 0.72, open * 1.22);
  d.box(
    "hall.stage",
    "FloorSlab",
    "wood",
    [0, base + rise / 2, -t - depth / 2],
    [2 * half, rise, depth],
    opts,
  );
  for (let i = 1; i <= 3; i++)
    d.box(
      "hall.step" + String(i),
      "StairTread",
      "wood",
      [0, base + i * 0.09, -t + (3.5 - i) * 0.34],
      [open * 1.15, i * 0.18, 0.34],
      opts,
    );
  // Shield the acting area from the yard glazing. Leave a real crossover
  // behind this acoustic wall and an entrance at either end of the stage.
  const back = -p.depth + 1.68;
  const mask = Math.min(half - 1.09, open + 0.52);
  d.box(
    "hall.backdrop",
    "Partition",
    "dark",
    [0, base + (rise + p.height) / 2, back],
    [mask * 2, p.height - rise, 0.18],
    opts,
  );
  if (d.level < 2) {
    const count = Math.floor(mask / 0.46);
    for (let i = -count; i <= count; i++) {
      const delta = d.random("backdrop." + String(i)) * 0.065;
      d.box(
        "hall.flute" + String(i),
        "Pilaster",
        i % 6 === 0 ? "wood" : "dark",
        [(i * (mask - 0.13)) / count, base + (rise + h) / 2, back + 0.148 + delta / 2],
        [0.14, h - rise, 0.116 + delta],
        { parent: "hall" },
      );
    }
    for (const dy of [0.2, h - rise - 0.25])
      d.box(
        "hall.trim",
        "Fillet",
        "metal",
        [0, base + rise + dy, back + 0.29],
        [mask * 2, 0.056, 0.053],
        { parent: "hall" },
      );
  }
  const z = -t - 0.74;
  for (const s of [-1, 1]) {
    const x = (s * (open + half)) / 2;
    d.box(
      "hall.wing" + String(s),
      "Partition",
      "accent",
      [x, base + (h + rise) / 2, z],
      [half - open, h - rise, 0.55],
      opts,
    );
    for (let j = 0; j < (d.level === 2 ? 1 : 3); j++) {
      const a = s * (open + 0.12 + j * 0.23);
      d.box(
        "hall.reed" + String(s) + "." + String(j),
        "Pilaster",
        j === 1 ? "metal" : "dark",
        [a, base + (h + rise) / 2, z + 0.34],
        [0.17, h - rise, 0.21],
        { parent: "hall" },
      );
    }
  }
  d.box(
    "hall.arch",
    "DoorLintel",
    "accent",
    [0, base + (h + p.height) / 2, z],
    [2 * half, p.height - h, 0.55],
    opts,
  );
  for (const y of [0.08, 0.32])
    d.box(
      "hall.moulding",
      "Fillet",
      "metal",
      [0, base + h + y, z + 0.34],
      [2 * half, 0.092, 0.18],
      { parent: "hall" },
    );
  const n = Math.max(3, Math.floor(half / 2.1));
  if (d.level < 2)
    for (let i = -n; i <= n; i++)
      d.box(
        "hall.lamp" + String(i),
        "CanopyLight",
        "light",
        [(i * (half - 0.8)) / n, base + h + 0.68, z + 0.34],
        [0.23, 0.23, 0.17],
        { parent: "hall" },
      );
}

/** @param p - House dimensions. @returns Stage and upper circle observations. */
export function views(p: Theatre): readonly GalleryCameraLocation[] {
  const { pitch, foyer, stage } = section(p),
    y = p.plinth;
  return [
    {
      id: "house",
      label: "Auditorium",
      description: "Stage and inner order",
      eye: [0.24, y + 1.61, -foyer - 0.45],
      target: [0, y + pitch * 1.14, -stage],
      fov: 1.53,
      owners: ["hall.stage"],
    },
    {
      id: "circle",
      label: "Upper circle",
      description: "Balcony and proscenium",
      eye: [p.width * 0.19, y + pitch + 1.59, -foyer + 0.62],
      target: [0, y + pitch * 0.82, -stage],
      fov: 1.42,
      owners: ["hall.stage"],
    },
  ];
}
