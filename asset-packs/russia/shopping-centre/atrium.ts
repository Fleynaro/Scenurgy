import type { Draft, V } from "@scenurgy/buildings-pack/houses/draft";
import { Elevation } from "../elevation";
import type { ShoppingCentre as P } from "./parameters";
import { bay } from "./facade";
import { datum } from "./wings";
import { portal, shelter } from "./entry";
import { marquee } from "./signs";

/** X/Z stations at the outer face of the angled curtain. Each facet owns
 * its own chart. The same two endpoints simultaneously constrain its floor
 * cap, sill and glass, so an edited curve never opens into empty space. */
interface Point {
  readonly x: number;
  readonly z: number;
}

/** Cap the modeled gallery (not the thick core) with a shallow slab.
 * The trapezoid runs from the straight, solid back wall out to the current
 * chord. Distinct top/bottom normals and the visible edge strip preserve
 * a sensible reveal at ground and roof without an overhanging square. */
function slab(
  d: Draft,
  parent: string,
  id: string,
  a: Point,
  b: Point,
  back: number,
  top: number,
  t: number,
  roof: boolean,
  occupied: boolean,
) {
  // Walkable contact uses prisms. Fill a sloping chord in narrow bands to
  // its shorter edge and leave at most 12 cm inside the curtain reveal.
  // The straight doorway always gets a single full threshold.
  if (!roof && occupied) {
    const n = Math.max(1, Math.ceil(Math.abs(a.z - b.z) / 0.12));
    const dx = (b.x - a.x) / n;
    for (let i = 0; i < n; i++) {
      const dz =
        Math.min(a.z, b.z) + (Math.abs(a.z - b.z) * (b.z > a.z ? i : n - 1 - i)) / n - back;
      d.box(
        id + "." + String(i),
        "GallerySlab",
        "stone",
        [a.x + dx * (i + 0.5), top - t / 2, back + dz / 2],
        [dx, t, dz],
        { parent, solid: true },
      );
    }
    return;
  }
  // Leave the slab 32 mm behind the cassette face. Coplanar end-grain
  // used to flicker against the spandrel right over the entrance. Offset
  // the endpoint itself so adjacent facets retain identical seams.
  const point = (q: Point, y: number, front: boolean): V => [
    q.x,
    y,
    front ? q.z - Math.min(0.032, (q.z - back) * 0.25) : back,
  ];
  for (const s of [-1, 1]) {
    const y = top - (s < 0 ? t : 0);
    d.face(
      id,
      roof ? "RoofDeck" : "GallerySlab",
      roof ? "roof" : "stone",
      [0, s, 0],
      [point(a, y, false), point(b, y, false), point(b, y, true), point(a, y, true)],
      { parent },
    );
  }
  d.face(
    id,
    roof ? "RoofDeck" : "GallerySlab",
    roof ? "roof" : "stone",
    [a.z - b.z, 0, b.x - a.x],
    [point(a, top, true), point(b, top, true), point(b, top - t, true), point(a, top - t, true)],
    { parent },
  );
}

/** @param x - World X of the flat entrance.
 * @param back - Occupied core's front plane.
 * @param spring - Tangency point at an orthogonal end of the lobby.
 * @returns The forward contact extent and usable plaza chord.
 * An ellipse gives rounded returns; interpolate X and Z against a chord
 * for the angular end of the control range. The flat central run always
 * has enough physical width for an accessible pair of sliding leaves. */
export function atrium(d: Draft, p: P, x: number, back: number, spring: number, detail: number) {
  const width = p.span;
  const half = width / 2;
  const neck = Math.max(3.65, width * p.neck);
  const run = half - neck / 2;
  const n = run < 0.36 ? 0 : Math.max(1, Math.min(p.facets, Math.floor(run / 1.09)));
  const flat = n ? neck : width;
  const rise = n ? Math.min(p.bow, 1.55 * run) : 0;
  const top = datum(p, p.levels),
    front = spring + rise;
  const crown = top + p.drumCrown;
  const centre = new Elevation(d, 0, front);
  const point = (s: number, j: number): Point => {
    const t = j / n;
    const along = (1 - p.rounding) * t + p.rounding * Math.sin((Math.PI * t) / 2);
    const out = (1 - p.rounding) * (1 - t) + p.rounding * Math.cos((Math.PI * t) / 2);
    return { x: x + s * (neck / 2 + run * along), z: spring + rise * out };
  };
  const wings: Point[] = [];
  for (let i = n; i > 0; i--) wings.push(point(-1, i));
  wings.push({ x: x - flat / 2, z: front }, { x: x + flat / 2, z: front });
  for (let i = 1; i <= n; i++) wings.push(point(1, i));
  const portals = Math.min(p.entrances, Math.max(1, Math.floor(flat / 3.44)));
  const pitch = flat / portals;
  for (let i = 0; i < portals; i++)
    portal({
      e: centre,
      p,
      id: "arc.port" + String(i + 1),
      parent: "hall",
      x: x + pitch * (i + 0.5 - portals / 2),
      y: p.plinth,
      w: pitch,
      h: p.base,
      detail,
    });
  shelter(centre, p, "hall", x, flat + 0.06, detail);
  // Projection of (mx,mz) onto the tangent/normal of the chord converts
  // arbitrary non-axial placements to the same masonry and pane primitives.
  for (let i = 0; i < wings.length - 1; i++) {
    const a = wings[i],
      b = wings[i + 1];
    if (!a || !b) throw Error("Missing chord");
    const u = (a.x + b.x) / 2,
      v = (a.z + b.z) / 2,
      w = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(a.z - b.z, b.x - a.x),
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    const e = new Elevation(d, yaw, s * u + c * v),
      mid = c * u - s * v;
    const key = "arc." + (i === n ? "centre" : i < n ? "w" + String(n - i) : "e" + String(i - n));
    d.group(key, "AtriumFacet", e.at(mid, 0), "hall");
    for (let k = 0; k <= p.levels; k++) {
      const y = datum(p, k),
        id = key + ".f" + String(k);
      slab(d, key, id + ".slab", a, b, back, y, k ? 0.18 : p.plinth, k === p.levels, !!p.interior);
      if (k === p.levels) break;
      if (i !== n || k > 0) {
        bay(
          { e, p, detail, parent: key, id, x: mid, y, w, h: k ? p.storey : p.base },
          p.drumGlass,
          true,
        );
      }
      if (k && p.ribbon > 0)
        e.box(
          key,
          id + ".band",
          "Spandrel",
          "beam",
          mid,
          y + 0.1,
          0.061,
          w + 0.024,
          p.ribbon,
          0.128,
        );
    }
    // The jamb cap closes small angular offsets between adjacent reveals.
    if (i !== n)
      e.box(
        key,
        key + ".jamb",
        "CornerPost",
        "trim",
        mid + ((i < n ? -1 : 1) * w) / 2,
        (top + p.plinth) / 2,
        -0.07,
        0.157,
        top - p.plinth,
        0.24,
      );
    e.box(
      key,
      key + ".cap",
      "Parapet",
      "rail",
      mid,
      top + p.drumCrown / 2,
      -0.105,
      w + 0.055,
      p.drumCrown,
      0.26,
    );
    if (d.level < 2) {
      e.box(key, key + ".rim", "Coping", "beam", mid, crown - 0.047, -0.11, w + 0.08, 0.098, 0.31);
      if (detail > 0 && d.level === 0 && i !== n) {
        // Facet-aligned posts stand inside the gallery instead of a baked
        // 'interior' decal. They are also visible through a broken pane.
        e.box(
          key,
          key + ".post",
          "Column",
          "plaster",
          mid - w * 0.37,
          (top + p.plinth) / 2,
          -0.71,
          0.19,
          top - p.plinth,
          0.19,
        );
      }
    }
  }
  // End closures occupy only the lobby depth, never the usable entrance.
  for (const s of [-1, 1])
    d.box(
      "hall.cheek" + String(s + 2),
      "ExteriorWall",
      "plaster",
      [x + s * (half - 0.081), (top + p.plinth) / 2, (spring + back) / 2],
      [0.162, top - p.plinth, spring - back],
      { parent: "hall", solid: true },
    );
  // Only a sealed survey needs the false inner vestibule.
  if (!p.interior && d.level < 2)
    for (let i = 0; i < portals; i++) {
      const u = x + pitch * (i + 0.5 - portals / 2),
        key = "hall.v" + String(i + 1);
      d.box(
        key,
        "Vestibule",
        "dark",
        [u, p.plinth + p.doorHeight / 2, back + 0.054],
        [pitch * 0.77, p.doorHeight, 0.112],
        { parent: "hall" },
      );
      for (const side of [-1, 1])
        d.box(
          key + ".door" + String(side + 2),
          "DoorPanel",
          "glass",
          [u + side * pitch * 0.171, p.plinth + p.doorHeight / 2, back + 0.132],
          [pitch * 0.31, p.doorHeight - 0.28, 0.042],
          { parent: key },
        );
    }
  // A front-facing marquee may only bridge the erected flat span.
  if (!p.gable) marquee(centre, p, "hall", x, flat, crown, detail);
  const apron = p.interior
    ? Math.max(p.podium, Math.ceil(p.plinth / 0.17) * 0.32 + 0.36)
    : p.podium;
  if (apron) {
    const steps = Math.ceil(p.plinth / 0.17),
      tread = Math.min(0.36, apron / (steps + 1));
    const w = Math.min(width, flat + 2);
    for (let i = 0; i < steps; i++) {
      const dep = i === 0 ? apron - tread * (steps - 1) : tread,
        thick = p.plinth * (1 - i / steps);
      const z = front + apron - (steps - i - 1) * tread - dep / 2;
      d.box(
        "hall.step" + String(i + 1),
        "StairTread",
        "stone",
        [x, thick / 2, z],
        [w, thick, dep],
        { parent: "hall", solid: true },
      );
    }
  }
  const entries = p.interior
    ? Array.from({ length: portals }, (_, i) => ({
        id: "arc.port" + String(i + 1),
        position: centre.at(x + pitch * (i + 0.5 - portals / 2), p.plinth, -p.reveal + 0.24),
        yaw: 0,
      }))
    : [];
  return { front, portals, entries };
}
