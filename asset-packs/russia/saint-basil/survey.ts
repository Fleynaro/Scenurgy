import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import { Draft, type V } from "@scenurgy/buildings-pack/houses/draft";
import { arch, Bay, orbit, medallion, hip } from "../church/stonework";
import { lancet, steps, portal } from "../church/openings";
import { galleryFloor } from "./interior";
import { lining, type Opening } from "../interiors/lining";
import { type SaintBasil, stonePins } from "./parameters";
import { central, bell, chapel, compass } from "./chapels";
import { tent, type Cathedral } from "./crowns";

/** Paired open arches spring from three built-up piers over the actual
 * flight of stairs. The middle pier sits on the stair, not on thin air.
 * @param e - Outside chart of the upper landing; +Z descends.
 * @param run - Horizontal reach from the main facade.
 * @param id - Occurrence of the pavilion and both hinged leaves. */
function approach(s: Cathedral, e: Bay, id: string, run: number) {
  const { d, controls: p, q } = s,
    h = p.plinth + p.arcade + 0.41,
    w = 7.2;
  d.group(id, "Narthex", e.origin, "building");
  const mouth = e.offset(0, p.plinth);
  const clear = portal(s, mouth, id, id + ".portal", w, p.arcade);
  if (p.interior)
    s.entries?.push({ id: id + ".threshold", position: mouth.origin, yaw: mouth.yaw });
  steps(s, e, id, id + ".stairs", w - 0.46, p.plinth, 1.8);
  // Tie horizontal shares to the actual stair pitch. A small overlap down
  // into the stock avoids a floating fillet when a riser is inserted.
  const n = Math.ceil(p.plinth / p.stairs),
    t = p.plinth / n;
  const floor = (z: number) => p.plinth - t * Math.max(0, Math.ceil((z - 1.8) / 0.33));
  const front = e.offset(0, 0, run),
    spring = h - 2.65;
  for (const u of [-w * 0.45, 0, w * 0.45]) {
    const x = u === 0 ? 0.31 : 0.84;
    const y = floor(run + x * 0.5),
      high = spring - y;
    const post = front.offset(u, y),
      key = id + ".pier" + String(Math.sign(u) + 1);
    post.box(id, key, "Column", "stone", 0, high / 2, 0, x, high, x, true);
    if (q) {
      for (const f of [0.14, 0.43, 0.82, 0.98]) {
        post.box(id, key + ".belt", "Capital", "light", 0, high * f, 0, x * 1.24, 0.28, x * 1.24);
      }
      if (u !== 0)
        for (const f of [0.28, 0.62]) {
          post.face(
            id,
            key + ".frame",
            "Mosaic",
            "wall",
            0,
            high * f,
            x * 0.5 + 0.02,
            x * 0.79,
            high * 0.205,
          );
          post.face(
            id,
            key + ".tile",
            "Mosaic",
            "light",
            0,
            high * f,
            x * 0.5 + 0.04,
            x * 0.59,
            high * 0.17,
          );
        }
    }
  }
  for (const k of [-1, 1]) {
    const pylon = front.offset(k * w * 0.225, spring);
    arch(s, pylon, id, id + ".arch", "Moulding", "stone", 1.33, 1.78, 0.413, 0.39, 0.03, 0.816);
    if (q) arch(s, pylon, id, id + ".archline", "Fillet", "wall", 1.48, 1.94, 0.44, 0.11, 0.03);
    // Two structural cheeks climb beside the flight, each with its own
    // diagonal trim following the true run, even at non-default risers.
    const x = k * w * 0.452,
      tip = 1.8 + n * 0.33;
    d.beam(
      id + ".side",
      "WallPier",
      "wall",
      e.at(x, p.plinth + 0.56, 1.8),
      e.at(x, 0.56, tip),
      0.75,
      0.5,
      { parent: id },
    );
    d.beam(
      id + ".coping",
      "Coping",
      "light",
      e.at(x, p.plinth + 0.96, 1.8),
      e.at(x, 0.96, tip),
      0.13,
      0.56,
      { parent: id },
    );
    e.box(id, id + ".beam", "Cornice", "light", x, h - 0.52, run / 2, 0.7, 0.72, run);
    e.box(
      id,
      id + ".back",
      "Column",
      "wall",
      x,
      p.plinth + p.arcade / 2,
      0.31,
      0.7,
      p.arcade,
      0.65,
      true,
    );
  }
  front.box(id, id + ".frieze", "Cornice", "wall", 0, h - 0.56, 0, w, 0.83, 0.76);
  front.box(id, id + ".crown", "Cornice", "light", 0, h - 0.19, 0, w + 0.35, 0.31, 0.94);
  if (q >= 2) {
    // A polychrome dentilled eaves course continues across each vault.
    for (let i = -11; i <= 11; i++) {
      front.box(
        id,
        id + ".dentil",
        "Dentil",
        "stone",
        i * 0.295,
        h - 0.49,
        0.39,
        0.165,
        0.15,
        0.096,
      );
    }
    for (const k of [-1, 1]) {
      const post = front.offset(k * w * 0.45, 0);
      post.box(id, id + ".cap", "Capital", "light", 0, spring - 0.07, 0.03, 1.18, 0.28, 1.12);
      post.box(id, id + ".lowercap", "Capital", "wall", 0, spring - 0.27, 0.021, 1.03, 0.114, 1.06);
    }
  }
  const center = e.at(0, h, run / 2);
  d.box(id + ".lid", "RoofDeck", "light", center, [w + 0.7, 0.33, run + 1.1], { parent: id });
  tent(s, id, orbit(center, 0, 0, 0.17), Math.SQRT1_2 * (w + 0.72), p.porch, "roof", 4);
  return clear;
}

/** @param e - Outside face of the stone plinth. The stair occupies an
 * actual break in the sequence of windows and blind basement arches. */
function elevation(s: Cathedral, e: Bay, id: string, width: number, entry: number | null) {
  const { q, d, controls: p } = s;
  const bay = width / p.bays;
  d.group(id, "Facade", e.origin, "podium");
  const y = p.plinth,
    z = p.arcade;
  const holes: Opening[] = [];
  for (const t of [y - 0.29, y + 0.26, y + z - 0.36])
    if (p.interior && entry !== null && t === y + 0.26) {
      // The lime belt runs at shin height. Stop it at both porch jambs.
      for (const sign of [-1, 1]) {
        const len = width / 2 - sign * entry - 2;
        e.box(
          id,
          id + ".belt",
          "Cornice",
          "light",
          (sign * (width - len)) / 2,
          t,
          0.092,
          len,
          0.23,
          0.35,
        );
      }
    } else e.box(id, id + ".belt", "Cornice", "light", 0, t, 0.092, width, 0.23, 0.35);
  for (let i = 0; i < p.bays; i++) {
    const x = (i + 0.5 - p.bays / 2) * bay,
      root = id + ".bay" + String(i);
    if (entry !== null && Math.abs(x - entry) < 3.65 + bay * 0.29) continue;
    const v = e.offset(x, 0),
      r = bay * 0.363;
    d.group(root, "ChurchBay", v.origin, id);
    if (q) {
      const spring = v.offset(0, y * 0.54);
      v.box(
        root,
        root + ".shutter",
        "DoorPanel",
        "wall",
        0,
        y * 0.292,
        0.038,
        bay * 0.754,
        y * 0.5,
        0.071,
      );
      medallion(s, spring, root, root + ".field", "Tympanum", "wall", r, y * 0.315, 0.072);
      arch(
        s,
        spring,
        root,
        root + ".moulding",
        "Moulding",
        "stone",
        r,
        y * 0.315,
        0.161,
        0.17,
        p.arch,
        q >= 3 ? 0.162 : 0,
      );
      v.box(
        root,
        root + ".post",
        "Pilaster",
        "wall",
        -bay / 2,
        y * 0.48,
        0.07,
        bay * 0.165,
        y * 0.96,
        0.3,
      );
    }
    const clear = r * 1.88,
      height = z * 0.58;
    lancet(s, v.offset(0, y + z * 0.27), root, root + ".window", clear, height, true);
    // Only the rectangular stem is clear under the ceramic fan.
    if (p.interior)
      holes.push({
        x,
        y: z * 0.27,
        w: clear,
        h: height - Math.min(clear * 0.5 * (1 + p.arch * 0.65), height * 0.39),
      });
    if (q >= 2) {
      v.box(
        root,
        root + ".spandrel",
        "Mosaic",
        "light",
        0,
        y + z * 0.156,
        0.063,
        bay * 0.87,
        z * 0.15,
        0.132,
      );
      v.face(
        root,
        root + ".frame",
        "Mosaic",
        "wall",
        0,
        y + z * 0.156,
        0.142,
        bay * 0.77,
        z * 0.115,
      );
      v.face(
        root,
        root + ".enamel",
        "Mosaic",
        "stone",
        0,
        y + z * 0.156,
        0.155,
        bay * 0.71,
        z * 0.092,
      );
      v.box(
        root,
        root + ".shaft",
        "Column",
        "stone",
        bay * 0.47,
        y + z * 0.55,
        0.096,
        0.154,
        z * 0.67,
        0.24,
      );
    }
  }
  return holes;
}

/** @param p - Complete validated dimensional drawing, +Y up and +Z at the
 * blue and ivory head. Rotating an asset places the whole compass at once.
 * @param level - Distance, never a material or frame-level quality setting.
 * @param seed - Deterministic stock variation. @param interactive - Enable movable leaves.
 * @param signal - Worker cancellation. @param quality - Inspection tessellation.
 * @returns Measured chambers or the sealed exterior with its inspection controls. */
export function surveySaintBasil(
  p: SaintBasil,
  seed: number,
  level: number,
  interactive = false,
  signal?: AbortSignal,
  quality: GalleryGeometryQuality = "standard",
): BuildingSurvey {
  signal?.throwIfAborted();
  const tier = { eco: 2, standard: 3, high: 4, ultra: 5 }[quality];
  if (!tier || ![0, 1, 2].includes(level)) throw Error("Invalid cathedral geometry request");
  const d = new Draft(level, seed, interactive),
    q = level ? 2 - level : tier;
  const bearings: BuildingSurvey["bearings"][number][] = [];
  const entries: BuildingSurvey["entries"][number][] = [];
  const s: Cathedral = { d, controls: p, q, p: stonePins(p), bearings, entries };
  const floor = p.plinth + p.arcade;
  // A major tower and its diagonal neighbour are 45° apart. Reserve
  // both projecting hood courses and the widest part of a low chapel
  // head before allocating the two shafts. Scale them as a pair instead
  // of losing one or moving its axis when a user compresses the plan.
  const leg = p.spacing * p.diagonal * Math.SQRT1_2;
  const separation = Math.hypot(leg, p.spacing - leg);
  const envelope = Math.max(1.12, p.capRadius * (0.76 + 0.38 * p.swelling) * (1 + 0.4 * p.flute));
  const widthScale = Math.min(p.breadth, (separation - 0.15) / (5.83 * 1.06 + 3.78 * envelope));
  const maj = 5.83 * widthScale,
    min = 3.78 * widthScale;
  const half = p.spacing + maj * 0.958;
  const square: V = [0, floor, 0];
  const width = half * 2;
  const core: V = [0, p.plinth + p.arcade / 2, 0],
    size: V = [width, p.arcade, width];
  d.group("podium", "GalleryWing", [0, 0, 0], "building");
  if (p.interior) galleryFloor(s, half);
  else {
    d.box("podium.base", "Foundation", "floor", [0, p.plinth / 2, 0], [width, p.plinth, width], {
      parent: "podium",
      solid: true,
    });
    d.box("podium.core", "ExteriorWall", "wall", core, size, { parent: "podium" });
    bearings.push({ id: "podium.core", center: core, size });
  }
  hip(s, "podium", square, width, width, 1.49);
  // Two successive western approaches: one faces the long northern facade
  // with the white-chevron tower; the other turns the corner onto its return.
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2,
      e = new Bay(d, orbit([0, 0, 0], angle, half, 0), angle);
    const gate = i === 0 ? half * 0.66 : i === 1 ? -half * 0.66 : null;
    const wall = "gallery" + String(i);
    const holes = elevation(s, e, wall, width, gate);
    if (gate !== null) {
      const door = approach(s, e.offset(gate, 0), "porch" + String(i), 6.7);
      holes.push({ ...door, x: gate });
    }
    if (p.interior) {
      lining(e, wall, width, p.plinth - 0.16, 0.44, []);
      lining(e.offset(0, p.plinth), wall, width, p.arcade, 0.36, holes);
    }
  }
  central(s, square);
  for (let i = 0; i < compass.length; i++) {
    signal?.throwIfAborted();
    const plan = compass[i];
    if (!plan) throw Error("Incomplete compass");
    const [name, coat] = plan,
      major = i % 2 === 0;
    const rise = major
      ? p.mainRise + (i === 2 ? p.westRise : i === 6 ? p.eastRise : i === 4 ? 0.72 : 0)
      : p.minorRise;
    // Contain adjacent crowns in their bays for exaggerated width edits;
    // skip no axial or diagonal tower when a later addition is omitted.
    const a = (Math.PI * i) / 4,
      position = orbit(square, a, major ? p.spacing : p.diagonal * p.spacing, 0);
    chapel(s, name, position, major ? maj : min, rise, coat, major);
  }
  if (p.chapel)
    chapel(
      s,
      "basil",
      [-half * 0.835, floor, half * 0.835],
      Math.min(3.04 * widthScale, ((half * 0.835 - leg) * Math.SQRT2) / envelope - min - 0.1),
      6.8,
      { layers: ["rail", "roof", "metal"], zig: true },
      false,
    );
  if (p.belfry) bell(s, [-half - 4.43 - p.bellGap, 0, -half * 0.62]);
  signal?.throwIfAborted();
  return { d, bearings, entries, area: width * width };
}
