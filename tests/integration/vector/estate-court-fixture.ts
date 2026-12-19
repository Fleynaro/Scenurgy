import type { VectorMap } from "@scenurgy/generation-pack";

/** An authored quiet patch on the proposed large deck of seed 162, not the
 * independent legacy play recess. Retain the original .85 district programme
 * when checking unchanged legacy yards: do not globally turn off their details. */
const quietCourt = {
  kind: "area", role: "context", id: "preserve-the-original-residential-lawn",
  points: [{ x: 63.18, z: -165.87 }, { x: 65.47, z: -165.87 },
    { x: 65.47, z: -163.59 }, { x: 63.18, z: -163.59 }],
  context: { urbanDetail: 0.72 },
} as const;

/** @param seed - Original regression world. @param detail - Global detail for this check.
 * @returns Local authored veto only for the one repurposed site, with no global theme change. */
export function legacyCourtFeatures(seed: number, detail = 0.85): VectorMap["features"] {
  return seed === 162 && detail >= 0.74 ? [quietCourt] : [];
}
