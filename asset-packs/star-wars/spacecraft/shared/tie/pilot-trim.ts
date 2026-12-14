import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { dial, panelFrame } from "../instrument-face";
import { across, add, front, mul, up } from "../panel-writer";
import type { Writer } from "./drawing";

/** Only the two close-up recipes press new panels; all stock ranges and
 * attachments survive. Diameters, pitch and station offsets below are in
 * metres in the shared pod's own frame, never screen-space decals. */
export type Detail = Extract<GalleryGeometryQuality, "high" | "ultra">;

/** @param origin - Centre of the 204 × 177 × 110 mm side display housing.
 * @param side - Reflected location, not an instruction to mirror lettering.
 * @param tier - Number of samples on the rolled lip and its recessed scale.
 * @returns Material passes for the shelf metal, instrument stock and five
 * separate luminous channels; changing their power cannot change geometry. */
export function sideGauge(origin: Vec3, side: number, tier: Detail) {
  // The front of a local-Z box pitched by +0.23 rad has its -Z face
  // pointing up and toward the pilot. Move 55 mm to that face, not to the
  // centre of the box: a vertical dial here would intersect the canted bezel.
  const n: Vec3 = [0, Math.sin(0.23), -Math.cos(0.23)];
  const f = panelFrame(origin, add(origin, n));
  const precise = tier === "ultra";
  // Leave a finger-width rail for a column of four independently picked
  // indicators. The spindle sits 19 mm inward of the centre of each bank.
  const clock = dial(
    f.at(side * 0.019, 0, 0.055),
    f.at(side * 0.019, 0, 0.077),
    0.066,
    side < 0 ? 0.63 : 0.34,
    precise ? 24 : 16,
    side < 0 ? "needle" : "ladder",
  );
  return {
    /** The instrument's sleeve and the stamped metal index scale meet
     * the console itself; no new material or draw call per graduation. */
    stock(m: Writer) {
      clock.casing(m);
      clock.scale(m);
      for (const s of [-1, 1]) f.strip(m, -side * 0.067, s * 0.062, 0.0558, 0.036, 0.003);
    },
    plate: clock.plate,
    /** The two columns differ in length and reading, like real independent
     * equipment. The values are graphic motifs, not simulated telemetry. */
    readout(m: Writer, index: number) {
      if (index === 0) {
        clock.light(m);
        return;
      }
      const y = (index - 2.5) * 0.027;
      f.strip(m, -side * 0.067, y, 0.056, index % 3 === 0 ? 0.016 : 0.029, 0.01);
      if (precise) f.strip(m, -side * 0.067, y + 0.009, 0.056, 0.029, 0.002);
    },
  };
}

/** @param m - Bezel slot of one front bulkhead.
 * @param side - Port (−1) or starboard (+1).
 * @param cy - Pod centre height. @param z - Panel skin, forward of the eye.
 * @param tier - Close-up fittings. Two stepped flanges bring the side
 * registers out of the sheet without crossing the clear central viewing cone. */
export function registerBed(m: Writer, side: number, cy: number, z: number, tier: Detail) {
  for (const sign of [-1, 1]) {
    const at: Vec3 = [side * 0.548, cy + sign * 0.169, z];
    // The left and right shoulders turn away from the eye. The closed back
    // is buried 1 mm in the wall. The raised landing is inset on every edge.
    m.beam(
      add(at, mul(front, 0.001)),
      add(at, mul(front, -0.027)),
      mul(across, 0.161),
      mul(up, 0.118),
      mul(across, 0.151),
      mul(up, 0.108),
    );
    // A vertical retaining strip at each side arrests the folded panel.
    // These have real shoulders; red LEDs remain flat apertures in between.
    for (const x of [-0.142, 0.142]) {
      const o = add(at, [x, 0, -0.03]);
      m.bar(add(o, mul(up, -0.092)), add(o, mul(up, 0.092)), front, 0.007, 0.008);
    }
    if (tier === "ultra") {
      for (const e of [-1, 1]) {
        const o = add(at, [0, 0.097 * e, -0.031]);
        m.bar(add(o, mul(across, -0.143)), add(o, mul(across, 0.143)), front, 0.01, 0.01);
      }
    }
  }
  // A triangular recessed tie at each end continues the diagonal cage
  // into the new vertical edge without obstructing the viewport.
  for (const sign of [-1, 1]) {
    m.bar(
      [side * 0.36, cy + sign * 0.33, z - 0.009],
      [side * 0.49, cy + sign * 0.33, z - 0.009],
      front,
      0.016,
      0.02,
    );
    m.bar(
      [side * 0.49, cy + sign * 0.33, z - 0.009],
      [side * 0.62, cy + sign * 0.28, z - 0.009],
      front,
      0.016,
      0.02,
    );
  }
}

/** @param m - One original lamp, retained as a separate hit surface.
 * @param side - Bank. @param sign - Upper/lower bus.
 * @param cy - Pod height. @param z - Bulkhead skin. @param index - Cell
 * within the bank (0..4). Each luminous cutout is flush with the pressed
 * front, not a floating emissive cube. In particular the broad white
 * quantity marks and narrow red indexes remain separately adjustable. */
export function registerLamp(
  m: Writer,
  side: number,
  sign: number,
  cy: number,
  z: number,
  index: number,
  tier: Detail,
) {
  const center: Vec3 = [side * (0.548 + (index - 2) * 0.057), cy + sign * 0.169, z - 0.0277];
  const f = panelFrame(center, add(center, mul(front, -1)));
  // The top row is a bank of tall narrow slots with staggered fill;
  // the lower row reads as a line of short switch annunciators.
  const high = sign > 0,
    count = tier === "ultra" ? (high ? 4 : 3) : 2;
  const cell = high ? 0.028 : 0.036;
  const size = high ? 0.02 : 0.026;
  for (let j = 0; j < count; j++) {
    const active = (index + j + (side === 1 ? 1 : 0)) % 4;
    f.strip(
      m,
      0,
      (j - (count - 1) / 2) * cell,
      0,
      active === 0 ? 0.013 : high ? 0.026 : 0.04,
      active === 2 ? size * 0.27 : size,
    );
  }
  if (tier === "ultra") f.strip(m, 0, sign * 0.073, 0, index % 2 ? 0.013 : 0.037, 0.005);
}

/** @param head - Original centre of the display.
 * A shallow sun hood contains the row of indicator lamps. Both the hood
 * and light strips use this surface frame; no gaps under the lowest keys. */
export function lampFace(head: Vec3) {
  const n: Vec3 = [0, Math.sin(-0.16), -Math.cos(-0.16)];
  const f = panelFrame(head, add(head, n));
  return {
    hood(m: Writer) {
      // A milled shoulder behind the LED windows leaves a dark land above
      // and below them. Top and side facets pick up incident light.
      m.beam(
        f.at(0, 0, 0.042),
        f.at(0, 0, 0.058),
        mul(f.u, 0.093),
        mul(f.v, 0.038),
        mul(f.u, 0.085),
        mul(f.v, 0.031),
      );
    },
    lamp(m: Writer, index: number, tier: Detail) {
      const count = tier === "ultra" ? 2 + (index % 3) : 2;
      for (let i = 0; i < count; i++)
        f.strip(m, 0.068 - index * 0.027, -0.016 + i * 0.011, 0.0585, 0.016, 0.007);
    },
  };
}
