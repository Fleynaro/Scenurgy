import type { Vec3 } from "@scenurgy/contracts";
import { sides, tau, type Piece } from "../../../levels/jedi-temple/halls/kit/stock";
import { platformHeight, type Design } from "./controls";
import { batter } from "./masonry";

/** @param p - Axis. @param r - Radius at root. @param h - Height including finials.
 * A ring of folded stone lozenges highlights the change from shaft to lantern.
 * Faces, not painted highlights, catch a grazing sun. */
function lattice(p: Piece, r: number, h: number) {
  if (p.w.lod === 2) return;
  const columns = 10,
    pitch = tau / columns;
  const pt = (angle: number, y: number, k: number): Vec3 => [
    r * k * Math.cos(angle),
    h * y,
    r * k * Math.sin(angle),
  ];
  for (let j = 0; j < 3; j++) {
    const row = p.child("row" + String(j), "flute");
    const lo = 0.582 + 0.062 * j,
      hi = lo + 0.062;
    for (let i = 0; i < columns; i++) {
      const t = (i + (j % 2) / 2) * pitch,
        mid = (hi + lo) / 2;
      const q = row.child("facet" + String(i), "panel");
      const left = pt(t - pitch / 2, mid, 0.747),
        right = pt(t + pitch / 2, mid, 0.747);
      const top = pt(t, hi, 0.735),
        bottom = pt(t, lo, 0.735),
        peak = pt(t, mid, 0.803);
      if (p.w.lod === 0) {
        q.face("stone", left, top, peak);
        q.face("wall", top, right, peak);
        q.face("stone", right, bottom, peak);
        q.face("trim", bottom, left, peak);
      } else {
        q.face("stone", left, top, right);
        q.face("stone", right, bottom, left);
      }
    }
  }
}

/** @param tower - Corner spire root. @param h - Height. @param r - Radius.
 * @param pins - Number of supporting arches and finials; leave real openings
 * between them instead of using opaque gilded domes. */
function councilCap(tower: Piece, h: number, r: number, pins: number) {
  const crown = tower.child("gallery", "gallery"),
    n = tower.steps(32, 18, 10);
  crown.turn(
    "bronze",
    [
      [h * 0.764, r * 0.72],
      [h * 0.774, r * 0.845],
      [h * 0.788, r * 0.84],
      [h * 0.796, r * 0.715],
      [h * 0.87, r * 0.65],
      [h * 0.874, r * 0.79],
      [h * 0.883, r * 0.79],
      [h * 0.883, 0],
    ],
    n,
  );
  crown.child("fret", "collar").turn(
    "gold",
    [
      [h * 0.811, r * 0.72],
      [h * 0.817, r * 0.796],
      [h * 0.821, r * 0.708],
    ],
    n,
  );
  crown.child("lamp", "lantern").turn(
    "light",
    [
      [h * 0.883, r * 0.26],
      [h * 0.898, r * 0.27],
      [h * 0.918, 0],
    ],
    n / 2,
  );
  const dome = crown.child("vault", "vault");
  dome.turn(
    "bronze",
    [
      [h * 0.919, 0],
      [h * 0.919, r * 0.36],
      [h * 0.938, r * 0.22],
      [h * 0.95, 0],
    ],
    n,
  );
  dome.child("spire", "spindle").turn(
    "gold",
    [
      [h * 0.938, r * 0.11],
      [h, 0],
    ],
    tower.steps(12, 8, 5),
  );
  for (let i = 0; i < pins; i++) {
    const rib = crown.child("arc" + String(i), "arch", [0, 0, 0], (tau * i) / pins);
    const pin = rib.child("finial", "spindle", [0, 0, r * 0.61]);
    pin.turn(
      "bronze",
      [
        [h * 0.784, r * 0.142],
        [h * 0.884, r * 0.115],
        [h * 0.921, r * 0.07],
        [h * 0.992, 0],
      ],
      tower.steps(10, 7, 4),
    );
    // Quadratic swept arch bends inward as the crown approaches the summit.
    const m = tower.steps(5, 3, 1);
    const arch = (j: number, side: number, skin: number): Vec3 => {
      const u = j / m;
      return [
        side * r * 0.11,
        h * (0.883 + 0.044 * (2 * u - u * u)) + skin * h * 0.005,
        r * (0.64 - 0.41 * u),
      ];
    };
    for (let j = 0; j < m; j++) {
      const a = arch(j, -1, -1),
        b = arch(j, 1, -1),
        c = arch(j, 1, 1),
        d = arch(j, -1, 1);
      const e = arch(j + 1, -1, -1),
        f = arch(j + 1, 1, -1),
        g = arch(j + 1, 1, 1),
        k = arch(j + 1, -1, 1);
      rib.face("bronze", a, e, f, b);
      rib.face("bronze", b, f, g, c);
      rib.face("gold", c, g, k, d);
      rib.face("bronze", d, k, e, a);
    }
    if (tower.w.lod !== 2) {
      const tip = rib.child("tip", "spoke");
      tip.face(
        "gold",
        [-r * 0.14, h * 0.81, r * 0.66],
        [r * 0.14, h * 0.81, r * 0.66],
        [0, h * 0.825, r * 1.23],
      );
      tip.face(
        "bronze",
        [0, h * 0.785, r * 0.7],
        [0, h * 0.825, r * 1.23],
        [r * 0.15, h * 0.81, r * 0.68],
      );
      rib.child("panel", "panel").rect("ink", -r * 0.16, r * 0.16, h * 0.83, h * 0.86, r * 0.718);
    }
  }
}

/** @param tower - Principal tower frame. @param h - Height. @param r - Foot radius.
 * @param p - Flare and detail controls. The four splayed blades form a cruciform
 * head (not a circular saucer), widest where their slender finials terminate. */
function highCrown(tower: Piece, h: number, r: number, p: Design) {
  const n = tower.steps(40, 20, 12);
  const head = tower.child("head", "capital");
  head.turn(
    "bronze",
    [
      [h * 0.764, r * 0.716],
      [h * 0.771, r * 0.8],
      [h * 0.787, r * 0.78],
      [h * 0.79, r * 0.685],
      [h * 0.853, r * 0.675],
      [h * 0.859, r * 0.704],
      [h * 0.883, r * 0.675],
      [h * 0.94, r * 0.37],
      [h * 0.966, 0],
    ],
    n,
  );
  for (const u of [0.79, 0.848, 0.882, 0.926]) {
    const width = (u > 0.9 ? 0.473 : 0.692) * r;
    head.child("ring" + String(u).slice(2), "collar").turn(
      "gold",
      [
        [u * h, width],
        [u * h + h * 0.002, width * 1.04],
        [u * h + h * 0.006, width * 0.95],
      ],
      n,
    );
  }
  for (let i = 0; i < 4; i++) {
    const blade = head.child(
      "blade" + String(i),
      "rib",
      [0, 0, 0],
      (i * Math.PI) / 2 + Math.PI / 4,
    );
    const m = tower.steps(9, 5, 2);
    // Fifth-power corbel climbs quickly out of the stem, then levels off.
    // Upper edge curves more gently, giving the outer ends a slight upturn.
    const point = (j: number, s: number, v: number): Vec3 => {
      const u = j / m,
        bottom = 0.682 + 0.078 * (1 - (1 - u) ** 5),
        top = 0.863 + 0.024 * u ** 3;
      return [
        r * s * (0.58 - 0.5 * u),
        h * (bottom + (top - bottom) * v),
        r * (0.57 + (p.flare - 0.57) * u),
      ];
    };
    for (let j = 0; j < m; j++) {
      const a = point(j, -1, 0),
        b = point(j, 1, 0),
        c = point(j, 1, 1),
        d = point(j, -1, 1);
      const e = point(j + 1, -1, 0),
        f = point(j + 1, 1, 0),
        g = point(j + 1, 1, 1),
        k = point(j + 1, -1, 1);
      blade.face("bronze", a, b, f, e);
      blade.face("bronze", b, c, g, f);
      blade.face("gold", c, d, k, g);
      blade.face("bronze", d, a, e, k);
      if (j === m - 1) blade.face("bronze", e, f, g, k);
      if (!p.lod)
        for (const s of sides)
          for (const v of [0.64, 0.84, 0.96]) {
            const x = s * 1.022;
            blade.face(
              "gold",
              point(j, x, v),
              point(j + 1, x, v),
              point(j + 1, x, v + 0.022),
              point(j, x, v + 0.022),
            );
          }
    }
    blade.child("tip", "spindle", [0, 0, r * p.flare]).turn(
      "gold",
      [
        [0.76 * h, r * 0.088],
        [0.88 * h, r * 0.109],
        [0.911 * h, 0],
      ],
      tower.steps(10, 7, 4),
    );
    blade.child("crown", "spindle", [0, 0, r * 0.245]).turn(
      "gold",
      [
        [h * 0.937, r * 0.084],
        [h * 0.976, r * 0.034],
        [h, 0],
      ],
      tower.steps(12, 7, 5),
    );
    blade.child("beacon", "beacon", [0, 0, r * 0.705]).turn(
      "light",
      [
        [h * 0.855, r * 0.09],
        [h * 0.866, r * 0.09],
        [h * 0.871, 0],
      ],
      8,
    );
  }
}

/** @param frame - Temple roof axis. @param p - Admitted design.
 * @param central - Axial position has a different crown, four basal fins and a taller shaft.
 * A fixed 12-sided inscribed stem approximation is used for contact at every LOD. */
function spire(frame: Piece, p: Design, central: boolean) {
  const h = p.tower * (central ? 1 : p.satellite),
    r = p.radius * (central ? 1 : p.slenderness);
  const shaft = frame.child("shaft", "column"),
    n = frame.steps(44, 24, 12);
  batter(
    frame.child("plinth", "plinth"),
    "trim",
    [r * 1.29, r * 1.29, 0],
    [r * 1.12, r * 1.12, 4],
    true,
  );
  shaft.turn(
    "stone",
    [
      [4, r],
      [h * 0.065, r * 0.97],
      [h * 0.23, r * 0.94],
      [h * 0.55, r * 0.773],
      [h * 0.623, r * 0.74],
      [h * 0.786, r * 0.696],
      [h * 0.786, 0],
    ],
    n,
  );
  shaft.turn(
    "stone",
    [
      [4, 0],
      [4, r],
      [h * 0.85, r * 0.675],
      [h * 0.95, 0],
    ],
    12,
    1,
    0,
    "proxy",
  );
  if (p.lod !== 2) {
    const lines = frame.steps(8, 3, 1);
    for (let i = 0; i < lines; i++) {
      const u = 0.09 + (0.435 * i) / lines;
      const width =
        (u < 0.23 ? 0.97 - ((u - 0.065) * 0.03) / 0.165 : 0.94 - ((u - 0.23) * 0.167) / 0.32) * r;
      shaft.child("course" + String(i), "joint").turn(
        "wall",
        [
          [h * u, width * 1.002],
          [h * u + 0.45, width * 1.002],
        ],
        n,
      );
    }
  }
  lattice(shaft, r, h);
  if (central) {
    for (let i = 0; i < 4; i++) {
      const q = frame.child("foot" + String(i), "rib", [0, 0, 0], (i * Math.PI) / 2);
      q.child("flute", "pier", [0, 0, r * 0.84]).turn(
        "stone",
        [
          [4, r * 0.45],
          [h * 0.14, r * 0.39],
          [h * 0.226, r * 0.255],
          [h * 0.273, 0],
        ],
        frame.steps(18, 10, 6),
        0.77,
      );
    }
    highCrown(frame, h, r, p);
  } else councilCap(frame, h, r, p.prongs);
}

/** @param shell - Placed building frame. @param p - Editable plan.
 * @returns Five stable addresses. Pitch tracks the narrower roof, never the plaza.
 * Minimum edge clearance: 620 × .45 × (.88-.67)/2 > 27 × .82 × 1.29. */
export function spires(shell: Piece, p: Design) {
  const roof = shell.child("sanctum", "roof", [0, platformHeight(p), 0]);
  const dx = (p.width * p.taper * p.setback) / 2,
    dz = (p.depth * p.taper * p.setback) / 2;
  const central = roof.child("central", "column");
  spire(central, p, true);
  const ids = [central.id];
  for (const x of sides)
    for (const z of sides) {
      const key = (z < 0 ? "front" : "rear") + (x < 0 ? "Left" : "Right");
      const column = roof.child(key, "column", [dx * x, 0, dz * z]);
      spire(column, p, false);
      ids.push(column.id);
    }
  return ids;
}
