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

const signedSite = "tests/integration/player/p20-district-floor-retry.test.ts";

/** One GD04 source slice through independently measured signed stock and the
 * normal World writer. Positive physical fallback, exact pin and unavailable
 * frontage are separate cases, not substitutes for all GD04 failure modes. */
export const localSignedFeedback = {
  assertion: "goal-driven/GD04/failed-first-alternative",
  profile: "node-single-worker-signed-frontage-feedback-v1",
  reproduce:
    "npm run verify:stage1:local -- --profile node-single-worker-signed-frontage-feedback-v1",
  fixtures: [
    {
      id: "measured-failed-first-then-legal-same-lot",
      file: signedSite,
      title:
        "reopens a measured storey refusal inside the combined World without changing the signed lot",
    },
    {
      id: "old-recovered-archive-byte-exact",
      file: signedSite,
      title: "keeps the previous successful draw byte-exact after cold replay",
    },
    {
      id: "exact-storey-pin-no-publication",
      file: signedSite,
      title: "never relaxes an exact tall building pin or publishes a prefix",
    },
    {
      id: "closed-road-is-not-native-stock-refusal",
      file: signedSite,
      title: "distinguishes an enclosed public street from a rejected native parcel",
    },
  ] as const satisfies readonly (ExactVitestCase & { readonly id: string })[],
} as const;

/** Source smoke runs neither evaluate a release build nor authenticate its artifacts. */
export const localSourceScope = {
  scope: "local-stage1-source",
  releaseAuthority: false,
} as const;

const composedWorld = "tests/integration/player/p20-composed-world.test.ts";

/** Known GD03 regressions only. These are complementary native witnesses,
 * not one universal combined scene, unseen property inputs or a release run. */
export const localCrossPackComposition = {
  assertion: "goal-driven/GD03/local-cross-pack-regressions",
  profile: "node-single-worker-cross-pack-composition-v1",
  reproduce:
    "npm run verify:stage1:local -- --profile node-single-worker-cross-pack-composition-v1",
  fixtures: [
    {
      id: "standard-furnished-level-cave-and-district",
      file: composedWorld,
      title: "publishes a real furnished Level, cave and signed district together through Standard",
    },
    {
      id: "unsupported-cave-no-partial-publication",
      file: composedWorld,
      title: "does not publish the other packs when the independent rocky passage is unsupported",
    },
    {
      id: "shared-apartment-slab-and-private-room-native-walk",
      file: "tests/integration/settlement/shared-infill.test.ts",
      title:
        "walks from the public approach up a retained native slab opening to private rooms on both banks after cold restore",
    },
    {
      id: "player-continue-native-fitted-home-and-street",
      file: "tests/integration/player/p20-fitted-home.test.ts",
      title:
        "walks from independent Streetscape stock through a genuine fitted Building to both interior suppliers after Continue",
    },
    {
      id: "signed-market-independent-native-fixtures",
      file: "tests/integration/player/p20-verge-market.test.ts",
      title: "adds one independent native utility while preserving both market walks",
    },
  ] as const satisfies readonly (ExactVitestCase & { readonly id: string })[],
} as const;

const composition = "tests/integration/generation/site-composition.test.ts";
const relational = "tests/integration/generation/site-relational-treatment.test.ts";

/** Source witnesses for differently scoped derivation, followed by physical
 * fallback and refusal. This is not the complete GD01 production gate. */
export const localChainedClosure = {
  assertion: "goal-driven/GD01/local-chained-closure",
  profile: "node-single-worker-chained-native-closure-v1",
  reproduce:
    "npm run verify:stage1:local -- --profile node-single-worker-chained-native-closure-v1",
  fixtures: [
    {
      id: "inferred-roles-from-world-only-needs",
      file: composition,
      title:
        "Director requirements through production admission, goal closure and replay 01 supplies functions without any authored roles",
    },
    {
      id: "local-treatment-of-inferred-visitors",
      file: composition,
      title:
        "independent recombinations 17 applies a typed local finish to the inferred users of a work surface",
    },
    {
      id: "cold-exact-native-branch-after-first-refusal",
      file: relational,
      title: "replays the exact transitive treatment after a native symbolic alternative fails",
    },
    {
      id: "preserve-an-authored-finish-atomically",
      file: relational,
      title: "cannot erase a hard authored finish or publish a partially satisfied chain",
    },
  ] as const satisfies readonly (ExactVitestCase & { readonly id: string })[],
} as const;

const localProfiles = [
  localStage1Profile,
  localSignedFeedback,
  localCrossPackComposition,
  localChainedClosure,
] as const;

/** @param argv - Empty for the preserved default, otherwise one known profile key.
 * @returns A checked-in exact fixture list. No flag, selector, shell command or
 * path from an argument or candidate manifest reaches the test process. */
export function selectLocalProfile(argv: readonly string[]) {
  if (argv.length === 0) return localStage1Profile;
  if (argv.length === 2 && argv[0] === "--profile")
    return localProfiles.find((row) => row.profile === argv[1]);
  return undefined;
}

/** @returns Informational recipes. Case counts are expected, never observed;
 * listing a profile does not validate the checkout, dispatch a run or satisfy
 * a single release assertion. */
export function describeLocalProfiles() {
  return localProfiles.map(({ assertion, profile, reproduce, fixtures }) => ({
    ...localSourceScope,
    assertion,
    profile,
    reproduce,
    expectedCases: fixtures.length,
  }));
}
