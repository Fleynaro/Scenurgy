import { type JointOperation, type Workshop, side, sides } from "./workshop";
import type { V } from "./stock";

/**
 * Create a guided rocking assembly on an actual pair of curved soles,
 * not a hinge through the middle of the seat. For a convex faceted
 * runner a support changes at a known angle: once the next facet lies
 * flat on the floor, the active pivot advances by its true length.
 * Equal profiles on the two runners give a shared transverse axis.
 * @param b - Interactive workshop. Older static editions keep their own runners.
 * @param width - Spacing between sole centrelines, in metres.
 * @param depth - End-to-end plan length of each rocker.
 * @param rise - Bottom of tip relative to the middle ground contact.
 * @param radius - Runner stock radius.
 * @param frame - Seat or basket, including every fitted member.
 */
export function rollingJoinery(
  b: Workshop,
  width: number,
  depth: number,
  rise: number,
  radius: number,
  frame: () => void,
) {
  const count = 17;
  const centre = (count - 1) / 2;
  const pitch = depth / count;
  const point = (i: number) => {
    const u = 2 * i - count;
    // The central chord, not a solitary mathematical tangent, sits at
    // exactly zero. Both tips end at exactly the requested rise.
    return { y: (rise * (u * u - 1)) / (count * count - 1), z: (pitch * u) / 2 };
  };
  const facet = (i: number) => {
    const a = point(i),
      c = point(i + 1);
    return {
      y: (a.y + c.y) / 2,
      z: (a.z + c.z) / 2,
      length: Math.hypot(c.y - a.y, pitch),
      angle: Math.atan2(c.y - a.y, pitch),
    };
  };
  // Leave four safety facets at each tip outside the actuator's range.
  // The eight central corners are the instantaneous floor pivots. Their
  // world Z coordinates are signed *arc lengths*, not authored Z offsets.
  const limit = facet(centre + 4).angle;
  const floor = (i: number) => {
    const n = i - (centre + 0.5);
    let distance = pitch / 2;
    for (let offset = 1; offset < Math.abs(n); offset++) distance += facet(centre + offset).length;
    return Math.sign(n) * distance;
  };
  const steps: JointOperation[] = [];
  for (let i = centre - 3; i <= centre + 4; i++) {
    const from = facet(i - 1).angle,
      to = facet(i).angle;
    steps.push({
      kind: "hinge",
      pivot: [0, 0, floor(i)],
      axis: [1, 0, 0],
      radians: to - from,
      phase: [0.5 + (0.5 * from) / limit, 0.5 + (0.5 * to) / limit],
    });
  }

  b.moving(
    {
      id: "rock",
      path: ["runners"],
      label: "Rock back / forward",
      durationTicks: 96,
      initial: 0.5,
      motion: { steps },
    },
    () => {
      for (const s of sides) {
        const x = (s * width) / 2;
        for (let i = 0; i < count; i++) {
          const { y, z, length, angle } = facet(i);
          // Centre an oriented box one half-thickness above the tangent.
          // A rounded sole or an axis-aligned replacement would lift or sink
          // a rocking object near the handoff between two contact edges.
          const half = 0.64 * radius;
          b.board(
            "rocker." + side(s) + "." + String(i),
            "wood",
            [x, y + half * Math.cos(angle), z - half * Math.sin(angle)],
            [1.52 * radius, 2 * half, length],
            [-angle, 0, 0],
            2,
            0,
          );
        }
        // The visible bead above the sole is nonstructural and dropped
        // at distance. It follows the same rigid stroke as the entire frame.
        const cap = Array.from({ length: count + 1 }, (_, i): V => {
          const { y, z } = point(i);
          return [x, y + 1.28 * radius, z];
        });
        b.bend("rocker." + side(s) + ".bead", "wood", cap, 0.76 * radius, 1);
        b.foot(side(s), [x, 0, 0]);
      }
      frame();
    },
  );
}
