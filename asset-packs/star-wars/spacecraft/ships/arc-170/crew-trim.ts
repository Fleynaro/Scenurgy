import type { Vec3 } from "@scenurgy/contracts";
import { panelFrame } from "../../shared/instrument-face";
import { add, mul } from "../../shared/sheet-metal";
import { sides, type Piece, type Put } from "./frame";

type Press = Parameters<Piece["draw"]>[0];
// Identical slope to the stock console. Along its normal a positive height
// lifts trim towards the eye, not towards the nose. Distances are drawing m.
const outward: Vec3 = [0, Math.sin(0.14), -Math.cos(0.14)];

/** @param put - Existing occurrence list, preserving ID order and parentage.
 * @param id - Independent pilot or navigator station.
 * @param centre - Centre of the original metal case, not the sliding seat.
 * @param width - Visible opening in drawing metres.
 * @param pilot - The narrow forward screen prioritises a vertical tape; the
 * broad navigator display gets a landscape of nested topographic contours.
 * @param fine - Secondary graduation, fourth contour and recessed screws.
 *
 * The phosphor is drawn as luminous strokes against a real dark substrate.
 * All millimetre details remain in the existing three slots; no transparent
 * decals, overlay textures or extra materials. */
export function crewDisplay(
  put: Put,
  id: string,
  centre: Vec3,
  width: number,
  pilot: boolean,
  fine: boolean,
) {
  const { u, v, at, strip } = panelFrame(centre, add(centre, outward));
  const half = width / 2;
  const back = 0.0245,
    face = back + 0.002,
    lip = back + 0.016;
  put(
    id + ".monitor",
    "instrument",
    id + ".console",
    centre,
    "dark",
    (m) => {
      m.box(centre, [width + 0.053, 0.269, 2 * back], 0.14);
      // The heavy side flanges keep the glass below the case lip. Never build
      // a second coplanar black plate across the entire phosphor aperture.
      for (const d of sides) {
        m.box(at(d * (half + 0.012), 0, back + 0.007), [0.024, 0.258, 0.015], 0.14);
        m.box(at(0, d * 0.117, back + 0.007), [width, 0.024, 0.015], 0.14);
      }
    },
    1,
  );
  put(
    id + ".display",
    "instrument",
    id + ".monitor",
    add(centre, [0, 0, -0.029]),
    "display",
    (m) => {
      // The centre instrument and the navigator chart have distinct scales.
      // Short joined line facets keep the display sharp at eye level even
      // when the independent texture profile only permits flat colours.
      const trace = (x: number, y: number, a: number, b: number, h: number) => {
        strip(
          m,
          (x + a) / 2,
          (y + b) / 2,
          h,
          Math.hypot(a - x, b - y) + 0.0003,
          0.0019,
          Math.atan2(b - y, a - x),
        );
      };
      if (pilot) {
        const r = 0.058;
        for (const d of sides) {
          const start = d < 0 ? 0 : Math.PI;
          m.ring(at(0, 0, face), u, v, r, r - 0.003, fine ? 22 : 14, start + 0.19, Math.PI - 0.38);
          for (let j = 0; j < 4; j++)
            strip(m, 0.088 * d, 0.05 - j * 0.022, face, 0.019 - 0.003 * j, 0.004);
        }
        // A banked attitude ladder. Break the long centre bar around the
        // datum; adjacent lengths distinguish major and minor steps.
        for (let j = -3; j <= 3; j++) {
          const angle = -0.19,
            x = j * 0.012 * Math.sin(-angle),
            y = j * 0.012 * Math.cos(angle);
          strip(m, x, y, face, j === 0 ? 0.083 : j % 2 === 0 ? 0.038 : 0.023, 0.003, angle);
        }
      } else {
        // Closed irregular isobaths provide an immediately distinct survey
        // readout, not a scaled-up pilot screen. Rings are nested by scaling
        // the same warped unit curve; no segment crosses its neighbour.
        const count = fine ? 48 : 24;
        for (let j = 0; j < (fine ? 4 : 3); j++) {
          const contour = (i: number) => {
            const a = (i * 2 * Math.PI) / count;
            const r = (1 - j * 0.206) * (0.81 + 0.13 * Math.cos(a * 5) + 0.06 * Math.cos(a * 8));
            return [r * 0.162 * Math.cos(a) - 0.026, r * 0.065 * Math.sin(a)] as const;
          };
          for (let i = 0; i < count; i++) trace(...contour(i), ...contour(i + 1), face);
        }
        for (let j = 0; j < 7; j++)
          strip(m, 0.17, 0.054 - j * 0.018, face, 0.021 + 0.035 * Math.abs(Math.cos(j)), 0.005);
      }
      // Marginal tapes share the same physical pitch on the two consoles.
      const ticks = fine ? 20 : 10;
      for (const d of sides) {
        for (let j = 0; j <= ticks; j++) {
          const major = j % (ticks / 5) === 0;
          strip(
            m,
            d * (half - 0.027),
            0.067 - (j * 0.134) / ticks,
            face,
            major ? 0.029 : 0.012,
            major ? 0.0034 : 0.002,
          );
        }
        strip(m, d * (half - 0.048), 0, face, 0.002, 0.14);
        for (let j = 0; j < 7; j++)
          strip(m, d * (half - 0.016 - j * 0.018), 0.088, face, j % 3 === 0 ? 0.012 : 0.007, 0.006);
      }
      for (let j = -5; j <= 5; j++)
        strip(m, j * 0.025, -0.088, face, 0.017, 0.005 + 0.004 * Math.cos(j));
    },
    1,
  );
  put(
    id + ".grid",
    "instrument",
    id + ".display",
    add(centre, [0, -0.01, -0.041]),
    "graphite",
    (m) => {
      // These divider lines and trim are opaque even with panel power off.
      for (const sign of sides) {
        strip(m, 0, sign * 0.076, back + 0.0008, width - 0.012, 0.0025);
        for (const d of sides) {
          const x = (half + 0.012) * sign,
            y = d * 0.111;
          m.ring(at(x, y, lip), u, v, 0.008, 0.003, fine ? 16 : 8);
          if (fine) strip(m, x, y, lip + 0.0006, 0.008, 0.002, 0.62 * sign * d);
        }
        for (let j = -4; j <= 4; j++) strip(m, (half + 0.012) * sign, j * 0.022, lip, 0.015, 0.004);
        // Fold a continuous chamfer from the flange into the instrument well.
        const x = half * sign;
        m.sheet(
          mul(u, -sign),
          at(x, -0.105, lip),
          at(x, 0.105, lip),
          at(x - sign * 0.006, 0.1, back),
          at(x - sign * 0.006, -0.1, back),
        );
        const y = 0.105 * sign;
        m.sheet(
          mul(v, -sign),
          at(-half, y, lip),
          at(half, y, lip),
          at(half - 0.006, sign * 0.1, back),
          at(-half + 0.006, sign * 0.1, back),
        );
      }
      // Small standoffs below the display: pitch them with the bezel so the
      // adjoining shadow is geometric rather than a painted gradient.
      if (fine)
        for (let j = -3; j <= 3; j++) {
          const x = j * 0.035;
          m.tube(at(x, -0.118, lip - 0.001), at(x, -0.118, lip + 0.006), 0.006, 0.005, 12, false);
          m.ring(at(x, -0.118, lip + 0.006), u, v, 0.005, 0, 12);
        }
    },
    0,
  );
}

/** @param m - The existing switching lens slot.
 * @param lamp - Centre of a 61 × 24 mm opening.
 * @param row - Row index; distinguishes the central paired lens.
 * @param fine - Resolve the bottom row into four witness lights. */
export function indicators(m: Press, lamp: Vec3, row: number, fine: boolean) {
  const { at } = panelFrame(lamp, add(lamp, outward));
  const count = row === 0 ? 1 : row === 1 || !fine ? 2 : 4;
  for (let i = 0; i < count; i++) {
    const x = ((i - (count - 1) / 2) * 0.061) / count;
    m.box(at(x, 0, 0), [0.061 / count - 0.004, 0.017, 0.036], 0.14);
  }
}

/** @param m - Existing opaque control surface.
 * @param stem - Top of column.
 * @param fine - Machine the index ribs into the stem at eye distance.
 * The upper end still touches the old thumb pad. An uninterrupted ruled
 * profile joins the palm swell, collar and flared head without hidden caps. */
export function grip(m: Press, stem: Vec3, fine: boolean) {
  const { u, v, at } = panelFrame(stem, add(stem, [0, 0.174, -0.04]), [0, 0, 1]);
  const bands: [number, number][] = [
    [0, 0.047],
    [0.008, 0.053],
    [0.021, 0.053],
    [0.036, 0.041],
  ];
  if (fine)
    for (let j = 0; j < 4; j++) {
      const h = 0.043 + 0.016 * j;
      bands.push([h, 0.04], [h + 0.003, 0.042], [h + 0.007, 0.042], [h + 0.01, 0.04]);
    }
  bands.push([0.105, 0.039], [0.127, 0.044], [0.145, 0.052], [0.172, 0.052], [0.18, 0.043]);
  const sectors = fine ? 24 : 16;
  for (const [j, [end, radius]] of bands.entries()) {
    const prev = bands[j - 1];
    if (prev) m.tube(at(0, 0, prev[0]), at(0, 0, end), prev[1], radius, sectors, false);
  }
  m.ring(at(0, 0, 0.18), u, v, 0.043, 0, sectors);
}

/** @param m - Metal carrier of the status lenses.
 * @param base - Centre of the carrier casting.
 * @param width - Width in drawing metres.
 * @param sign - Port or starboard: the pilot's round gauge occupies the
 * inner part of this bank, leaving the three indicator pockets outboard.
 * @param offset - Lateral shift of the lamp centres from casting centre.
 * @param fine - Add slotted perimeter screws and index notches.
 * The steel is not emissive; the lenses remain their own selectable parts. */
export function annunciator(
  m: Press,
  base: Vec3,
  width: number,
  sign: number,
  offset: number,
  fine: boolean,
) {
  m.box(base, [width, 0.259, 0.071], 0.14);
  const { u, v, at } = panelFrame(base, add(base, outward));
  // Every pocket has rolled top and bottom rails, plus thin end returns.
  const x = -sign * offset;
  for (let j = 0; j < 3; j++) {
    const y = 0.067 - 0.066 * j;
    for (const d of sides) {
      m.box(at(x, y + 0.016 * d, 0.044), [0.077, 0.006, 0.02], 0.14);
      m.box(at(x + 0.036 * d, y, 0.044), [0.005, 0.026, 0.02], 0.14);
    }
  }
  for (const i of sides)
    for (const j of sides) {
      const x = i * (width / 2 - 0.013),
        y = j * 0.115;
      m.tube(at(x, y, 0.035), at(x, y, 0.04), 0.007, 0.006, fine ? 12 : 6, false);
      m.ring(at(x, y, 0.04), u, v, 0.006, fine ? 0.002 : 0, fine ? 12 : 6);
    }
}

/** @param m - Existing vent casting. @param centre - Top of glareshield.
 * @param fine - Second set of finer punched return flaps. The apertures
 * occupy the original footprint, with millimetre-scale turned lips to
 * catch the studio key instead of a uniformly painted black rectangle. */
export function coaming(m: Press, centre: Vec3, fine: boolean) {
  const { u, v, at } = panelFrame(centre, add(centre, [0, 1, 0]), [0, 0, 1]);
  for (const d of sides) {
    m.box(at(d * 0.367, 0, 0.001), [0.2, 0.003, 0.254]);
    for (let j = 0; j < 7; j++) {
      const x = d * (0.282 + j * 0.028);
      m.sheet(
        [0, 1, 0],
        at(x - 0.008, -0.118, 0.002),
        at(x + 0.008, -0.118, 0.011),
        at(x + 0.008, 0.118, 0.011),
        at(x - 0.008, 0.118, 0.002),
      );
      if (fine)
        m.sheet(
          u,
          at(x + 0.008, -0.118, 0.011),
          at(x + 0.008, -0.118, 0.003),
          at(x + 0.008, 0.118, 0.003),
          at(x + 0.008, 0.118, 0.011),
        );
    }
    for (const end of sides) {
      const origin = at(d * 0.492, 0.163 * end, 0);
      m.tube(origin, add(origin, [0, 0.004, 0]), 0.012, 0.009, 12, false);
      m.ring(add(origin, [0, 0.004, 0]), u, v, 0.009, 0.003, 12);
    }
    m.box(at(d * 0.214, 0, 0.0004), [0.003, 0.001, 0.393]);
  }
}
