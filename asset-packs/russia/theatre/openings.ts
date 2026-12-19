import { bookGate } from "@scenurgy/buildings-pack/architecture";
import type { Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import type { Datum } from "./datum";

/** @param c - Site schedule. @param e - Elevation. @param parent - Enclosing mass.
 * @param id - Unique fanlight. @param x - Bay axis. @param y - Spring line.
 * @param z - Glazing face. @param w - Span. @param h - Elliptical rise.
 * @param rim - Stone surround. @param spokes - Optional tracery.
 * Half-lights are real glazed segments, not rectangular apartment projections. */
export function fanlight(
  c: Datum,
  e: Elevation,
  parent: string,
  id: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  rim: number,
  spokes: number,
) {
  const { d, rank } = c;
  if (h < 0.08) return;
  d.group(id, "Fanlight", e.at(x, y, z), parent);
  const n = Math.max(
    5,
    Math.round((w > 5 ? 14 : 7) * (rank >= 0 ? 1 + rank * 0.52 : rank === -1 ? 0.8 : 0.43)),
  );
  const point = (i: number, depth: number) =>
    e.at(x + w * 0.5 * Math.cos((i * Math.PI) / n), y + h * Math.sin((i * Math.PI) / n), depth);
  const missing = d.random(id + ".break") < c.p.broken;
  for (let i = 0; i < n; i++) {
    d.face(
      id + ".glass",
      missing ? "Spandrel" : "ArchGlass",
      missing ? "worn" : "tile",
      [e.nx, 0, e.nz],
      [e.at(x, y, z), point(i, z), point(i + 1, z)],
      { parent: id },
    );
    if (rank >= -1)
      d.beam(
        id + ".rim",
        "ArchMoulding",
        "plaster",
        point(i, z + 0.055),
        point(i + 1, z + 0.055),
        rim,
        0.15,
        { parent: id },
      );
    if (rank >= 2)
      d.beam(
        id + ".roll",
        "ArchMoulding",
        "stone",
        point(i, z + 0.15),
        point(i + 1, z + 0.15),
        rim * 0.3,
        0.06,
        { parent: id },
      );
  }
  if (rank >= 0 && !missing)
    for (let i = 1; i <= spokes; i++)
      d.beam(
        id + ".bars",
        "FanlightBar",
        "trim",
        e.at(x, y, z + 0.018),
        point((i * n) / (spokes + 1), z + 0.018),
        Math.min(0.095, rim * 0.36),
        0.052,
        { parent: id },
      );
}

/** @param c - Construction. @param e - Wall elevation.
 * @param parent - Containing volume. @param id - Stable opening address.
 * @param u - Centre. @param sill - Bottom. @param width - Finished width.
 * @param height - Total including any arch. @param curve - Arch factor.
 * @param main - Principal foyer rather than a small service window.
 * A broken pane leaves only torn corners on a closed backing, not a
 * transparent view through the building. Boards are separate weather stock. */
export function windowBay(
  c: Datum,
  e: Elevation,
  parent: string,
  id: string,
  u: number,
  sill: number,
  width: number,
  height: number,
  curve: number,
  main = false,
) {
  const { d, p, rank } = c;
  const rise = curve * Math.min(width * 0.48, height * 0.32);
  const h = height - rise,
    y = sill + h / 2;
  const t = Math.min(p.jamb, width * 0.17, h * 0.17);
  if (p.interior && sill < c.top) c.openings.push({ at: e.at(u, sill), yaw: e.yaw, w: width, h });
  const missing = d.random(id + ".break") < p.broken;
  d.group(id, "Window", e.at(u, y, 0.04), parent);
  const layer = (
    part: string,
    type: string,
    role: Finish,
    x: number,
    v: number,
    z: number,
    w: number,
    b: number,
    depth: number,
  ) => {
    if (rank >= 0 || (p.interior && type === "WindowPane"))
      e.box(
        id,
        id + "." + part,
        type,
        role,
        x,
        v,
        z,
        w,
        b,
        depth,
        !!p.interior && type === "WindowPane",
      );
    else e.face(id, id + "." + part, type, role, x, v, z, w, b);
  };
  if (missing) {
    if (!p.interior) layer("back", "Spandrel", "worn", u, y, 0.016, width, h, 0.04);
    if (rank >= 0)
      for (const side of [-1, 1]) {
        const a = u + side * width * 0.5,
          k = y + side * h * 0.5;
        d.face(
          id + (side < 0 ? ".shardL" : ".shardR"),
          "GlassShard",
          "tile",
          [e.nx, 0, e.nz],
          [
            e.at(a, k, 0.057),
            e.at(a - side * width * (0.18 + 0.43 * d.random(id + String(side))), k, 0.057),
            e.at(a, k - side * h * 0.4, 0.057),
          ],
          { parent: id },
        );
      }
  } else layer("pane", "WindowPane", "glass", u, y, 0.016, width, h, 0.04);
  if (rise >= 0.08)
    fanlight(c, e, id, id + ".arch", u, sill + h, 0.018, width, rise, t, main ? 5 : 2);
  if (rank === -2) return;
  for (const side of [-1, 1]) {
    layer("jamb", "WindowFrame", "stone", u + (side * (width + t)) / 2, y, 0.069, t, h, 0.17);
    layer("rail", "WindowFrame", "trim", u, y + side * h * 0.5, 0.065, width, 0.08, 0.09);
  }
  if (rank >= 0) {
    layer("sill", "WindowSill", "plaster", u, sill - 0.055, 0.13, width + 2.6 * t, 0.12, 0.32);
    if (rank >= 1)
      for (const sign of [-1, 1])
        layer(
          "stop",
          "WindowFrame",
          "trim",
          u + (sign * (width - 0.045)) / 2,
          y,
          0.071,
          0.055,
          h,
          0.064,
        );
  }
  const across = main ? p.bars : Math.min(1, p.bars),
    rows = main ? p.transoms : Math.min(p.transoms, 2);
  if (rank >= 0 || main) {
    for (let i = 1; i <= across; i++)
      layer(
        "mullions",
        "Mullion",
        "trim",
        u + width * (i / (across + 1) - 0.5),
        y,
        0.059,
        0.055,
        h,
        0.065,
      );
    for (let i = 1; i <= rows; i++)
      layer(
        "transoms",
        "Transom",
        "trim",
        u,
        sill + (h * i) / (rows + 1),
        0.076,
        width,
        0.059,
        0.065,
      );
  }
  if (rank >= 0 && d.random(id + ".shut") < p.abandonment) {
    for (let i = 0; i < 3; i++) {
      const v = sill + h * (0.26 + 0.21 * i);
      d.beam(
        id + ".board" + String(i),
        "ShutterBoard",
        "wood",
        e.at(u - width * 0.55, v, 0.189),
        e.at(u + width * 0.55, v + (i === 1 ? 0.21 : -0.17) * h, 0.189),
        Math.min(0.23, h * 0.1),
        0.08,
        { parent: id },
      );
    }
  }
}

/** @param c - Site schedule. @param e - Front. @param i - Entrance index.
 * @param u - Axis between supports. @param w - Clear leaf span.
 * @returns Nothing. Only the closed recipe retains a recessed backing. */
export function doorway(c: Datum, e: Elevation, i: number, u: number, w: number) {
  const { d, p, base, landing, rank } = c;
  const id = "entry" + String(i),
    h = Math.min(landing - 0.31, p.doorHeight);
  d.group(id, "Entrance", e.at(u, base, 0.13), "hall");
  if (p.interior) c.openings.push({ at: e.at(u, base), yaw: e.yaw, w, h, entry: id });
  else e.box(id, id + ".recess", "Spandrel", "worn", u, base + h / 2, 0.059, w, h, 0.13);
  const leaves = ([-1, 1] as const).map((s) => {
    const side = s < 0 ? ".left" : ".right",
      leaf = id + side,
      x = u + s * w * 0.25,
      y = base + h * 0.5;
    e.box(
      id,
      id + side + "Jamb",
      "DoorJamb",
      "stone",
      u + (s * (w + 0.13)) / 2,
      y,
      0.123,
      0.135,
      h,
      0.28,
    );
    const pivot = e.at(u + (s * w) / 2, base, 0.22);
    if (p.interior && !d.interactive)
      return { pivot, from: d.shapes.length, radians: 0, parts: new Set<string>() };
    const from = d.shapes.length;
    e.box(id, leaf, "EntranceDoor", "dark", x, y, 0.22, w * 0.5 - 0.016, h, 0.08);
    if (rank >= -1)
      e.box(
        id,
        leaf + ".pull",
        "DoorHandle",
        "metal",
        u + s * Math.min(0.13, 0.15 * w),
        base + 1.11,
        0.318,
        0.044,
        0.46,
        0.13,
      );
    if (rank >= 0)
      for (let k = 0; k < p.panels; k++) {
        const panel = h / p.panels;
        e.box(
          id,
          leaf + ".panel" + String(k),
          "DoorPanel",
          k === p.panels - 1 ? "tile" : "wood",
          x,
          base + (k + 0.5) * panel,
          0.268,
          w * 0.39,
          panel * 0.8,
          0.032,
        );
      }
    if (rank >= 2)
      for (const side of [-1, 1])
        e.box(
          id,
          leaf + ".edge",
          "DoorMoulding",
          "metal",
          x + side * w * 0.203,
          y,
          0.277,
          0.028,
          h * 0.97,
          0.04,
        );
    return {
      pivot,
      radians: s * (p.interior ? Math.PI / 2 : 1.41),
      from,
      parts: new Set(d.shapes.slice(from).map((shape) => shape.id)),
    };
  });
  bookGate(d, [id], "Open outer doors " + String(i + 1), p.interior ? 1 : 0, leaves);
  e.box(
    id,
    id + ".lintel",
    "DoorLintel",
    "plaster",
    u,
    base + h + 0.092,
    0.16,
    w + 0.44,
    0.194,
    0.34,
  );
  if (rank >= 1)
    e.box(id, id + ".key", "Keystone", "stone", u, base + h + 0.094, 0.25, w * 0.16, 0.29, 0.24);
}

/** @param c - Current survey. @param e - Wall chart. @param parent - Masonry block.
 * @param id - Stable wall strip. @param x - Axis. @param y - Origin.
 * @param height - Available length. Branches vary independently of seed order;
 * shallow dark mineral infill models a split, never a baked contact shadow. */
export function fissure(
  c: Datum,
  e: Elevation,
  parent: string,
  id: string,
  x: number,
  y: number,
  height: number,
) {
  const { d, p, rank } = c;
  if (rank < 0 || d.random(id + ".chance") >= p.cracks) return;
  const top = y + height * (0.5 + 0.46 * d.random(id + ".height"));
  let u = x,
    v = top;
  for (let i = 0; i < 6; i++) {
    const next = u + (d.random(id + String(i)) - 0.5) * 0.24,
      t = v - height * 0.072;
    d.beam(
      id,
      "Fissure",
      "mortar",
      e.at(u, v, 0.012),
      e.at(next, t, 0.012),
      0.026 + i * 0.002,
      0.028,
      { parent },
    );
    if (i === 2)
      d.beam(
        id,
        "Fissure",
        "mortar",
        e.at(next, t, 0.012),
        e.at(next + 0.28, t - 0.2, 0.012),
        0.021,
        0.028,
        { parent },
      );
    u = next;
    v = t;
  }
}
