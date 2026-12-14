import type { Draft, V } from "../draft";
import type { House } from "../parameters";
import { loftWindow } from "./gable";
import type { Plane } from "./slopes";

/** Grid-aligned rectangular aperture on a gable's +X plane. */
export interface Cut {
  /** First row removed at the sill. */ readonly first: number;
  /** First intact row above the dormer. */ readonly last: number;
  /** Run from eave to sill, in metres. */ readonly start: number;
  /** Run to the upper flashing seam, in metres. */ readonly stop: number;
  /** Half the finished width along Z, in metres. */ readonly half: number;
  /** Shed roof rise over run, dimensionless. */ readonly pitch: number;
}

/**
 * @param p - House recipe with normalized dormer strength, zero for none.
 * @param f - Rectangular roof facet.
 * @param count - Course count independent of visual detail.
 * @returns A cut strictly inside the roof perimeter, or no opening at zero.
 */
export function dormerCut(p: House, f: Plane, count: number): Cut | undefined {
  if (p.dormer === 0) return;
  const k = f.rise / f.distance;
  // Keep the sill inside the bearing wall by 25 cm. A shallow counter-slope sheds
  // towards the same gutter. Net headroom at the sill is (k - pitch) * cut length.
  const first = Math.ceil(count * Math.max(0.22, (p.overhang + 0.25) / f.distance));
  const pitch = k * 0.17;
  const clearance = 0.82 + 0.92 * p.dormer;
  const last = Math.min(
    count - 1,
    first + Math.ceil((count * clearance) / ((k - pitch) * f.distance)),
  );
  return {
    first,
    last,
    start: f.distance * (first / count),
    stop: f.distance * (last / count),
    half: 0.58 + 0.74 * p.dormer,
    pitch,
  };
}

/**
 * A shed occupies the open rectangle in both skins. Two triangular cheeks extend
 * down to the structural underside and a small roof plate projects past the window.
 * @param d - Output draft.
 * @param p - Shared style and weathering settings.
 * @param f - +X plane, whose u axis is house Z.
 * @param c - Admitted cut in horizontal run coordinates.
 */
export function buildDormer(d: Draft, p: House, f: Plane, c: Cut): void {
  const { start, stop, half, pitch } = c;
  const parent = f.id + ".dormer";
  const point = f.point;
  d.group(parent, "Dormer", point(0, start), f.id);
  const rise = (stop - start) * (f.rise / f.distance - pitch);
  const roofAt = (u: number, r: number): V => {
    // The back edge coincides with the upper deck at r=stop. Working backwards
    // from this exact seam avoids separate left and right approximations.
    const [x, , z] = point(u, r);
    return [x, point(u, stop, f.gauge)[1] - pitch * (stop - r), z];
  };
  for (const sign of [-1, 1]) {
    const id = parent + ".side." + String(sign);
    // Both outside and attic-side faces are visible through glazing. A four-corner
    // section includes the deck depth at the rear edge as well as the front.
    for (const offset of [0, 0.074]) {
      const u = (half - offset) * sign;
      d.face(
        id,
        "DormerCheek",
        "wood",
        [0, 0, offset === 0 ? sign : -sign],
        [point(u, start), point(u, stop), roofAt(u, stop), roofAt(u, start)],
        { parent },
      );
    }
    d.box(
      parent + ".post." + String(sign),
      "WindowFrame",
      f.trim,
      point((half - 0.038) * sign, start, (rise + f.gauge) / 2),
      [0.139, rise + f.gauge, 0.076],
      { parent },
    );
  }
  d.box(
    parent + ".sill",
    "WindowSill",
    f.trim,
    point(0, start, f.gauge / 2),
    [0.168, f.gauge, 2 * half - 0.152],
    { parent },
  );
  loftWindow(
    d,
    p,
    parent,
    point(0, start - 0.06, f.gauge + rise / 2 + (0.06 * f.rise) / f.distance),
    2 * half - 0.152,
    rise,
    0,
  );
  // Centre the scarf so the back edge of the cap meets the main roof without
  // an exposed void. The small overlap at the rear is the water stop.
  const out = start - 0.19;
  const angle = Math.atan(pitch);
  const size = (stop - out) * Math.hypot(1, pitch);
  const [x, y, z] = roofAt(0, (out + stop) / 2);
  d.box(parent + ".cap", "RoofDeck", "roof", [x, y + 0.064, z], [size, 0.13, 2 * half + 0.31], {
    parent,
    rotateZ: -angle,
  });
  if (d.level < 2) {
    const [ex, ey] = roofAt(0, out);
    d.box(parent + ".fascia", "Fascia", f.trim, [ex, ey, 0], [0.072, 0.149, 2 * half + 0.325], {
      parent,
    });
    if (d.level === 0)
      for (const u of [-half, 0, half]) {
        d.box(
          parent + ".fold." + String(Math.sign(u)),
          "RoofSeam",
          "roof",
          [x, y + 0.141, u],
          [size, 0.052, 0.059],
          { parent, rotateZ: -angle },
        );
      }
  }
}
