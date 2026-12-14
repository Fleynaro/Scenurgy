import { author, canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";

export const preciseMetres = "9.1300000000000060000";
export const volumeInstruction =
  "Within the two surveyed work areas put exactly two houses, one at the marker, and three benches. Keep the painted forest. Continue the spine to two districts, with two shelters each; select the plots and feeder roads yourself.";

/** @param kit - Active Standard installation. @param west - Independent signed and clipped case.
 * @returns Ordinary typed intent with two unexpanded local populations and two independent
 * outer frontage counts. Only one particular house is pinned by the director. */
export function volumeIntent(kit: SiteInstallation, west = false) {
  const seed = parseWorldSeed(west ? 804217 : 522961);
  const root = playerGenesis(
    allocatePlayerDraft(seed, "644dd6d6-1835-4744-8fd5-d82ca59ed12a"),
    kit.metadata.lock,
  );
  const sketch: SiteSketch = {
    size: 19,
    cellSize: 3.8,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.28, richness: 0.44, hue: 167 },
    items: [
      { id: "cottages", form: "house", amount: [2, 2], include: ["gatehouse"] },
      { id: "gatehouse", form: "house", pin: [4, 4] },
      { id: "lookouts", form: "bench", amount: [3, 3], region: [4, 10, 12, 17] },
    ],
    samples: [{ at: [10, 8], layer: "forest", value: 0.37 }],
    links: [],
    courses: [
      {
        id: "spine",
        layer: "road",
        vertices: [
          [west ? 2 : 16, 1],
          [west ? 2 : 16, 17],
        ],
      },
    ],
    frontages: [
      {
        id: "harvest",
        type: "site:Tent",
        min: [west ? -26 : 20, 2],
        end: [west ? -2 : 45, 8],
        count: [2, 2],
      },
      {
        id: "orchard",
        type: "site:Tent",
        min: [west ? -26 : 20, 12],
        end: [west ? -2 : 45, 18],
        count: [2, 2],
      },
    ],
  };
  const draft = siteDraft(root, sketch);
  const shapes = {
    ...draft.shapes,
    "survey.houses": {
      kind: "volume",
      min: [west ? -15.2 : 9.13, -64, west ? 7.6 : 8.65],
      max: [west ? 38 : 41.7, 256, west ? 34.2 : 35.6],
    },
    "survey.lookouts": {
      kind: "volume",
      min: [west ? 26.6 : 25.25, -64, west ? 41.8 : 42.2],
      max: [west ? 49.4 : 47.83, 256, west ? 68.4 : 61.15],
    },
  };
  const constraints = [
    author.require(
      "measured.lookouts",
      "site:inside",
      author.ref("lookouts"),
      author.shape("survey.lookouts"),
    ),
    ...draft.constraints,
    author.require(
      "measured.houses",
      "site:inside",
      author.ref("cottages"),
      author.shape("survey.houses"),
    ),
  ];
  const command = canonicalJson({ ...draft, shapes, constraints }).replace(
    "[9.13,-64",
    "[" + preciseMetres + ",-64",
  );
  const { min, max } = draft.scope;
  const reply = canonicalJson({
    kind: "intent",
    intent: { entities: draft.entities, constraints, shapes, extent: { min, max, unit: "m" } },
    assumptions: [],
  }).replace("[9.13,-64", "[" + preciseMetres + ",-64");
  return { root, sketch, command, reply };
}
