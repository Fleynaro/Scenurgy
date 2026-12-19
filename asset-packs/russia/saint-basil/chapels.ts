import { rotation } from "@scenurgy/buildings-pack/houses/mesh";
import type { Finish, V } from "@scenurgy/buildings-pack/houses/draft";
import { arch, Bay, medallion, orbit, turn } from "../church/stonework";
import { bellVestibule } from "./interior";
import { lancet } from "../church/openings";
import { onion, tent, type Cathedral, type Enamel } from "./crowns";

/** The four axial churches alternate with much lower diagonal ones. These
 * are independent sockets: the pattern and colour follow the compass bay
 * even if a later addition is omitted or the cross axis stretched. */
export const compass: readonly (readonly [string, Enamel])[] = [
  ["north", { layers: ["beam", "panel"] }],
  ["northwest", { layers: ["metal", "roof"], quilt: true }],
  ["west", { layers: ["rail", "roof"], quilt: true }],
  ["southwest", { layers: ["roof", "accent"], twist: 1.5 }],
  ["south", { layers: ["rail", "panel"], zig: true }],
  ["southeast", { layers: ["roof", "metal"], twist: -1.6 }],
  ["east", { layers: ["roof", "metal"], twist: 1.42 }],
  ["northeast", { layers: ["accent", "rail"], twist: -1.5 }],
];

/** @param r - Circumradius at the impost. Fabricate repeated red gables
 * with limestone outlined lips and a smaller coloured lunette. Below the
 * near tier keep the outer white edge rather than a flat band of paint. */
function scallops(s: Cathedral, id: string, c: V, r: number, h: number, n: number, inner: Finish) {
  const { d, q, controls: p } = s;
  const right = r * Math.sin(Math.PI / n),
    face = r * Math.cos(Math.PI / n);
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n;
    const e = new Bay(d, orbit(c, a, face, 0), a);
    const t = Math.min(h, right) * 0.135 * p.lines;
    medallion(s, e, id, id + ".shell", "Tympanum", "wall", right, h, 0, 0.17);
    arch(
      s,
      e,
      id,
      id + ".lace",
      "Moulding",
      "light",
      right - t,
      h - t,
      0.045,
      t,
      0.17,
      q >= 4 ? 0.31 : 0,
    );
    if (q < 2) continue;
    medallion(s, e, id, id + ".field", "Lunette", inner, right * 0.62, h * 0.63, 0.035, 0.24);
    arch(s, e, id, id + ".rim", "Moulding", "light", right * 0.58, h * 0.62, 0.065, t * 0.51, 0.24);
    if (q >= 4)
      medallion(
        s,
        e.offset(0, h * 0.23),
        id,
        id + ".pin",
        "Mosaic",
        "metal",
        t * 0.67,
        t * 0.67,
        0.068,
        0,
        true,
      );
  }
}

/** @param c - Grade of one octagonal chamber.
 * A box on each opposite pair of facets exactly fills the solid octagon:
 * every point lies between the centre and a face. Tapered tier contacts
 * follow their upper (inscribed) profile. The real bell arch stays open.
 * These contacts are cheap O(1) features, not individual triangle proxies. */
function occupied({ d, bearings }: Cathedral, id: string, c: V, r: number, h: number, top = r) {
  const key = id + ".shaft",
    radius = Math.min(r, top);
  turn(
    d,
    id,
    key,
    "ExteriorWall",
    "wall",
    c,
    [
      [0, r],
      [h, top],
    ],
    8,
  );
  for (let i = 0; i < 4; i++) {
    bearings.push({
      id: key,
      center: orbit(c, 0, 0, h / 2),
      size: [2 * radius * Math.sin(Math.PI / 8), h, 2 * radius * Math.cos(Math.PI / 8)],
      orientation: rotation({ rotateY: (i * Math.PI) / 4 }),
    });
  }
}

/** @param c - Base of an octagonal wall.
 * Keep the characteristic white chevrons and folded pilaster ribbons in
 * their own facet frame so a wider shaft never displaces them off the wall. */
function arcade(
  s: Cathedral,
  id: string,
  c: V,
  r: number,
  h: number,
  kind: "principal" | "minor" | "spire" | "bell",
) {
  const { d, q, controls: p } = s;
  const principal = kind === "principal",
    crown = kind === "spire",
    small = kind === "minor";
  const band = (key: string, y: number, t: number, span: number, role: Finish = "light") => {
    turn(
      d,
      id,
      id + "." + key,
      "Cornice",
      role,
      c,
      [
        [y, r * span],
        [y + t, r * span],
      ],
      8,
    );
  };
  const foot = h * 0.12,
    head = h * (principal ? 0.76 : 0.79),
    trim = p.lines * r * 0.03;
  occupied(s, id, c, r, principal ? head + 0.28 : h);
  band("foot", foot - 0.1, 0.21, 1.058);
  band("coping", head, 0.34, 1.055);
  if (q) {
    band("shelf", foot + 0.37, 0.42, 1.03, "stone");
    band("seat", head - 0.36, 0.15, 1.027);
    band("lip", head + 0.45, 0.12, 1.025);
  }
  const w = 2 * Math.sin(Math.PI / 8) * r,
    length = head - foot;
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4;
    const e = new Bay(d, orbit(c, a, r * Math.cos(Math.PI / 8), foot), a);
    const key = id + ".facet" + String(i);
    const t = Math.min(trim, w * 0.045);
    const detail = !small && (q >= 2 || principal || crown);
    // The angular ribs meet on each corner. Do not duplicate the next
    // facet's post; the two intersecting charts share a single pier.
    if (q)
      e.box(
        id,
        id + ".pier",
        "Pilaster",
        crown ? "light" : "wall",
        -w * 0.5,
        length * 0.5,
        0.03,
        t * 2.3,
        length,
        0.31,
      );
    if (detail) {
      const strip = (u: number, v: number, b: number, j: number) => {
        if (q < 2) {
          // Distant limework keeps its distinctive converging stripes at
          // two triangles per line. Never discard the aperture beneath it.
          const dx = w * (b - u),
            dy = (j - v) * length;
          const scale = (t * 0.5) / Math.hypot(dx, dy),
            x = -dy * scale,
            y = dx * scale;
          const a = u * w,
            bottom = v * length,
            z = b * w,
            top = j * length;
          d.face(
            id + ".ribbon",
            "Fillet",
            "light",
            [e.nx, 0, e.nz],
            [
              e.at(a - x, bottom - y, 0.108),
              e.at(z - x, top - y, 0.108),
              e.at(z + x, top + y, 0.108),
              e.at(a + x, bottom + y, 0.108),
            ],
            { parent: id },
          );
          return;
        }
        d.beam(
          id + ".ribbon",
          "Fillet",
          "light",
          e.at(w * u, v * length, 0.114),
          e.at(w * b, j * length, 0.114),
          t,
          t,
          { parent: id },
        );
      };
      for (const k of [-1, 1]) {
        if (principal) {
          strip(0.48 * k, 0.94, 0.268 * k, 0.08);
          strip(0.268 * k, 0.08, 0.13 * k, 0.94);
          strip(0.13 * k, 0.94, 0, 0.94);
          strip(0.38 * k, 0.91, 0.18 * k, 0.91);
        } else if (crown) {
          if (q < 2) continue;
          for (let j = 1; j < 13; j += 2)
            e.box(
              id,
              id + ".rustication",
              "Dentil",
              "wall",
              k * 0.464 * w,
              (j * length) / 13,
              0.182,
              t * 3.3,
              length / 13,
              0.17,
            );
        } else {
          strip(0.39 * k, 0.15, 0.39 * k, 0.89);
          strip(0.39 * k, 0.89, 0, 0.89);
        }
      }
    }
    // Hidden sides of each satellite still carry their apertures: they can
    // become exposed when the spacing or roof heights are changed.
    if (!small && (q || crown || principal)) {
      const height = length * (principal ? 0.47 : 0.55),
        width = w * p.lights * (principal ? 0.74 : 1);
      lancet(
        s,
        e.offset(0, length * (principal ? 0.12 : 0.2)),
        id,
        key + ".opening",
        width,
        height,
        small,
      );
    }
    if (!small && q >= 3) {
      const center = e.offset(0, length * 0.83, 0.16);
      medallion(
        s,
        center,
        id,
        id + ".rosette",
        "Mosaic",
        crown ? "accent" : "wall",
        w * 0.067,
        w * 0.067,
        0.015,
        0,
        true,
      );
      arch(
        s,
        center,
        id,
        id + ".rosettelip",
        "Fillet",
        "light",
        w * 0.066,
        w * 0.066,
        0.023,
        t * 0.48,
        0,
        0,
        true,
      );
    }
  }
  if (kind === "bell") return;
  if (small) {
    // Diagonal chapels are recognisable below their drums, too: glazed
    // hoods and stacked red scallops replace the axial piers and chevrons.
    const n = q ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const key = id + ".course" + String(i),
        base = foot + (length / n) * i;
      const a = orbit(c, 0, 0, base);
      d.group(key, "Octagon", a, id);
      const w = r * (1.116 - 0.017 * i);
      turn(
        d,
        key,
        key + ".skirt",
        "RoofPlane",
        "roof",
        a,
        [
          [0, w],
          [(length / n) * 0.82, r * 0.967],
        ],
        8,
      );
      scallops(s, key, a, w + 0.03, (length / n) * 0.85, 8, "wall");
    }
  }

  const y = head + 0.23;
  const front = id + ".front";
  if (principal) {
    // The transition is a stepped shoulder, not a tall brick rectangle
    // behind a painted arch. The sloping flashing stays exposed between
    // the individual limestone springers.
    const from = orbit(c, 0, 0, y);
    occupied(s, front, from, r * 0.746, h - y);
    turn(
      d,
      front,
      front + ".shoulder",
      "RoofPlane",
      "roof",
      from,
      [
        [0, r * 1.012],
        [(h - y) * 0.64, r * 0.724],
      ],
      8,
    );
    scallops(s, front, from, r * 1.035, (h - y) * 0.7, 8, "wall");
    const inner = front + ".upper";
    const start = orbit(c, 0, 0, y + 0.48 * (h - y));
    d.group(inner, "Octagon", start, front);
    scallops(s, inner, start, r * 0.788, (h - y) * 0.56, 16, "roof");
    turn(
      d,
      front,
      front + ".belt",
      "Cornice",
      "light",
      c,
      [
        [h - 0.46, r * 0.758],
        [h - 0.22, r * 0.758],
      ],
      8,
    );
    return;
  }
  scallops(s, front, orbit(c, 0, 0, y), r * 1.024, h - y, 8, crown ? "roof" : "wall");
}

/** @param c - Position at the common podium; the drum, its glazing, cap
 * and gold finial belong to the particular chapel, not to the building. */
export function chapel(
  s: Cathedral,
  id: string,
  c: V,
  r: number,
  h: number,
  coat: Enamel,
  major: boolean,
) {
  const { d, controls: p, q } = s;
  d.group(id, "SideChapel", c, "building");
  d.group(id + ".front", "Facade", c, id);
  arcade(s, id, c, r, h, major ? "principal" : "minor");
  const top = orbit(c, 0, 0, h - 0.25),
    drum = id + ".drum",
    w = r * 0.668,
    rise = r * (major ? 0.77 : 0.62);
  if (major) {
    // Distinct blue-green cornices under the visible brick piers at the
    // junction of the gallery roof and the principal towers.
    turn(
      d,
      id,
      id + ".apron",
      "RoofPlane",
      "roof",
      c,
      [
        [0.52, r * 1.065],
        [1.36, r],
        [1.52, r],
      ],
      8,
    );
    turn(
      d,
      id,
      id + ".lower",
      "Cornice",
      "light",
      c,
      [
        [1.37, r * 1.038],
        [1.56, r * 1.038],
      ],
      8,
    );
  }
  d.group(drum, "Drum", top, id);
  occupied(s, drum, top, w, rise);
  turn(
    d,
    drum,
    drum + ".fillet",
    "Cornice",
    "light",
    top,
    [
      [0, w * 1.09],
      [0.2, w * 1.09],
    ],
    8,
  );
  turn(
    d,
    drum,
    drum + ".neck",
    "Cornice",
    "metal",
    top,
    [
      [rise - 0.35, w * 1.05],
      [rise, w * 1.1],
    ],
    q ? 16 : 8,
  );
  if (q) {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        e = new Bay(d, orbit(top, a, w * Math.cos(Math.PI / 8), 0), a);
      e.box(
        drum,
        drum + ".strip",
        "Pilaster",
        "light",
        w * 0.365,
        rise / 2,
        0.055,
        0.133,
        rise * 0.88,
        0.145,
      );
      const portal = drum + ".window" + String(i);
      if (major)
        lancet(
          q > 1 ? s : { ...s, q: 0 },
          e.offset(0, 0.49),
          drum,
          portal,
          w * 0.174,
          rise - 0.99,
          true,
        );
      else
        lancet(
          { ...s, q: q > 1 ? 1 : 0 },
          e.offset(0, rise * 0.16),
          drum,
          portal,
          w * 0.176,
          rise * 0.54,
          true,
        );
      if (q >= 2)
        for (let j = -2; j <= 2; j++)
          e.box(
            drum,
            drum + ".dents",
            "Dentil",
            "light",
            w * 0.145 * j,
            rise - 0.44,
            0.13,
            w * 0.079,
            0.132,
            0.19,
          );
    }
  }
  onion(
    s,
    drum,
    orbit(top, 0, 0, rise),
    r * (major ? 0.82 : 0.868) * p.capRadius,
    coat,
    major ? 1.015 : 0.91,
  );
}

/** @param c - The central crossing has stacked kokoshniki, a raised
 * lantern seat and a long polychrome tent, never a ninth broad onion. */
export function central(s: Cathedral, c: V) {
  const { d, controls: p } = s;
  const r = Math.min(7.15 * p.breadth, p.spacing * p.diagonal - 4 * p.breadth - 0.2);
  const id = "intercession";
  d.group(id, "Nave", c, "building");
  d.group(id + ".front", "Facade", c, id);
  arcade(s, id, c, r, p.central, "spire");
  const rise = 8.3;
  for (let i = 0; i < p.arches; i++) {
    const h = rise / p.arches,
      ring = id + ".tier" + String(i),
      w = r * (1 - 0.24 * (i / p.arches)),
      a = orbit(c, 0, 0, p.central + i * h - 0.23);
    d.group(ring, "Octagon", a, id);
    occupied(s, ring, a, w * 0.98, h, w * 0.93);
    scallops(s, ring, a, w * 1.01, h * 1.28, 16, i % 2 ? "accent" : "wall");
  }
  const base = orbit(c, 0, 0, p.central + rise - 0.23);
  turn(
    d,
    id,
    id + ".cornice",
    "Cornice",
    "light",
    base,
    [
      [0, r * 0.87],
      [0.51, r * 0.82],
    ],
    8,
  );
  tent(s, id, orbit(base, 0, 0, 0.48), r * 0.84, p.tent, "wall");
}

/** Open bell arcade resting on masonry, with physical spaces between the
 * columns. Its independent green roof must not turn into another chapel. */
export function bell(s: Cathedral, c: V) {
  const { d, controls: p, q } = s;
  const r = 4.15,
    id = "belfry",
    h = p.bell - 5;
  d.group(id, "BellTower", c, "building");
  d.box(id + ".base", "Foundation", "floor", orbit(c, 0, 0, 0.42), [7.8, 0.84, 7.8], {
    parent: id,
    solid: true,
  });
  // The sleeve above the vestibule retains its horizontal bands. Starting
  // it at ground level would place a solid cornice across the entrance.
  const shaftBase = p.interior ? bellVestibule(s, c, r) : 0.84;
  arcade(s, id, orbit(c, 0, 0, shaftBase), r, h - shaftBase, "bell");
  const origin = orbit(c, 0, 0, h);
  d.group(id + ".loft", "Belfry", origin, id);
  turn(
    d,
    id,
    id + ".loftfloor",
    "TerraceDeck",
    "light",
    origin,
    [
      [0, r * 1.08],
      [0.35, r * 1.08],
    ],
    8,
  );
  const span = r * Math.sin(Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      e = new Bay(d, orbit(origin, a, r * Math.cos(Math.PI / 8), 0), a);
    e.box(id + ".loft", id + ".post", "Column", "wall", -span, 1.92, 0, 0.52, 3.23, 0.53);
    e.box(id + ".loft", id + ".neck", "Capital", "light", -span, 3.43, 0, 0.69, 0.26, 0.69);
    arch(
      s,
      e.offset(0, 3.47),
      id + ".loft",
      id + ".span",
      "Moulding",
      "light",
      span - 0.25,
      1.25,
      0.24,
      0.31,
      0.55,
      0.48,
    );
    if (i % 2) {
      const key = id + ".bell" + String(i);
      turn(
        d,
        id + ".loft",
        key,
        "Bell",
        "metal",
        e.at(0, 1.85, -0.72),
        [
          [0, 0.61],
          [0.21, 0.54],
          [0.73, 0.34],
          [1, 0.22],
        ],
        q >= 3 ? 16 : 8,
        0,
        true,
      );
      e.box(id + ".loft", key + ".bar", "Fillet", "trim", 0, 3.91, -0.72, 0.11, 2.2, 0.11);
      e.box(id + ".loft", key + ".clapper", "Clapper", "metal", 0, 1.81, -0.72, 0.147, 0.65, 0.147);
      if (d.interactive)
        d.galleryControls.push({
          id: "swing",
          path: [id + ".loft", key],
          label: "Swing clapper · " + key,
          initial: 0.5,
          durationTicks: 38,
          outputs: [
            {
              kind: "hinge",
              part: key + ".clapper",
              pivot: e.at(0, 2.135, -0.72),
              axis: [e.nz, 0, -e.nx],
              radians: 0.73,
            },
          ],
        });
    }
  }
  const base = orbit(origin, 0, 0, 5);
  turn(
    d,
    id,
    id + ".ledge",
    "Cornice",
    "light",
    base,
    [
      [-0.19, r * 1.12],
      [0.24, r * 1.12],
    ],
    8,
  );
  tent(s, id, orbit(base, 0, 0, 0.22), r * 1.1, p.bellRoof, "roof");
}
