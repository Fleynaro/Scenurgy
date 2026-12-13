import type { ExactVitestCase } from "../provider-fixtures/builder";

const furniture = "tests/integration/generation/furnishing-extension.test.ts";

/** One executed local discriminator, not the complete GD02 release profile.
 * Address the real public World cases by exact file and title so reruns cannot
 * turn skipped or replaced tests into successful evidence. */
export const localStage1Profile = {
  assertion: "goal-driven/GD02/independent-provider-substitution",
  profile: "node-single-worker-furnishing-v1",
  reproduce: "npm run verify:stage1:local",
  fixtures: [
    {
      id: "independent-pack-and-cold-recipe",
      file: furniture,
      title:
        "binds an independent seating sibling, preserves its physical recipe and recovers its relation with no replanning",
    },
    {
      id: "measured-failure-and-bounded-substitution",
      file: furniture,
      title:
        "exhausts exactly one geometric trial below the settle's actual height then retries the original command and commits the shorter provider alone",
    },
    {
      id: "hard-provider-pin-no-publication",
      file: furniture,
      title:
        "honors an explicitly pinned settle even when a sibling would fit the requested height",
    },
  ] as const satisfies readonly (ExactVitestCase & { readonly id: string })[],
} as const;
