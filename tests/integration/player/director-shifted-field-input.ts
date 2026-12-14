import { author, canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";

export const shiftedSeed = parseWorldSeed(821309);
export const shiftedPaint: Cell = [16, 12];
export const shiftedWireOrigin = "14.000000000000000000001";

export const coarse = {
  pitch: 10.5,
  origin: [14, 7] as const,
  offset: [4, 2] as const,
  span: 3,
  blocked: [8, 9] as Cell,
};
export const displaced = {
  pitch: 3.5,
  origin: [7, 17.5] as const,
  offset: [2, 5] as const,
  span: 1,
  blocked: [3, 7] as Cell,
};

/** A new survey, independent of the precise path and rule fixtures. The
 * reserve is hard in absolute metres; the user controls a separate fine layer. */
export function shiftedDraft(kit: SiteInstallation, field: typeof coarse | typeof displaced) {
  const seed = field.span === 3 ? shiftedSeed : parseWorldSeed(927142);
  const root = playerGenesis(
    allocatePlayerDraft(seed, "317fb5c0-c927-4f8e-967c-ecf353107f5b"),
    kit.metadata.lock,
  );
  const sketch: SiteSketch = {
    size: 23,
    cellSize: 3.5,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.18, richness: 0.31, hue: 75 },
    items: [
      { id: "courtyard", form: "house", amount: [2, 2], region: [14, 14, 21, 20] },
      { id: "marker", form: "light", pin: [5, 11] },
    ],
    samples: [{ at: [17, 11], layer: "forest", value: 0.38 }],
    links: [],
  };
  const draft = siteDraft(root, sketch);
  const command = canonicalJson({
    ...draft,
    shapes: {
      ...draft.shapes,
      exclude: {
        kind: "field",
        channel: "site:paint.exclude",
        unit: "1",
        origin: field.origin,
        cellSize: field.pitch,
        samples: [
          [1, 2, 1],
          [2, 0, 1],
        ],
        interpolation: "cellConstant",
        bounds: [0, 0, 3, 4],
      },
    },
    // The conventional paint names do not make this field use map coordinates.
    constraints: [
      ...draft.constraints,
      author.require("field.exclude", "site:paint", author.shape("exclude")),
    ],
  }).replace('"origin":[14,7]', '"origin":[' + shiftedWireOrigin + ",7]");
  return { root, sketch, command };
}
