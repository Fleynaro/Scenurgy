import type { VectorMap } from "@scenurgy/generation-pack";

type CourtPlan = Readonly<{
  seed: number;
  region: "russia" | "american";
  street: number;
  radius: number;
  cabins: number;
  length: number;
  mirror: boolean;
}>;

/** @param site - The surveyed street centre, authored point controls and typed exterior context.
 * @returns An ordinary editable drawing. The original decimal centreline is kept in
 * the preset; the Editor applies its unchanged millimetre normalization on export. */
function court(site: CourtPlan): VectorMap {
  const { seed, region, street: z, radius, cabins, length, mirror } = site;
  return {
    version: 1,
    mode: "exterior",
    seed,
    context: { region, era: "modern", density: 0, walkLeftDemand: 1, walkRightDemand: 1 },
    features: [
      {
        kind: "area",
        role: "settlement",
        id: "garden-district",
        points: [
          { x: -152, z: -173 },
          { x: 332, z: -173 },
          { x: 332, z: 301 },
          { x: -152, z: 301 },
        ],
      },
      {
        id: "avenue",
        kind: "line",
        role: "road",
        width: 10,
        points: [{ x: 5, z }, { x: 123, z }],
      },
      {
        id: "fair",
        kind: "point",
        role: "object",
        at: { x: 64, z: 30 },
        need: { classId: "amusement-court", yaw: 0, params: { radius, cabins, length, mirror } },
      },
    ],
  };
}

/** Proven street-connected versions of the garden and pier, not automatic venues. */
export const amusementCourtExamples: readonly { name: string; map: VectorMap }[] = [
  {
    name: "Amusement · Garden fair",
    map: court({ seed: 261, region: "russia", street: 62.57164, radius: 15.8, cabins: 14, length: 6.4, mirror: false }),
  },
  {
    name: "Amusement · Boardwalk fair",
    map: court({ seed: 717, region: "american", street: 51.26524, radius: 19.6, cabins: 16, length: 8.4, mirror: true }),
  },
];
