import type { Finish, V } from "@scenurgy/buildings-pack/houses/draft";
import { arch, Bay, orbit, turn, type Site } from "./stonework";
import { lancet } from "./openings";
const tau = Math.PI * 2;

/** @param c - Cross foot. Scale bar and slanted foot dimensions from the
 * globe; do not align the arms to a rotating camera. */
function finial({ d, p, q }: Site, parent: string, c: V, r: number) {
  const h = Math.max(0.52, r * p.cross),
    b = h * 0.044,
    id = parent + ".cross";
  d.box(id, "Cross", "metal", [c[0], c[1] + h / 2, c[2]], [b, h, b], { parent });
  for (let i = 0; i < p.bars; i++) {
    const f = i === 0 ? 0.61 : i === 1 ? 0.81 : 0.27;
    d.box(
      id,
      "Cross",
      "metal",
      [c[0], c[1] + f * h, c[2]],
      [i ? h * 0.29 : h * 0.53, b, b * 1.05],
      { parent, rotateZ: i === 2 ? -0.32 : 0 },
    );
  }
  if (q >= 1)
    turn(
      d,
      parent,
      parent + ".orb",
      "Finial",
      "metal",
      c,
      [
        [-b, 0.9 * b],
        [b, 1.85 * b],
        [b * 2, 1.85 * b],
        [b * 3, 0.66 * b],
      ],
      q >= 4 ? 14 : 8,
    );
}
/** @param py - Height fraction. Linearly interpolate a rounded metal bell
 * and a raised S profile. The foot can be narrower than the shoulder. */
function shape(s: Site, py: number) {
  const { point, bulge } = s.p;
  // Both bases seal the drum; the neck radius stays positive to seat the cross.
  return (
    0.055 +
    0.945 *
      Math.sqrt(1 - py * py) *
      (1 + 0.49 * bulge * Math.sin(Math.PI * py)) *
      (1 - point * py * py * (3 - 2 * py) * 0.9)
  );
}
/** @param c - Origin at head of drum. @param r - Radius at spring.
 * @param role - Metalwork swatch. A second lantern can sit above a closed
 * helmet. Rib count sets angular period, not an extra row of mesh objects. */
function dome(
  s: Site,
  parent: string,
  c: V,
  r: number,
  role: Finish,
  secondary: boolean,
  lantern = true,
) {
  const { d, p, q } = s,
    id = parent + (lantern ? ".cap" : ".onion"),
    h = r * p.crownHeight,
    n = [4, 6, 8, 11, 16, 24][q] ?? 11,
    ribs = q >= 3 && p.ribs >= 3 ? Math.max(3, Math.round(p.ribs * (secondary ? 0.55 : 1))) : 0,
    sides = ribs ? ribs * (q === 5 ? 4 : q === 4 ? 3 : 2) : ([8, 12, 16, 24, 36, 56][q] ?? 24);
  const cup = lantern ? p.lantern : 0,
    fraction = 1 - cup * 0.12,
    profile = Array.from({ length: n + 1 }, (_, i): [number, number] => {
      const t = Math.sin((Math.PI * 0.5 * i) / n) * fraction;
      return [t * h, shape(s, t) * r];
    });
  turn(d, parent, id, "DomeGore", role, c, profile, sides, ribs);
  if (secondary && p.stars && q >= 3 && lantern) {
    // Single material interval per dome; the eight-ray stars are tangent to
    // the meridian, not flat decals on a standing billboard.
    for (let row = 0; row < 2; row++) {
      const t = 0.175 + row * 0.23,
        rad = r * shape(s, t),
        slope = ((shape(s, t + 0.003) - shape(s, t - 0.003)) * r) / (0.006 * h),
        scale = Math.min(0.105, (Math.PI / p.stars) * 0.58) * r;
      for (let j = 0; j < p.stars; j++) {
        const a = ((j + row / 2) * tau) / p.stars,
          face = new Bay(d, orbit(c, a, rad + r * (ribs ? 0.037 : 0.009), t * h), a);
        const vertex = (i: number) => {
          const u = (i % 2 ? 0.43 : 1) * scale,
            theta = (tau * i) / 16,
            dy = (u * Math.sin(theta)) / Math.hypot(1, slope);
          return face.at(Math.cos(theta) * u, dy, dy * slope);
        };
        for (let i = 0; i < 16; i++)
          d.face(
            id + ".stars",
            "StarInlay",
            "metal",
            [face.nx, -slope, face.nz],
            [face.origin, vertex(i), vertex(i + 1)],
            { parent },
          );
      }
    }
  }
  const top = orbit(c, 0, 0, h * fraction);
  if (cup) {
    const neck = 0.16 + cup * 0.16,
      k = r * neck,
      rise = k * (0.56 + cup);
    turn(
      d,
      parent,
      id + ".neck",
      "Lantern",
      "light",
      top,
      [
        [0, k * 1.1],
        [k * 0.19, k],
        [rise * 0.88, k],
        [rise, k * 1.12],
      ],
      8,
    );
    dome(s, parent, orbit(top, 0, 0, rise), k * 1.13, "metal", true, false);
  } else finial(s, parent, top, r);
}
/** @param centre - Belfry floor centre. @param radius - Circumradius of
 * the stone arcade. A central cast bell hangs in an actual open ring. */
function belfry(s: Site, parent: string, centre: V, radius: number, height: number) {
  const { p, q, d } = s,
    n = 8,
    half = radius * Math.sin(Math.PI / n),
    dist = radius * Math.cos(Math.PI / n),
    pier = 0.46 * half,
    r = half - pier * 0.5,
    h = Math.min(height * 0.32, r * 1.26),
    spring = height - h;
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n,
      e = new Bay(d, orbit(centre, a, dist, 0), a);
    // One pier per polygon vertex. The adjacent spring lands inside it.
    e.box(
      parent,
      parent + ".posts",
      "Column",
      "light",
      half,
      spring / 2,
      0,
      pier * 1.09,
      spring,
      pier * 1.09,
    );
    if (q >= 2)
      e.box(
        parent,
        parent + ".caps",
        "Capital",
        "stone",
        half,
        spring,
        0,
        pier * 1.32,
        pier * 0.46,
        pier * 1.33,
      );
    arch(
      s,
      e.offset(0, spring),
      parent,
      parent + ".vaults",
      "VaultPanel",
      "light",
      r,
      h,
      pier * 0.42,
      pier * 0.44,
      0,
      pier * 0.84,
    );
  }
  const k = radius * 0.72 * p.bellScale;
  turn(
    d,
    parent,
    parent + ".bell",
    "Bell",
    "rail",
    centre,
    [
      [height * 0.14, k],
      [height * 0.21, k],
      [height * 0.28, k * 0.72],
      [height * 0.62, k * 0.54],
      [height * 0.68, k * 0.32],
      [height, k * 0.09],
    ],
    q >= 3 ? 16 : 8,
    0,
    true,
  );
  const part = parent + ".clapper",
    pivot = orbit(centre, 0, 0, height * 0.62);
  d.box(
    part,
    "Clapper",
    "metal",
    orbit(centre, 0, 0, height * 0.36),
    [0.092 * k, height * 0.52, 0.092 * k],
    { parent },
  );
  if (q)
    d.box(
      part,
      "Clapper",
      "metal",
      orbit(centre, 0, 0, height * 0.112),
      [0.24 * k, height * 0.15, 0.24 * k],
      { parent },
    );
  // Fixed casting; move only the suspended tongue. Derive travel from
  // available internal radius instead of a single angle on every bell.
  if (d.interactive)
    d.galleryControls.push({
      id: "swing",
      path: [parent],
      label: "Swing clapper · " + parent,
      initial: 0.5,
      durationTicks: 38,
      outputs: [
        {
          kind: "hinge",
          part,
          pivot,
          axis: [0, 0, 1],
          radians: 2 * Math.atan2(0.71 * k, 0.47 * height),
        },
      ],
    });
}
/** @param c - Drum footing. Staged towers and west belfries share the
 * identical polygon chart and the same sill and capital offsets.
 * @param n - Facet count. @param open - Remove shaft and expose the bell. */
function stage(s: Site, parent: string, c: V, r: number, h: number, n: number, open: boolean) {
  const { d, p, q } = s,
    top = orbit(c, 0, 0, h);
  const band = Math.min(r * 0.134, h * 0.13);
  if (open) belfry(s, parent, c, r, h);
  else {
    turn(
      d,
      parent,
      parent + ".shaft",
      "ExteriorWall",
      "wall",
      c,
      [
        [0, r],
        [h, r],
      ],
      n,
    );
    const half = Math.sin(Math.PI / n) * r,
      dist = Math.cos(Math.PI / n) * r;
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n,
        e = new Bay(d, orbit(c, a, dist, 0), a),
        id = parent + ".bay" + String(i);
      lancet(s, e.offset(0, h * 0.19), parent, id, 2 * half * p.drumLights, h * 0.58, true);
      if (q >= 1) {
        const w = half * 0.25;
        e.box(parent, id + ".shaft", "Pilaster", "light", half, h * 0.5, 0.012, w, h, w * 0.69);
        if (q >= 3)
          for (const f of [0.13, 0.86])
            e.box(
              parent,
              id + ".capital",
              "Capital",
              "light",
              half,
              h * f,
              w * 0.062,
              w * 1.5,
              band * 0.54,
              w * 1.02,
            );
      }
    }
  }
  turn(
    d,
    parent,
    parent + ".head",
    "Cornice",
    "light",
    top,
    q >= 2
      ? [
          [-band * 0.72, 1.018 * r],
          [0, 1.042 * r],
          [band * 0.26, 1.086 * r],
          [band, 1.086 * r],
        ]
      : [
          [-band * 0.5, 1.06 * r],
          [band, 1.06 * r],
        ],
    n,
  );
  if (q)
    turn(
      d,
      parent,
      parent + ".foot",
      "Coping",
      "stone",
      c,
      [
        [0, r * 1.065],
        [band, r * 1.065],
      ],
      n,
    );
  return orbit(top, 0, 0, band);
}
/** @param origin - Start inside the roof by a small overlap; the roof
 * slopes down under the circular skirt, never cutting through the windows.
 * @returns Primary and subsidiary towers scaled to avoid intersecting caps. */
export function corona(s: Site, owner: string, origin: V, w: number, l: number, annex = false) {
  const { d, p } = s,
    side = Math.min(w, l),
    r = side * p.radius,
    tiers = annex ? 0 : p.tiers,
    main = owner + ".head";
  d.group(main, "Drum", origin, owner);
  let y = origin;
  const outer = Math.min(side * 0.454, r * (1 + tiers * 0.59));
  const lift = side * p.hipRise;
  turn(
    d,
    main,
    main + ".skirt",
    "WallPier",
    "wall",
    origin,
    [
      [-lift - 0.06, outer],
      [0, outer],
    ],
    tiers ? 8 : p.faces,
  );
  for (let i = 0; i < tiers; i++) {
    const radius = outer + ((r - outer) * i) / tiers,
      tier = main + ".tier" + String(i);
    d.group(tier, "Octagon", y, main);
    y = stage(s, tier, y, radius, r * p.tierHeight, 8, false);
  }
  const top = stage(s, main, y, r, r * p.drum, p.faces, false);
  dome(s, main, top, r * 1.07, "beam", false);
  if (annex || !p.corners) return;
  // Fit the complete cap envelope (including rib and collar), not just
  // the drum, against the central tier and its two nearest neighbours.
  const x = w / 2 - side * p.inset,
    z = l / 2 - side * p.inset,
    clear = Math.hypot(x, z) - Math.max(outer * 1.11, r * (1.12 + p.bulge * 0.4)),
    a = Math.min(
      r * p.cornerRadius,
      side * p.inset * 0.86,
      Math.min(x, z) * 0.75,
      clear / (1.18 + 0.48 * p.bulge),
    );
  if (a < 0.32) return;
  for (let i = 0; i < p.corners; i++) {
    const id = owner + ".sat" + String(i),
      centre: V = [origin[0] + (i % 2 ? -x : x), origin[1], origin[2] + (i < 2 ? z : -z)];
    d.group(id, p.cornerBells ? "Belfry" : "Drum", centre, owner);
    turn(
      d,
      id,
      id + ".skirt",
      "WallPier",
      "wall",
      centre,
      [
        [-lift - 0.06, a],
        [0, a],
      ],
      p.cornerBells ? 8 : Math.min(12, p.faces),
    );
    const cap = stage(
      s,
      id,
      centre,
      a,
      a * p.cornerHeight,
      p.cornerBells ? 8 : Math.min(12, p.faces),
      !!p.cornerBells,
    );
    dome(s, id, cap, a * 1.09, "panel", true);
  }
}
/** @param c - Centre of the narthex turret's roof. Build a narrowing
 * octagonal shaft, a separate bell stage, and a gilded closure. */
export function tower(s: Site, id: string, c: V, w: number, h: number) {
  const { p, d } = s;
  let base = c;
  turn(
    d,
    id,
    id + ".skirt",
    "WallPier",
    "wall",
    c,
    [
      [-w * p.hipRise - 0.06, w * 0.445],
      [0, w * 0.445],
    ],
    8,
  );
  for (let i = 0; i < p.towerStages; i++) {
    const level = id + ".shaft" + String(i),
      rad = w * 0.49 * (1 + ((p.towerTaper - 1) * (i + 1)) / p.towerStages);
    d.group(level, "Octagon", base, id);
    base = stage(s, level, base, rad, h / p.towerStages, 8, false);
  }
  const top = stage(s, id, base, w * 0.49 * p.towerTaper, w * p.bellHeight, 8, true);
  dome(s, id, top, w * 0.53 * p.towerTaper, "metal", false, false);
}
