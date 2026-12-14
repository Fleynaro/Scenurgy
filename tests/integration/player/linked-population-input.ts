import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";

export const preciseDensity = "9.25000000000000000000";

/** @param kit - Exact installed Standard edition. @returns A portable mixed draft
 * with a named quantitative requirement and a previously field-owned membership. */
export function linkedPopulation(kit: SiteInstallation) {
  const context = allocatePlayerDraft(
    parseWorldSeed(918304),
    "4687afa6-878a-4edc-9c66-5d78fed75949",
  );
  const root = playerGenesis(context, kit.metadata.lock);
  const sketch: SiteSketch = {
    size: 19,
    cellSize: 4.75,
    relief: 0,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    style: { hue: 77, richness: 0.22, period: 0.4 },
    samples: [{ at: [2, 4], layer: "rock", value: 0.35 }],
    links: [],
    zones: [
      {
        id: "trades",
        vertices: [
          [3, 2],
          [13, 2],
          [13, 11],
          [3, 11],
        ],
      },
    ],
    items: [
      { id: "desks", form: "work", density: [9.25, 11.2], include: ["counter"], zones: ["trades"] },
      { id: "counter", form: "table", pin: [6, 6] },
      { id: "signpost", form: "light", pin: [14, 13] },
    ],
  };
  const base = siteDraft(root, sketch);
  const command = canonicalJson({
    ...base,
    constraints: base.constraints.map((row) =>
      row.id === "density.0" ? { ...row, id: "market-density" } : row,
    ),
  }).replace("9.25,11.2]", preciseDensity + ",11.2]");
  return { context, root, sketch, command };
}
