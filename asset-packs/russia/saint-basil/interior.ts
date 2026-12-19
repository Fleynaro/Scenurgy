import { fitWell, flight } from "@scenurgy/buildings-pack/architecture";
import type { V } from "@scenurgy/buildings-pack/houses/draft";
import type { GalleryCameraLocation } from "@scenurgy/asset-sdk";
import { arch, Bay, orbit, medallion } from "../church/stonework";
import { portal, steps } from "../church/openings";
import { lining } from "../interiors/lining";
import type { Cathedral } from "./crowns";
import type { SaintBasil } from "./parameters";

/** @param s - Worker-owned masonry schedule. @param c - Detached tower footing.
 * @param r - Circumradius. @returns Start height of the sealed upper shaft.
 * A short flight reaches an independent chamber under the bell structure. */
export function bellVestibule(s: Cathedral, c: V, r: number) {
  const { d } = s,
    h = 3.55,
    width = 2 * r * Math.sin(Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const yaw = (i * Math.PI) / 4;
    const face = new Bay(d, orbit(c, yaw, r * Math.cos(Math.PI / 8), 0.84), yaw);
    const id = "belfry.room" + String(i);
    d.group(id, "Vestibule", face.origin, "belfry");
    const holes = [];
    if (!i) {
      holes.push(portal(s, face, id, id + ".entry", width, h));
      steps(s, face.offset(0, -0.84), id, id + ".steps", width - 0.22, 0.84, 1.3);
      s.entries?.push({ id: id + ".threshold", position: face.origin, yaw });
    }
    lining(face, id, width, h, 0.32, holes);
  }
  return h + 0.84;
}

/** @param s - Current stonework. @param e - Centre of the vertical field.
 * @param key - Wall owner. @param r - Clear radius inside the ceramic rim.
 * @returns Nothing. A distinct eight-petal glazed relief repeats the pavement
 * pattern. Each convex kite uses local wall coordinates, with no light map. */
function flower(s: Cathedral, e: Bay, key: string, r: number) {
  const { d } = s;
  medallion(s, e, key, key + ".disc", "Mosaic", "stone", r, r, 0.024, 0, true);
  for (let i = 0; i < 8; i++) {
    const yaw = (i * Math.PI) / 4;
    const at = (a: number, t: number) => e.at(Math.sin(a) * r * t, Math.cos(a) * r * t, 0.039);
    d.face(
      key + ".petal",
      "Mosaic",
      i % 2 ? "wall" : "accent",
      [e.nx, 0, e.nz],
      [at(yaw, 0.09), at(yaw - 0.32, 0.45), at(yaw, 0.92), at(yaw + 0.32, 0.45)],
      { parent: key },
    );
  }
  medallion(s, e, key, key + ".boss", "Mosaic", "metal", 0.12 * r, 0.12 * r, 0.047, 0, true);
}

/** @param s - Current site. @param id - Stable chapel identity.
 * @param c - Centre at gallery datum. @param a - Apothem in metres.
 * @param doors - Facet indices which admit passage, clockwise from +Z.
 * @returns Nothing. Octagonal proportions follow the corresponding drum.
 * Solid walls keep the patterned bands above every opening. */
function oratory(s: Cathedral, id: string, c: V, a: number, doors: readonly number[]) {
  const { d, q, controls: p } = s;
  d.group(id, "SideChapel", c, "podium");
  const span = 2 * a * Math.tan(Math.PI / 8),
    h = p.arcade - 0.18;
  const passage = Math.min(2.42, span - 0.36);
  const spring = Math.min(h * 0.58, 2.56);
  for (let i = 0; i < 8; i++) {
    const yaw = (i * Math.PI) / 4;
    const face = new Bay(d, orbit(c, yaw, a, 0), yaw);
    const key = id + ".facet" + String(i);
    d.group(key, "ChurchBay", face.origin, id);
    const door = doors.includes(i);
    lining(face, key, span, h, 0.245, door ? [{ x: 0, y: 0, w: passage, h: spring }] : [], "light");
    // Two opposed charts keep the intrados visible on the return route.
    for (const side of [-1, 1]) {
      const e = side === 1 ? face : new Bay(d, face.at(0, 0, -0.245), yaw + Math.PI);
      const w = side === 1 ? span : span - 0.21;
      const stone = side === 1 ? "wall" : "stone";
      e.box(key, key + ".band", "Cornice", "accent", 0, h - 0.31, 0.018, w, 0.19, 0.05);
      if (door) {
        if (q)
          medallion(
            s,
            e.offset(0, spring),
            key,
            key + ".fan",
            "Mosaic",
            "accent",
            passage / 2,
            0.77,
            0.019,
            p.arch,
          );
        arch(
          s,
          e.offset(0, spring),
          key,
          key + ".hood",
          "VaultPanel",
          stone,
          passage / 2,
          0.77,
          0.07,
          0.124,
          p.arch,
          0.082,
        );
        for (const sign of [-1, 1])
          e.box(
            key,
            key + ".trim",
            "DoorJamb",
            stone,
            sign * (passage / 2 + 0.065),
            spring / 2,
            0.024,
            0.13,
            spring,
            0.096,
            true,
          );
      } else if (q) {
        if (q >= 2 || doors.length === 4) flower(s, e.offset(0, h * 0.53), key, w * 0.28);
        e.box(key, key + ".plinth", "Coping", stone, 0, 0.32, 0.018, w, 0.64, 0.075);
        e.box(key, key + ".foot", "Coping", "accent", 0, 0.67, 0.042, w, 0.073, 0.077);
        arch(
          s,
          e.offset(0, h * 0.53),
          key,
          key + ".roundel",
          "Mosaic",
          "accent",
          w * 0.28,
          w * 0.28,
          0.042,
          0.084,
          0,
          0,
          true,
        );
      }
    }
    // The eight-point pavement is flush visual inlay over the same deck.
    // Shared vertices alternate a deep and a shallow radius at each spoke.
    for (const sign of [-1, 1]) {
      d.face(
        id + ".star",
        "StarInlay",
        i % 2 ? "wall" : "accent",
        [0, 1, 0],
        [
          orbit(c, 0, 0, 0.008),
          orbit(c, yaw, a * 0.72, 0.008),
          orbit(c, yaw + (sign * Math.PI) / 8, a * 0.32, 0.008),
        ],
        { parent: id },
      );
    }
  }
}

/** @param s - Cathedral draft. @param half - Half-width of the fitted podium.
 * @returns Nothing. The raised gallery and undercroft share a real open well
 * between the inner sanctuary and the western chapel. The stairs use the
 * same station transform as the four disjoint pieces of the deck. */
export function galleryFloor(s: Cathedral, half: number) {
  const { d, controls: p } = s,
    span = 2 * half,
    floor = 0.18,
    rise = p.plinth - floor;
  const opts = { parent: "podium", solid: true };
  d.box("podium.base", "Foundation", "floor", [0, floor / 2, 0], [span, floor, span], opts);
  d.box(
    "podium.ceiling",
    "RoofDeck",
    "light",
    [0, p.plinth + p.arcade - 0.09, 0],
    [span, 0.18, span],
    opts,
  );
  const well = fitWell(rise, 6, 2.52),
    x = -0.55 * p.spacing,
    z = well.length / 2;
  const a = x - well.width / 2,
    b = x + well.width / 2;
  const y = p.plinth - 0.08;
  for (const sign of [-1, 1]) {
    const w = sign < 0 ? half + a : half - b;
    d.box(
      "podium.flank" + String(sign),
      "FloorSlab",
      "floor",
      [sign * (half - w / 2), y, 0],
      [w, 0.16, span],
      opts,
    );
    d.box(
      "podium.bridge" + String(sign),
      "FloorSlab",
      "floor",
      [x, y, (sign * (half + z)) / 2],
      [well.width, 0.16, half - z],
      opts,
    );
  }
  for (const [name, base, up] of [
    ["crypt", floor, rise],
    ["ambulatory", p.plinth, undefined],
  ] as const) {
    d.group(name, "GalleryWing", [x, base, z], "podium");
    flight(d, name, well, up, (u, v, t) => [x + u, base + v, z - t]);
  }
  // A four-by-four pier grid leaves an open central procession. The outer
  // two rows support the gallery returns. Keep spring lines above headroom.
  const pitch = half * 0.48;
  const h = rise - 0.16,
    cap = Math.min(1.05, h - 2.27);
  for (let i = 0; i < 4; i++) {
    const u = (i - 1.5) * pitch;
    for (let j = 0; j < 4; j++) {
      const v = (j - 1.5) * pitch;
      const id = "crypt.post" + String(4 * i + j);
      d.box(id, "Column", "wall", [u, floor + h / 2, v], [1.14, h, 1.14], {
        parent: "crypt",
        solid: true,
      });
      d.box(id + ".base", "Coping", "stone", [u, floor + 0.21, v], [1.31, 0.42, 1.31], {
        parent: "crypt",
      });
      d.box(
        id + ".abacus",
        "Capital",
        "stone",
        [u, floor + h - cap - 0.14, v],
        [1.32, 0.28, 1.32],
        { parent: "crypt" },
      );
      for (const dir of [0, 1]) {
        if (dir ? j === 3 : i === 3) continue;
        const e = new Bay(
          d,
          [u + (dir ? 0 : pitch / 2), floor + h - cap - 0.14, v + (dir ? pitch / 2 : 0)],
          (dir * Math.PI) / 2,
        );
        arch(
          s,
          e,
          "crypt",
          id + ".vault",
          "VaultPanel",
          "stone",
          (pitch - 1.14) / 2,
          cap,
          0.51,
          0.19,
          p.arch,
          1.02,
        );
      }
    }
  }
  oratory(s, "crossing", [0, p.plinth, 0], 0.28 * p.spacing, [0, 2, 4, 6]);
  for (let i = 0; i < 8; i++) {
    const odd = i % 2;
    const centre = orbit(
      [0, p.plinth, 0],
      (i * Math.PI) / 4,
      p.spacing * (odd ? p.diagonal : 1),
      0,
    );
    // Each satellite opens towards both the central walk and outer gallery.
    // Keep a full passage between the rear of a large chapel and the facade.
    const width = odd ? 0.149 * p.spacing : Math.min(0.194 * p.spacing, half - p.spacing - 1.65);
    oratory(s, "oratory" + String(i), centre, width, [i, (i + 4) % 8]);
  }
}

/** @param p - Fitted centreline dimensions.
 * @returns Eye-level views in the crossing and the lower vaulted chamber. */
export function views(p: SaintBasil): readonly GalleryCameraLocation[] {
  return [
    {
      id: "crossing",
      label: "Crossing",
      description: "Axial chapel and star pavement",
      eye: [0.072 * p.spacing, p.plinth + 1.62, 0.222 * p.spacing],
      target: [0, p.plinth + 1.43, -0.14 * p.spacing],
      fov: 1.55,
      owners: ["crossing.star"],
    },
    {
      id: "crypt",
      label: "Undercroft",
      description: "Piers below the gallery",
      eye: [1, 1.78, p.spacing * 0.86],
      target: [-2, 1.95, -p.spacing],
      fov: 1.46,
      owners: ["crypt.post5"],
    },
  ];
}
