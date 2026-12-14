# Stage 1 release preflight

[Engineering tools](../README.md) · [Stage 1 release decision](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order) · [Assertion mapping and evidence policy](../../docs/TESTING_PLAN.md#9-subsystem-coverage-and-executable-scenarios)

Run `npm run verify:stage1` in the checkout with the pinned Node version. It emits a JSON **pending** verdict and exits nonzero. The [entry point](verify.mjs) only inspects inputs: no network, suite dispatch, device enrollment, artifact creation, baseline acceptance or helpfully invented test results. A missing manifest is a release blocker, not a request to generate one. `npm run verify:foundation` remains a separate executable local regression suite. A green foundation run does not close T11.

## A focused local execution

After `npm ci` on the exact Node version in `.nvmrc`, choose one checked-in
[profile](local-profile.ts) from a clean checkout. The
[local command](local.mjs) does not run the rest of Stage 1.

| Source-only profile                  | Reproduce                                                                                 | Checks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GD02 provider substitution (default) | `npm run verify:stage1:local`                                                             | Three furnishing cases: an independent seating provider and cold recipe, measured refusal with bounded substitution, and a fixed pin.                                                                                                                                                                                                                                                                                                                                                       |
| GD04 signed frontage feedback        | `npm run verify:stage1:local -- --profile node-single-worker-signed-frontage-feedback-v1` | Four real [signed district cases](../../tests/integration/player/p20-district-floor-retry.test.ts): measured refusal then a legal storey on the same lot, byte-exact old cold replay, fixed-storey refusal without publication, and closed frontage distinct from native stock refusal.                                                                                                                                                                                                     |
| GD03 cross-pack regression support   | `npm run verify:stage1:local -- --profile node-single-worker-cross-pack-composition-v1`   | Five already reviewed source cases: a [mixed Standard publication and atomic refusal](../../tests/integration/player/p20-composed-world.test.ts), [an independently fitted apartment walk](../../tests/integration/settlement/shared-infill.test.ts), [a fitted house recovered in the ordinary Player](../../tests/integration/player/p20-fitted-home.test.ts), and a [cold market with independently supported native fixtures](../../tests/integration/player/p20-verge-market.test.ts). |

For GD01 source witnesses, run
`npm run verify:stage1:local -- --profile node-single-worker-chained-native-closure-v1`.
Four exact cases cover [inferred functions and locally derived treatment](../../tests/integration/generation/site-composition.test.ts)
and [physical fallback, cold replay and atomic refusal](../../tests/integration/generation/site-relational-treatment.test.ts).
The latter two use the explicitly linked relational edition. This neither
enables it in Standard nor closes the complete GD01 production gate.

These GD03 cases exercise different known production boundaries; they do not
claim a single city with every pack or replace novel scoped composition,
precommitted unseen properties, or any release assertion. One Vitest worker
runs exactly the listed cases, not their neighboring test cases.

The [shared fixture runner](../provider-fixtures/builder.ts) joins exact file
and title and rejects skipped, absent, duplicate or additional executed
cases. Each invocation uses one local worker. The only accepted nonempty
arguments are one exact checked-in `--profile` key; manifest, paths, test
pattern, maintenance and arbitrary worker flags cannot reach the runner.

The JSON result records source revision, lock file digest, Node profile, each
actually selected case and the child report digest. Exit 0 means only the
scoped source run passed; exit 1 means execution failed the checks and exit 2
means execution was blocked. Preflight advertises these recipes in
`localSourceProfiles` when the local npm entry exists. Its `expectedCases`
counts are planned, never observations, and every row is
`local-stage1-source` with `releaseAuthority: false`. There is no manifest,
release build approval or authenticated evidence. This GD04 slice does not
cover every refuted provider, missing capabilities, generic budget exhaustion
or the remaining release profiles.

## Inputs and names

The [input reader](inputs.ts) defaults to `test-results/stage1/manifest.json` (ignored generated evidence), or reads one local regular file with `npm run verify:stage1 -- --manifest /path/to/manifest.json`. Use an external/ignored path so adding a manifest does not change the source whose identity it records. Input is limited to 2 MiB and 4,096 rows per collection. The reader collects the current full Git commit, the SHA-256 of the actual package-lock bytes, the pinned Node version and checkout cleanliness. It never follows artifact references or executes commands inside a manifest. No arguments are forwarded to Playwright, a reproducer or an acceptance command.

The JSON envelope is `{version: 1, candidate, assertions, observations}`. It is a candidate's declaration of coverage, **not** the trusted release policy. All digests below are lowercase, full SHA-256 in hex:

- `candidate`: `revision` (full Git commit), `dependencyLockSha256`, and `buildSha256` (digest of the intended release build).
- Each assertion/profile row has `id` (`suite/gate/assertion-name`, such as `vision/V02/two-panes`), `profile`, `profileSha256`, `scope` (`full` or `stage1`), versioned `fixture` and `oracle` identifiers, `packLockSha256` and `kind` (`automated`, `physical-mobile`, `reviewed-visual`, `reviewed-architecture`, or `configured-adapter`). Repeat the assertion with a different profile to request separate evidence. A fixture ID identifies a case; it is not interpreted as an executable path.
- Each observation independently repeats those fields, the candidate fields, `artifactSha256`, `verdict` and integer `cases`. Only a positive case count and `passed` can match structurally. There is no manifest field that can authorize a reviewer, grant trust to a collector or make the command pass.

The [policy](preflight.ts) checks suite-qualified IDs and distinguishes the fixture, oracle, profile, hash and scope of each result. The gate-level floor covers the Stage 1 main and companion suites and ten presets; explicit assertion anchors prevent, for example, a different `generation/G24` case from replacing `generation/G24/physical-mobile`. A stale observation reports `StaleEvidence` against the assertion/profile key. Local emulation is not a physical-mobile result, even when everything else matches. Gate coverage is a **minimum**, not an exhaustive assertion catalog.

## Goal-driven production evidence

The [goal-driven gates](../../docs/GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates) use the manifest suite `goal-driven`. The preflight requires the following discriminator declarations independently of the ten named preset gates.

| Assertion                                            | Required evidence                                                                                                                                                                   |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `goal-driven/GD01/chained-goal-closure`              | Automated closure from a high-level demand through derived roles, requirements and physical witnesses.                                                                              |
| `goal-driven/GD02/independent-provider-substitution` | Automated substitution from an independently installed provider and a mandatory pin control.                                                                                        |
| `goal-driven/GD03/novel-scoped-composition`          | Automated novel scoped combinations, including a neighboring-context negative.                                                                                                      |
| `goal-driven/GD04/failed-first-alternative`          | Automated failed first realization, eligible alternative and clean rejection.                                                                                                       |
| `goal-driven/GD05/cumulative-work-limits`            | Automated cumulative budgets, repeatability and bounded progress.                                                                                                                   |
| `goal-driven/GD06/architecture-review`               | Reviewed architecture of the candidate using `kind: "reviewed-architecture"`. Review the production call paths, hardcoding, extension evidence and real independence of challenges. |

GD03 also requires two open property cohorts, `goal-driven/GD03/development-properties` and `goal-driven/GD03/unseen-properties`, both automated. Pin each input cohort as a separate versioned fixture; a common generator, profile and independent spatial oracle may serve both. A second profile with the same fixture cannot make development inputs unseen. The [current generalization protocol](../../docs/tests/GENERATION_GENERALIZATION.md) illustrates a bounded matrix and explains how used challenges become regressions. New cases and property oracles can be supplied without changing this verifier. The architecture review checks how challenges were selected, the results and counterexamples, and the wider production migration.

The [site composition suite](../../tests/integration/generation/site-composition.test.ts), [furnishing checks](../../tests/integration/generation/furnishing-goals.test.ts) and [independent extensions](../../tests/integration/generation/furnishing-extension.test.ts) exercise concrete slices. These anchors establish a minimum inventory. Actual source, run, review and profile provenance still require verification for the release.

## What keeps a candidate pending

The release-level, reviewed assertion inventory is incomplete. The per-profile local suites are not yet wired into a deduplicated release run; the [builder command](../provider-fixtures/README.md) implements a bounded headless subset, not the full provider matrix; release visual checks remain outstanding. The preflight does not run a substitute subset and call it Stage 1. It checks the candidate's claimed build pin for consistency, not trusted provenance of that build. A self-consistent observation reports `UnauthenticatedObservation`, never a pass. Authorized verification of the artifact bytes, source/build/profile binding, actual reviewed images, configured-adapter smoke and the sustained physical-phone G24 run remains separate work. Deliberate source or snapshot updates belong outside the verifier.

[Integration controls](../../tests/integration/release/README.md) exercise a clean temporary Git candidate and the actual CLI, not only its JSON classifier.

## Production module boundary

The [Vite plugin](production-boundary.ts) inspects resolved application and worker modules at build time. It prohibits the retired hall, crossing and river-site request readers and scene-wide coordinators, including lazy imports. Shared measurements, construction routines and the isolated historical regression harness remain usable. [Build tests](../../tests/unit/production-boundary.test.ts) exercise an aliased dynamic import, Windows and POSIX paths, a real worker build, and allowed geometry. This gate cannot recognize an entirely new hardcoded scene handler. The [goal-driven review](../../docs/GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates) still applies to new source.
