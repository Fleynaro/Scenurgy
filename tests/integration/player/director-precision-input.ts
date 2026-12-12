import { author, canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft } from "@scenurgy/settlement-pack/specialists";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";

export const precisionSeed = parseWorldSeed(722981);
const nonce = "2d40406e-78a4-4421-8b44-72e79c4ce44e";
export const movedPin: Cell = [5, 7],
  incompatiblePin: Cell = [3, 5];
export const exactLine = "21.375000000000000000001";
/** Mixed abstraction: only the lantern has a fixed pose. The two homes have
 * a count and an exact polygon, not placements or chosen building forms. */
export const precisionSketch: SiteSketch = {
  size: 19,
  cellSize: 4,
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  style: { hue: 180, period: 0.37, richness: 0.19 },
  samples: [],
  links: [],
  items: [
    { id: "homes", form: "house", amount: [2, 2] },
    { id: "beacon", form: "light", pin: [3, 4] },
  ],
};

/** @param kit - Independently installed ordinary Site edition. @returns Both
 * ordinary allowed Director input and a shareable exact preset candidate. */
export function precisionDraft(kit: SiteInstallation) {
  const root = playerGenesis(allocatePlayerDraft(precisionSeed, nonce), kit.metadata.lock);
  const draft = siteDraft(root, precisionSketch);
  const shapes = {
    ...draft.shapes,
    "course.safety-line": {
      kind: "path" as const,
      vertices: [
        [4.3125, 21.375],
        [27.625, 22.5],
      ] as const,
    },
    "zone.surveyed-yard": {
      kind: "region" as const,
      vertices: [
        [30.125, 40.25],
        [66.875, 42.875],
        [66.625, 65.25],
        [29.25, 66.125],
      ] as const,
    },
  };
  const constraints = [
    ...draft.constraints,
    author.require(
      "director.no-build",
      "site:course",
      author.shape("course.safety-line"),
      "exclude",
    ),
    author.require(
      "director.housing-boundary",
      "site:inside",
      author.ref("homes"),
      author.shape("zone.surveyed-yard"),
    ),
  ];
  const exact = (value: object) => canonicalJson(value).replace("21.375", exactLine);
  return {
    root,
    command: exact({ ...draft, shapes, constraints }),
    reply: exact({
      kind: "intent",
      intent: {
        entities: draft.entities,
        constraints,
        shapes,
        extent: { unit: draft.scope.unit, min: draft.scope.min, max: draft.scope.max },
      },
      assumptions: [],
    }),
  };
}
