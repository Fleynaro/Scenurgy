import { installWalkUp } from "./interior";
import { roofAccess } from "./roof-access";
import { Draft, type V } from "@scenurgy/buildings-pack/houses/draft";
import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import type { Block } from "./parameters";
import { bay } from "./elevations";
import { Elevation } from "../elevation";
import { streetRevealRows } from "./recess";
import { walkUpAxis, walkUpEntrySide, walkUpGrocery, walkUpSectionWidth } from "./site";
import { groceryFront } from "./grocery";

/** The roof is closed at both short ends. Pitch is roof-to-horizontal, in
 * degrees. Set the ridge height from the *wall* span; an overhang adds roof
 * run, not a second rise. Small independent eaves seal the gable junction. */
function crown(d: Draft, p: Block, width: number, top: number) {
  const gable = p.roof === "gable",
    a = gable ? (p.pitch * Math.PI) / 180 : 0;
  const span = p.depth / 2 + p.overhang,
    rise = (p.depth / 2) * Math.tan(a),
    length = width + 2 * p.overhang;
  d.group("roof", "Roof", [0, top, 0], "building");
  const opt = { parent: "roof" };
  d.box(
    "roof.deck",
    "RoofDeck",
    "stone",
    [0, top + 0.07, 0],
    [width + 0.18, 0.14, p.depth + 0.18],
    { ...opt, solid: true },
  );
  // Raise the wall plate to avoid clipping the weatherboard even on the
  // steepest admissible pitch; +X rotation lowers +Z in this frame.
  const datum = top + 0.14 + (gable ? 0.12 : 0),
    ridge = datum + rise;
  if (gable) {
    for (const s of [-1, 1]) {
      const x = (s * width) / 2,
        id = s === 1 ? "roof.right" : "roof.left";
      d.face(
        id,
        "GableWall",
        "beam",
        [s, 0, 0],
        [
          [x, datum, -p.depth / 2],
          [x, datum, p.depth / 2],
          [x, ridge, 0],
        ],
        opt,
      );
      d.box(id, "GableWall", "beam", [x - s * 0.085, datum - 0.06, 0], [0.17, 0.12, p.depth], opt);
      if (d.level < 2)
        for (let k = 0; k < p.atticVents; k++) {
          const z = (k - (p.atticVents - 1) / 2) * p.depth * 0.17,
            h = Math.min(0.5, 0.38 * rise),
            at = datum + rise * 0.25;
          const vent = id + ".vent" + String(k);
          d.box(vent, "AtticVent", "rail", [x, at, z], [0.048, h, 0.49], opt);
          if (!d.level)
            for (let i = 1; i < 5; i++)
              d.box(
                vent + ".slats",
                "Louvre",
                "metal",
                [x + s * 0.023, at + (i / 5 - 0.5) * h, z],
                [0.035, 0.02, 0.46],
                opt,
              );
        }
    }
    for (const s of [-1, 1]) {
      const id = s === 1 ? "roof.front" : "roof.rear";
      const pitch = { ...opt, rotateX: s * a };
      const center: V = [0, ridge - (span / 2) * Math.tan(a), (s * span) / 2];
      d.box(id, "RoofPlane", "roof", center, [length, 0.105, span / Math.cos(a)], pitch);
      d.box(
        id + ".eaves",
        "Eaves",
        "metal",
        [0, ridge - span * Math.tan(a), s * span],
        [length, 0.155, 0.086],
        opt,
      );
      if (!d.level && p.roofing === "metal") {
        const n = Math.floor(length / p.ribPitch);
        for (let k = 0; k < n; k++) {
          const x = ((k + 0.5 - n / 2) * length) / n;
          d.box(
            id + ".rib" + String(k),
            "RoofRib",
            "metal",
            [x, center[1] + 0.068 / Math.cos(a), center[2]],
            [0.035, 0.045, span / Math.cos(a)],
            pitch,
          );
        }
      }
    }
    d.box("roof.ridge", "RoofRidge", "metal", [0, ridge + 0.085, 0], [length, 0.16, 0.32], opt);
  } else {
    d.box("roof.membrane", "RoofPlane", "roof", [0, datum + 0.03, 0], [width, 0.06, p.depth], opt);
    for (const s of [-1, 1]) {
      const mid = datum + p.parapetHeight / 2;
      d.box(
        "roof.edge" + String(s),
        "Parapet",
        "beam",
        [0, mid, s * (p.depth / 2 - 0.085)],
        [width, p.parapetHeight, 0.17],
        opt,
      );
      d.box(
        "roof.end" + String(s),
        "Parapet",
        "beam",
        [s * (width / 2 - 0.085), mid, 0],
        [0.17, p.parapetHeight, p.depth - 0.34],
        opt,
      );
      // A continuous folded metal perimeter is legible over the tan
      // masonry, including at city distance. It stays inside the deck.
      const edge = datum + p.parapetHeight;
      const finish = d.random("roof.edge.order") < 0.24 ? "rail" : "metal";
      d.box("roof.coping" + String(s), "Coping", finish,
        [0, edge, s * (p.depth / 2 - 0.085)], [width + 0.036, 0.055, 0.206], opt);
      d.box("roof.returnCoping" + String(s), "Coping", finish,
        [s * (width / 2 - 0.085), edge, 0], [0.206, 0.055, p.depth - 0.376], opt);
    }
  }
  if (!gable) roofAccess(d, p, datum + 0.06);
  // Service risers follow each section separately. The stack originates inside
  // the roof, not on the roof centre line, so a sloping sheet always intersects.
  const pitch = width / p.sections;
  for (let i = 0; i < p.sections; i++) {
    const u = (i + 0.5 - p.sections / 2) * pitch;
    // Keep the plumbing runs within their own stair section, but allow
    // some maintenance layouts to collect the exhausts on one side.
    const section = "roof.services." + String(i),
      bank = d.random(section + ".bank"),
      spread = bank < 0.43 ? 0.62 : 0.78,
      handed = d.random(section + ".hand") < 0.5 ? -1 : 1;
    for (let k = 0; k < p.vents; k++) {
      const id = "roof.stack" + String(i) + "." + String(k),
        x = u + ((k + 0.5) / p.vents - 0.5) * pitch * spread;
      const z = handed * (bank < 0.43 || k % 2 === 0 ? 1 : -1) *
        p.depth * (0.092 + 0.085 * d.random(id + ".position"));
      const h = p.ventRise * (0.78 + 0.34 * d.random(id)),
        y = ridge - Math.abs(z) * Math.tan(a);
      // At distance collapse the narrow throat into the stack, retaining
      // the projecting zinc cap and the same overall height.
      const body = h + (d.level === 2 ? 0.113 : 0),
        stackWidth = 0.84 + 0.14 * d.random(id + ".width"),
        skin = d.random(id + ".reskin") < p.repairs * 0.66 ? "metal" : p.finish === "brick" ? "beam" : "stone";
      d.box(id, "Chimney", skin, [x, y + (body - 0.29) / 2, z], [stackWidth, body + 0.29, 0.58], opt);
      if (d.level < 2)
        d.box(
          id + ".throat",
          "VentilationSlot",
          "rail",
          [x, y + h + 0.06, z],
          [stackWidth - 0.08, 0.12, 0.49],
          opt,
        );
      d.box(id + ".cap", "ChimneyCap", "metal",
        [x, y + h + 0.15, z], [stackWidth + 0.19, 0.075, 0.74], opt);
    }
    if (!d.level && d.random("aerial" + String(i)) < p.aerials) {
      const id = "roof.aerial" + String(i),
        x = u + pitch * 0.26,
        z = p.depth * 0.27,
        y = ridge - Math.abs(z) * Math.tan(a);
      d.box(id, "Antenna", "rail", [x, y + 1.27, z], [0.034, 2.65, 0.034], opt);
      for (let k = 0; k < 3; k++)
        d.box(
          id + ".yagi",
          "AntennaRod",
          "metal",
          [x, y + 2.28 + k * 0.14, z],
          [1.12 - 0.2 * k, 0.029, 0.029],
          opt,
        );
    }
  }
  if (!d.level && p.guardHeight > 0)
    for (const s of [-1, 1]) {
      const z = s * (p.depth / 2 - 0.09),
        y = datum + (gable ? 0.09 : p.parapetHeight),
        h = p.guardHeight;
      const id = "roof.rail" + String(s);
      d.box(id, "Handrail", "rail", [0, y + h, z], [width, 0.032, 0.031], opt);
      const n = Math.ceil(width / 1.85);
      for (let i = 0; i <= n; i++)
        d.box(
          id + ".post" + String(i),
          "Baluster",
          "rail",
          [width * (i / n - 0.5), y + h / 2, z],
          [0.028, h + 0.07, 0.03],
          opt,
        );
    }
}

/** @param e - Front elevation carrying this compact stair.
 * @param p - Existing walk-up profile; no secondary construction seed.
 * @param section - Owner of this stair and its service hardware.
 * @param c - Signed centreline in metres.
 * @param top - Top of the wall, excluding coping and roof.
 * @returns Nothing. Adds visual stock only on the camera-side wall at local
 * world scale. Keep clear of the door swing, treads, address and first sill. */
function stairServices(e: Elevation, p: Block, section: string, c: number, top: number) {
  const x = p.coreWidth / 2;
  // The plinth projects 25 mm past the wall. Set the louvres INTO its
  // exposed face, not on a plane floating in front of the steps.
  for (const s of [-1, 1]) {
    const bay = section + (s < 0 ? ".left1" : ".right1");
    if (e.d.random(bay + ".vent") >= p.ventilation) continue;
    const u = c + s * (x + 0.52 * p.bayWidth);
    const id = bay + ".vent";
    e.box(section, id, "FoundationVent", "rail", u, p.plinth * 0.56, 0.035, 0.72, p.plinth * 0.34, 0.034);
    e.box(section, id + ".lip", "Louvre", "metal", u, p.plinth * 0.71, 0.055, 0.78, 0.036, 0.085);
  }
  // Locate the wall cabinet beneath the lowest ordinary (non-balcony)
  // sill. An older box has a single cover; a refurbished one has a split
  // door and wider hood. Neither can project over the approach.
  const wide = p.finish === "plaster";
  const meter = section + ".service", u = c + x + 0.63;
  const y = p.plinth + 0.39, w = wide ? 0.69 : 0.42;
  e.box(section, meter, "ServiceCabinet", "metal", u, y, 0.086, w, 0.49, 0.184);
  e.box(section, meter + ".lip", "DripCap", "rail", u, y + 0.25, 0.107, w + 0.065, 0.038, 0.237);
  if (wide) e.face(section, meter + ".seam", "PanelJoint", "rail", u, y, 0.18, 0.016, 0.45);

  if (p.roof !== "gable" || !p.pipes) return;
  // Connect the outlet to the actual rotated eave instead of ending at
  // the top of the walls. The exposed elbow overlaps both ends and stays
  // inside the existing roof overhang. Flat roofs use an internal drain.
  const id = section + ".drain0", axis = c - x + 0.05;
  const lip = top + 0.26 - p.overhang * Math.tan(p.pitch * Math.PI / 180);
  e.box(section, id, "Drainpipe", "metal", axis, (lip + 0.22) / 2, 0.05, 0.112, lip - 0.22, 0.112);
  e.box(section, id + ".head", "DrainInlet", "metal", axis, lip - 0.08,
    p.overhang / 2, 0.145, 0.12, p.overhang);
  e.box(section, id + ".shoe", "DrainOutlet", "metal", axis, 0.21, 0.15, 0.124, 0.14, 0.27, false, 0.44);
}

/** Repeated frontage. The bay number increases outwards from either side
 * of the stairwell. Balcony alignment is hashed by vertical stack, never by
 * floor. Feature-local strings keep other choices stable when a count changes.
 * @param pedestrianPrivacy - Scene programme for the primary face, independent of its relief geometry. */
function frontage(
  e: Elevation,
  p: Block,
  front: boolean,
  step: number,
  top: number,
  revealRows = 0,
  pedestrianPrivacy = false,
) {
  const { d } = e,
    side = front ? "front" : "rear";
  // The door, landing, stair lights and entrance control move together.
  // Shops always keep the street chart regardless of the stair elevation.
  const entrance = side === walkUpEntrySide(p);
  const shop = front ? walkUpGrocery(p) : undefined;
  for (let i = 0; i < p.sections; i++) {
    const c = walkUpAxis(p, i, step),
      section = side + ".s" + String(i);
    d.group(section, "ResidentialSection", e.at(c, p.plinth), "building");
    for (let f = 0; f < p.floors; f++) {
      const row = section + ".f" + String(f + 1),
        y = p.plinth + p.storeyHeight * f;
      d.group(row, "Storey", e.at(c, y), section);
      const reveal = f < revealRows;
      bay(e, p, row + ".core", c, p.coreWidth, f, entrance, false, false, false, 0, i + 1, reveal);
      const store = f === 0 && shop?.section === i ? shop : undefined;
      if (store) groceryFront(e, p, row, store);
      for (const sign of [-1, 1])
        for (let k = 0; k < p.bays; k++) {
          if (store?.hand === sign && k >= store.firstBay) continue;
          const name = (sign < 0 ? ".left" : ".right") + String(k + 1);
          const x = c + sign * (p.coreWidth / 2 + (k + 0.5) * p.bayWidth);
          const stack =
            k % p.interval === p.offset % Math.min(p.bays, p.interval) &&
            d.random(section + name) < (front ? p.frontRate : p.rearRate);
          bay(e, p, row + name, x, p.bayWidth, f, false, stack, false, false, 0, 1,
            reveal, front && pedestrianPrivacy);
          if (d.level === 0 && f === 0 && d.random(section + name + ".vent") < p.ventilation) {
            const id = section + name + ".vent",
              h = p.plinth * 0.31;
            e.box(section, id, "FoundationVent", "rail", x, p.plinth * 0.6, 0.04, 0.63, h, 0.04);
            for (let j = -2; j <= 2; j++)
              e.box(
                section,
                id + ".bars",
                "Louvre",
                "metal",
                x + j * 0.105,
                p.plinth * 0.6,
                0.066,
                0.016,
                h,
                0.018,
              );
          }
        }
      if (f && p.beltHeight > 0 && !d.level)
        e.box(row, row + ".belt", "BeltCourse", "mortar", c, y, 0.012, step, p.beltHeight, 0.032);
    }
    // The short wings leave a full service zone outside the 2.4 m
    // approach. Keep Models, single/pair entrances and Far unchanged.
    if (front && entrance && revealRows && pedestrianPrivacy && p.sections === 3 && p.bays === 1 &&
        p.startFloor > 1 && p.coreWidth >= 2.8 && p.canopyWidth <= 2.4)
      stairServices(e, p, section, c, top);
    if (d.level < 2)
      for (let k = 0; k < p.pipes; k++) {
        const x = c + (k ? 1 : -1) * (p.coreWidth / 2 + 0.046),
          id = section + ".drain" + String(k);
        // An octagonal downpipe silhouette from two crossing sections shares a
        // single material slot. Keep the simple square profile for Mid.
        const h = top - 0.2;
        e.box(section, id, "Drainpipe", "metal", x, 0.3 + h / 2, 0.092, 0.112, h, 0.112);
        if (!d.level) {
          d.box(
            id + ".fold",
            "Drainpipe",
            "metal",
            e.at(x, 0.3 + h / 2, 0.092),
            [0.112, h, 0.112],
            { parent: section, rotateY: e.yaw + Math.PI / 4 },
          );
          for (let f = 0; f < p.floors; f++)
            e.box(
              section,
              id + ".band" + String(f),
              "PipeClip",
              "rail",
              x,
              p.plinth + f * p.storeyHeight + 0.48,
              0.075,
              0.16,
              0.055,
              0.185,
            );
          e.box(
            section,
            id + ".shoe",
            "DrainOutlet",
            "metal",
            x,
            0.24,
            0.163,
            0.118,
            0.12,
            0.285,
            false,
            0.65,
          );
        }
      }
    if (!d.level && d.random(section + ".gas") < p.gasPipe) {
      // Stop across the doorway gap. End risers land behind the porch rather
      // than entering a clear opening or crossing the stair flight.
      for (const s of [-1, 1]) {
        if (shop?.section === i && shop.hand === s) continue;
        const run = (step - p.coreWidth) / 2;
        e.box(
          section,
          section + ".utility" + String(s),
          "ServicePipe",
          "light",
          c + (s * (p.coreWidth + run)) / 2,
          p.plinth + 0.26,
          0.075,
          run,
          0.052,
          0.055,
        );
      }
    }
  }
}

/** Return stacks fit between the two skins. Translate the whole opening field
 * only within its spare envelope; even the narrowest 3-window end retains
 * reveals on both sides. Blind ends get their own panel grid. */
function endWall(e: Elevation, p: Block, side: string) {
  const span = p.depth - 0.58,
    n = p.endWindows || p.courses,
    w = span / n;
  const shift = p.endWindows ? p.endOffset * Math.max(0, (w - p.endWidth) / 2 - 0.13) : 0;
  e.d.group(side, "EndWall", e.at(0, p.plinth), "building");
  for (let f = 0; f < p.floors; f++) {
    const row = side + ".f" + String(f + 1);
    e.d.group(row, "Storey", e.at(0, p.plinth + f * p.storeyHeight), side);
    for (let i = 0; i < n; i++) {
      // Keep panel boundaries fixed. Integrate the offset in the opening,
      // not by translating the wall itself or exposing the bore behind it.
      bay(
        e,
        p,
        row + ".bay" + String(i),
        w * (i + 0.5 - n / 2),
        w,
        f,
        false,
        false,
        true,
        !p.endWindows,
        shift,
      );
    }
  }
}

/** Produce just the requested worker stock. Provider preparation calls this
 * without live controls to measure three schedules; Models calls it once.
 * Optional mapped rooms replace both the occupied mass and its single bearing.
 * @param pedestrianPrivacy - World-only optical programme on the ordinary primary ground panes. */
export function survey(
  p: Block,
  seed: number,
  level: number,
  interactive = false,
  signal?: AbortSignal,
  streetRelief = false,
  pedestrianPrivacy = false,
): BuildingSurvey {
  const d = new Draft(level, seed, interactive);
  const step = walkUpSectionWidth(p),
    width = p.sections * step;
  const height = p.storeyHeight * p.floors,
    top = p.plinth + height;
  d.box(
    "base",
    "Foundation",
    "floor",
    [0, p.plinth / 2, 0],
    [width + 0.05, p.plinth, p.depth + 0.05],
    { solid: true },
  );
  // A closed backing core for the unmodelled rooms, inset to preserve recesses.
  // One conservative contact envelope includes the thin facade and its glazing.
  if (!p.interior) d.box(
    "occupied",
    "ExteriorWall",
    "stone",
    [0, p.plinth + height / 2, 0],
    [width - 0.56, height, p.depth - 0.58],
  );
  signal?.throwIfAborted();
  const revealRows = level === 2 && streetRelief ? streetRevealRows(p) : 0;
  frontage(new Elevation(d, 0, p.depth / 2), p, true, step, top, revealRows, pedestrianPrivacy);
  frontage(new Elevation(d, Math.PI, p.depth / 2), p, false, step, top);
  signal?.throwIfAborted();
  endWall(new Elevation(d, Math.PI / 2, width / 2), p, "east");
  endWall(new Elevation(d, -Math.PI / 2, width / 2), p, "west");
  crown(d, p, width, top);
  return {
    d,
    area: width * p.depth * p.floors,
    entries: p.interior ? installWalkUp(d,p,signal) : [],
    bearings: p.interior ? [] : [
      { id: "occupied", center: [0, p.plinth + height / 2, 0], size: [width, height, p.depth] },
    ],
  };
}
