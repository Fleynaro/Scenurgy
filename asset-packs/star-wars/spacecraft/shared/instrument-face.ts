import type { Vec3 } from "@scenurgy/contracts";
import type { PanelWriter } from "./panel-writer";
import { add, cross, mul, sub, tau, up } from "./panel-writer";

/** Only sheet-metal operations. Instruments do not set their own coatings,
 * allocate meshes or know a particular ship's surface/part naming scheme. */
type Press = Pick<PanelWriter<unknown, string>, "sheet" | "ring" | "tube">;

const unit = (v: Vec3) => mul(v, 1 / Math.hypot(...v));

/** @param origin - Mounting centre on the panel.
 * @param end - End of the bezel, toward the viewer.
 * @param vertical - Local vertical, not parallel to the spindle.
 * @returns A right-handed face in drawing units, including a small strip
 * primitive. Both sloped banks and the flat centre use the same tooling. */
export function panelFrame(origin: Vec3, end: Vec3, vertical: Vec3 = up) {
  const n = unit(sub(end, origin));
  const u = unit(cross(vertical, n));
  const v = cross(n, u);
  const at = (x: number, y: number, h: number) =>
    add(origin, add(add(mul(u, x), mul(v, y)), mul(n, h)));
  const strip = (
    m: Press,
    x: number,
    y: number,
    h: number,
    width: number,
    height: number,
    angle = 0,
  ) => {
    const a = Math.cos(angle),
      b = Math.sin(angle);
    const point = (i: number, j: number) =>
      at(x + (a * i * width - b * j * height) / 2, y + (b * i * width + a * j * height) / 2, h);
    m.sheet(n, point(-1, -1), point(1, -1), point(1, 1), point(-1, 1));
  };
  return { n, u, v, at, strip };
}

/** @param origin - Panel surface.
 * @param end - Axial end of the raised ferrule.
 * @param radius - Outer radius in the host drawing.
 * @param reading - Normalised decorative readout. Independent of lamp brightness.
 * @param segments - Radial sampling of the housing, multiple of four.
 * @param display - One of three visual grammars. These are artwork, not a simulation.
 * @returns Synchronous, coating-neutral passes. Instrument engravings are
 * attached to their metal, lit strokes to their original lamp. The wafer sits
 * recessed, not coplanar with the rolled rim. The rear mates to a solid panel
 * and needs no end cap. The same dial fits any tilted or vertical panel. */
export function dial(
  origin: Vec3,
  end: Vec3,
  radius: number,
  reading: number,
  segments: number,
  display: "needle" | "ladder" | "levels",
) {
  const { u, v, at, strip } = panelFrame(origin, end);
  const depth = Math.hypot(...sub(end, origin));
  const h = depth * 0.83;
  const step = depth * 0.025;
  const precise = segments >= 24;
  const r = radius;
  const sweep = tau * 0.74;
  const start = Math.PI / 2 + sweep / 2;
  // Match the segment phase of PanelWriter.tube so the annular lip and
  // tapered skirt close exactly. A thick sloping step catches real light.
  const casing = (m: Press) => {
    const shoulder = at(0, 0, depth * 0.75);
    m.tube(origin, shoulder, r, r, segments, false);
    m.tube(shoulder, end, r, r * 0.91, segments, false);
    m.ring(end, u, v, r * 0.91, r * 0.78, segments);
    // This is a bore. Reverse the outside hint, not the radial winding:
    // looking off-axis into the assembly should reveal the inner wall.
    const edge = (i: number, z: number) =>
      at(0.78 * r * Math.cos((i * tau) / segments), 0.78 * r * Math.sin((i * tau) / segments), z);
    for (let i = 0; i < segments; i++)
      m.sheet(
        sub(end, edge(i, depth)),
        edge(i, h),
        edge(i + 1, h),
        edge(i + 1, depth),
        edge(i, depth),
      );
  };
  const plate = (m: Press) => {
    m.ring(at(0, 0, h), u, v, 0.78 * r, 0, segments);
  };
  const mark = (
    m: Press,
    angle: number,
    length: number,
    width: number,
    distance: number,
    height: number,
  ) => {
    strip(
      m,
      Math.cos(angle) * r * distance,
      Math.sin(angle) * r * distance,
      height,
      r * length,
      r * width,
      angle,
    );
  };
  const scale = (m: Press) => {
    const count = precise ? 24 : 12;
    for (let i = 0; i <= count; i++) {
      const major = i % (count / 6) === 0;
      mark(
        m,
        start - (sweep * i) / count,
        major ? 0.17 : 0.086,
        major ? 0.044 : 0.024,
        major ? 0.62 : 0.666,
        h + step,
      );
    }
    if (precise) {
      // A break in the index ring distinguishes major subdivisions even
      // at glancing angles. Real metal, no lighting painted into the dial.
      for (let i = 0; i < 6; i++)
        m.ring(
          at(0, 0, h + step),
          u,
          v,
          0.506 * r,
          0.482 * r,
          4,
          start - (sweep * (i + 0.96)) / 6,
          (sweep * 0.92) / 6,
        );
    }
  };
  const light = (m: Press) => {
    const z = h + 2 * step;
    if (display === "needle") {
      const a = start - sweep * reading;
      mark(m, a, 0.78, 0.058, 0.196, z + step * 0.5);
      m.ring(at(0, 0, z + step), u, v, 0.104 * r, 0, precise ? 12 : 8);
      // Only the aperture and its readout emit; no painted reflection.
      m.ring(
        at(0, 0, z),
        u,
        v,
        0.474 * r,
        0.408 * r,
        precise ? 14 : 7,
        start - sweep * reading,
        sweep * reading,
      );
    } else if (display === "levels") {
      for (let i = 0; i < 5; i++) {
        const amount = 0.28 + 0.43 * Math.abs(Math.sin(5 * reading + i * 0.71));
        strip(m, (i - 2) * 0.134 * r, (amount / 2 - 0.29) * r, z, 0.083 * r, amount * r);
      }
    } else {
      const roll = (reading - 0.5) * 1.7;
      for (let i = -2; i <= 2; i++) {
        const t = i * 0.147 * r;
        strip(
          m,
          -t * Math.sin(roll),
          t * Math.cos(roll),
          z,
          (i === 0 ? 0.87 : Math.abs(i) === 2 ? 0.34 : 0.53) * r,
          0.039 * r,
          roll,
        );
      }
    }
    // Lower status register, separated from the sweep by a physical gap.
    for (let i = 0; i < 4; i++)
      strip(
        m,
        (i - 1.5) * 0.12 * r,
        -0.568 * r,
        z,
        0.085 * r,
        (i < reading * 4 ? 0.116 : 0.04) * r,
      );
  };
  return { casing, plate, scale, light };
}
