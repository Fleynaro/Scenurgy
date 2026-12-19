import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { Elevation } from "../elevation";
import type { Theatre } from "./parameters";
import { datum, type Datum } from "./datum";
import { windowBay, fissure } from "./openings";
import { portico, sideOrder } from "./portico";
import { auditorium } from "./interior";
import { pediment } from "./orders";

/** @param c - Resolved site. @param e - Local front of wing.
 * @param parent - Occupied support. @param id - Frame address.
 * @param x - Centred case. @param w - Width of available pier or bay.
 * A ceramic display board and its cast metal frame remain after a torn
 * playbill is lost; these small graphic blocks contain no dummy text. */
function poster(c: Datum, e: Elevation, parent: string, id: string, x: number, w: number) {
  const { d, p, base, rank } = c;
  const y = base + 1.87;
  d.group(id, "PosterCase", e.at(x, y, 0.17), parent);
  e.box(id, id + ".frame", "NoticeFrame", "rail", x, y, 0.15, w, 2.08, 0.34);
  if (d.random(id + ".lost") < p.abandonment) return;
  e.box(id, id + ".bill", "Playbill", "accent", x, y, 0.33, w * 0.88, 1.91, 0.054);
  if (rank < 0) return;
  e.box(id, id + ".title", "BillRelief", "plaster", x, y + 0.62, 0.37, w * 0.68, 0.083, 0.032);
  for (let i = 0; i < 4; i++)
    e.box(
      id,
      id + ".rule",
      "BillRelief",
      "plaster",
      x,
      y - 0.38 - 0.11 * i,
      0.37,
      w * (i % 2 ? 0.61 : 0.52),
      0.047,
      0.032,
    );
  d.box(
    id + ".device",
    "Medallion",
    "metal",
    e.at(x, y + 0.09, 0.37),
    [w * 0.27, w * 0.27, 0.045],
    { parent: id, rotateZ: Math.PI * 0.25 },
  );
}
/** @param c - Shared dimensions. @param e - Exterior chart.
 * @param owner - Load-bearing mass. @param address - Side name.
 * @param u - Run midpoint. @param w - Length. @param top - Parapet datum.
 * @param count - Number of bays before fitting their clearances.
 * Reuse the exterior window treatment around the corners. The lower posters
 * replace openings rather than being attached to the glass. */
function run(
  c: Datum,
  e: Elevation,
  owner: string,
  address: string,
  u: number,
  w: number,
  top: number,
  count: number,
) {
  const { p, d, base, rank } = c;
  const id = owner + "." + address;
  d.group(id, "Facade", e.at(u, base), owner);
  const n = Math.max(0, Math.min(count, Math.floor(w / 1.74)));
  const lower = Math.min(c.landing, (top - base) * 0.47);
  if (!p.interior)
    e.box(id, id + ".socle", "BeltCourse", "beam", u, base + lower / 2, 0.02, w, lower, 0.079);
  e.box(id, id + ".belt", "Cornice", "plaster", u, base + lower, 0.091, w, 0.18, 0.24);
  if (!p.interior && rank >= 0 && p.courses)
    for (let j = 1; j < p.courses; j++)
      e.box(
        id,
        id + ".course",
        "AshlarJoint",
        "mortar",
        u,
        base + (lower * j) / p.courses,
        0.06,
        w,
        0.022,
        0.011,
      );
  if (!n) return;
  const bay = w / n,
    rows = Math.min(p.storeys, Math.floor((top - base - lower) / 1.46));
  const height = (top - base - lower) / Math.max(1, rows);
  const bills = address === "front" ? Math.min(n, p.posters) : 0;
  for (let i = 0; i < n; i++) {
    const name = id + ".b" + String(i),
      x = u + bay * (i + 0.5) - w / 2;
    const pane = Math.min(bay - 0.63, bay * p.sideGlass);
    // Secondary openings stand proud of the continuous plinth courses.
    const podium = new Elevation(
      d,
      e.yaw,
      e.nx * e.at(x, base)[0] + e.nz * e.at(x, base)[2] + 0.065,
    );
    if (i < bills) poster(c, e, id, name + ".poster", x, Math.min(1.65, bay * 0.68));
    else windowBay(c, podium, id, name + ".base", x, base + 0.22 * lower, pane, lower * 0.58, 0);
    if (rank >= 0 && p.ribs && i > 0)
      e.box(
        id,
        name + ".rib",
        "Pilaster",
        "brick",
        x - bay / 2,
        (base + top) / 2,
        p.ribs * 0.17,
        Math.min(0.85, bay * 0.11),
        top - base,
        p.ribs * 0.35,
      );
    for (let row = 0; row < rows; row++) {
      const h = height * 0.69;
      windowBay(
        c,
        e,
        id,
        name + ".upper" + String(row),
        x,
        base + lower + height * (row + 0.17),
        pane,
        h,
        row === rows - 1 ? p.roundness : 0,
      );
    }
    fissure(c, e, id, name + ".crack", x - bay * 0.4, base + lower, top - base - lower);
  }
}

/** @param p - Resolved physical settings. @param seed - Variation key.
 * @param level - Signed distance schedule. @param interactive - Native Models only.
 * @param signal - Checkpoints between volumes, before detail compilation.
 * @param quality - Close-up workmanship, never a render texture or a new footprint.
 * @returns Exact exterior occurrences referenced from a common front wall.
 * Retain sealed roof plant above the accessible levels.
 * Roof volumes use the real roof slab beneath them, not ground supports. */
export function surveyTheatre(
  p: Theatre,
  seed: number,
  level: number,
  interactive = false,
  signal?: AbortSignal,
  quality: GalleryGeometryQuality = "standard",
): BuildingSurvey {
  const d = new Draft(level, seed, interactive);
  const c = datum(d, p, quality);
  const { base, top, wingTop, rank } = c;
  const { width: w, depth: l } = p;
  const bearings: BuildingSurvey["bearings"][number][] = [];
  let area = 0;
  function mass(
    id: string,
    type: string,
    x: number,
    z: number,
    width: number,
    depth: number,
    bottom: number,
    ceiling: number,
    grade: boolean,
  ) {
    signal?.throwIfAborted();
    const h = ceiling - bottom;
    d.group(id, type, [x, bottom, z], "building");
    if (grade)
      d.box(id + ".base", "Foundation", "floor", [x, bottom / 2, z], [width, bottom, depth], {
        parent: id,
        solid: true,
      });
    const bearing = {
      id: id + ".core",
      center: [x, bottom + h / 2, z],
      size: [width, h, depth],
    } as const;
    if (!grade || !p.interior) {
      d.box(bearing.id, "ExteriorWall", "wall", bearing.center, bearing.size, { parent: id });
      bearings.push(bearing);
    }
    // Flat cornice and rain screen form one continuous perimeter. At the
    // rear stage wall the capping meets a different working height.
    d.box(id + ".deck", "RoofDeck", "roof", [x, ceiling + 0.075, z], [width, 0.15, depth], {
      parent: id,
      solid: true,
    });
    const e = p.eave;
    for (const s of [-1, 1]) {
      const name = id + (s < 0 ? ".a" : ".b");
      const f = z + (s * depth) / 2;
      d.box(
        name + ".belt",
        "Cornice",
        "stone",
        [x, ceiling - 0.14, f],
        [width + 2 * e, 0.32, 2 * e],
        { parent: id },
      );
      d.box(
        name + ".parapet",
        "Parapet",
        "brick",
        [x, ceiling + p.parapet / 2, f - s * 0.12],
        [width, p.parapet, 0.24],
        { parent: id },
      );
      d.box(
        name + ".side",
        "Cornice",
        "stone",
        [x + (s * width) / 2, ceiling - 0.14, z],
        [2 * e, 0.32, depth],
        { parent: id },
      );
      d.box(
        name + ".sideWall",
        "Parapet",
        "brick",
        [x + s * (width / 2 - 0.12), ceiling + p.parapet / 2, z],
        [0.24, p.parapet, depth - 0.48],
        { parent: id },
      );
      if (rank >= 0) {
        d.box(
          name + ".coping",
          "Coping",
          "plaster",
          [x, ceiling + p.parapet, f - s * 0.12],
          [width + 0.18, 0.11, 0.43],
          { parent: id },
        );
        d.box(
          name + ".lip",
          "Coping",
          "plaster",
          [x, ceiling - 0.27, f + s * e],
          [width + 2 * e, 0.108, 0.18],
          { parent: id },
        );
        d.box(
          name + ".sideCap",
          "Coping",
          "plaster",
          [x + (s * width) / 2, ceiling + p.parapet, z],
          [0.48, 0.11, depth],
          { parent: id },
        );
      }
    }
    area += width * depth;
  }
  mass("hall", "Auditorium", 0, -l / 2, w, l, base, top, true);
  portico(c);
  signal?.throwIfAborted();
  run(c, new Elevation(d, Math.PI, l), "hall", "back", 0, w, top, p.rear);
  const wing = p.wing ? Math.max(2.5, p.wing) : 0;
  for (const side of [-1, 1]) {
    const id = side < 0 ? "west" : "east",
      x = (side * (w + wing)) / 2;
    if (wing) {
      mass(id, "Wing", x, -(l + p.setback) / 2, wing, l - p.setback, base, wingTop, true);
      run(c, new Elevation(d, 0, -p.setback), id, "front", x, wing, wingTop, p.stacks);
      run(c, new Elevation(d, Math.PI, l), id, "back", -x, wing, wingTop, p.stacks);
      sideOrder(c, id, x, wing);
    }
    const cut = wing ? p.setback : 0;
    run(
      c,
      new Elevation(d, (side * Math.PI) / 2, w / 2 + wing),
      wing ? id : "hall",
      side < 0 ? "left" : "right",
      (side * (l + cut)) / 2,
      l - cut,
      wing ? wingTop : top,
      p.side,
    );
    // The foyer centre may be narrower than the body. Keep exposed stone
    // returns around the colonnade articulated even without flanking wings.
    const outer = (w - c.span) / 2;
    if (outer >= 2)
      run(
        c,
        new Elevation(d, 0, 0),
        "hall",
        id + "Reveal",
        (side * (w - outer)) / 2,
        outer,
        top,
        Math.max(1, Math.round(outer / 5)),
      );
    fissure(
      c,
      new Elevation(d, 0, 0),
      "hall",
      id + ".fissure",
      side * (w / 2 - 0.45),
      base,
      p.height,
    );
  }
  const roof = top + 0.15;
  const upper = p.upperWidth * w,
    attic = roof + p.penthouse;
  const length = l * 0.39;
  if (p.penthouse) {
    mass("attic", "FrontAttic", 0, -length / 2, upper, length, roof, attic, false);
    const face = new Elevation(d, 0, 0),
      n = Math.min(p.dormers, Math.floor(upper / 1.62));
    if (p.penthouse >= 1.45 && n)
      for (let i = 0; i < n; i++) {
        const x = upper * ((i + 0.5) / n - 0.5);
        windowBay(
          c,
          face,
          "attic",
          "attic.w" + String(i),
          x,
          roof + p.penthouse * 0.19,
          Math.min(2, (upper / n) * 0.5),
          p.penthouse * 0.61,
          p.roundness,
        );
      }
  }
  pediment(
    c,
    p.penthouse ? "attic" : "hall",
    "attic.gable",
    upper + 0.38,
    attic + p.parapet,
    p.upperRise,
    0.33,
    length + 0.36,
  );
  if (p.flyRise) {
    const length = p.flyDepth * l,
      width = w * p.flyWidth;
    mass("fly", "FlyTower", 0, -l + length / 2, width, length, roof, roof + p.flyRise, false);
    for (const sign of [-1, 1]) {
      const face = new Elevation(d, (sign * Math.PI) / 2, width / 2);
      const n = Math.min(p.vents, Math.floor(length / 0.81));
      for (let i = 0; i < n; i++) {
        const u = sign * (l - (length * (i + 0.5)) / n),
          id = "fly." + (sign > 0 ? "r" : "l") + String(i);
        const height = Math.min(3, p.flyRise * 0.51);
        face.box(
          "fly",
          id,
          "Vent",
          "rail",
          u,
          roof + 0.55 * p.flyRise,
          0.06,
          (0.51 * length) / n,
          height,
          0.15,
        );
        if (rank >= 0 && height > 0.47)
          for (let k = -2; k <= 2; k++)
            face.box(
              "fly",
              id + ".vane",
              "Louvre",
              "roof",
              u,
              roof + 0.55 * p.flyRise + k * height * 0.17,
              0.19,
              (0.5 * length) / n,
              0.06,
              0.179,
              false,
              0.32,
            );
      }
    }
  }
  signal?.throwIfAborted();
  const entries = p.interior ? auditorium(c, wing) : [];
  return { d, bearings, area, entries };
}
