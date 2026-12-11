import { expect, it } from "vitest";
import {
  buildSiteGeometry,
  defaultSiteStock,
  siteStockRegistry,
  solveSite,
  verifySite,
} from "@scenurgy/settlement-pack";
import type { SiteRequest, SiteStockRecipe } from "@scenurgy/settlement-pack";

/** The independent provider supplies a slanted metal instrument with a three-metre tip.
 * A cell is two metres wide. Its measured tip must reserve the adjacent station even
 * though its foundation consumes one cell. */
const mast: SiteStockRecipe = {
  form: "weather:sensor",
  provider: "weather:cast",
  type: "weather:Instrument",
  services: [],
  width: 1,
  depth: 1,
  floors: 1,
  maxFloors: 1,
  water: false,
  entrance: false,
  useApproach: false,
  build(frame) {
    frame.face("anemometer", "metal", 0x527a91, [-0.2, 0, -0.2], [0, 2, 3], [0.2, 0, -0.2]);
  },
  verify(item, mesh) {
    const batch = mesh.batches[0];
    return (
      mesh.batches.length === 1 &&
      mesh.owners[0]?.id === item.id &&
      batch?.material === "metal" &&
      batch.parts[0]?.part === "anemometer" &&
      batch.indices.length === 3 &&
      mesh.bounds.max[2] === 3
    );
  },
};
const kit = siteStockRegistry([...defaultSiteStock.rows, mast]);
const style = { period: 0, richness: 0.5, hue: 80 };
function survey(seed: number): SiteRequest {
  return {
    seed,
    style,
    size: 9,
    cellSize: 2,
    relief: 0,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    links: [],
    samples: [],
    items: [
      {
        id: "outside-temperature",
        form: mast.form,
        width: 1,
        depth: 1,
        floors: 1,
        support: "land",
        entrance: false,
        style,
        pin: [4, 4],
      },
    ],
  };
}

it.each([71, 101, 283])(
  "measures a linked recipe, restores its attributed faces and rejects an unlinked or clipped sensor, seed %i",
  (seed) => {
    const request = survey(seed);
    const result = solveSite(request, { stock: kit });
    if (result.kind !== "Witness") throw Error(result.detail);
    expect(verifySite(request, result.plan, kit)).toBe(true);
    expect(verifySite(request, result.plan)).toBe(false);
    const placed = request.items[0];
    if (!placed) throw Error("Missing instrument fixture");
    const clipped = { ...request, items: [{ ...placed, region: [4, 4, 4, 4] as const }] };
    expect(solveSite(clipped, { stock: kit }).kind).toBe("Unresolved");
    for (const detail of ["near", "far"] as const) {
      const mesh = buildSiteGeometry(result.plan, detail, 0, request.size, undefined, kit);
      const physical = mesh.batches.find((batch) => batch.material === "metal");
      expect(physical?.parts).toEqual([
        { owner: placed.id, part: "anemometer", firstFace: 0, faceCount: 1 },
      ]);
    }
    const broken = siteStockRegistry([{ ...mast, verify: () => false }]);
    expect(verifySite(request, result.plan, broken)).toBe(false);
  },
);
