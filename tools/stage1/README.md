# Stage 1 release preflight

[Engineering tools](../README.md) · [Stage 1 release decision](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order) · [Assertion mapping and evidence policy](../../docs/TESTING_PLAN.md#9-subsystem-coverage-and-executable-scenarios)

Run `npm run verify:stage1` in the checkout with the pinned Node version. It emits a JSON **pending** verdict and exits nonzero. The [entry point](verify.mjs) only inspects inputs: no network, suite dispatch, device enrollment, artifact creation, baseline acceptance or helpfully invented test results. A missing manifest is a release blocker, not a request to generate one. `npm run verify:foundation` remains a separate executable local regression suite. A green foundation run does not close T11.

## A focused local execution

After `npm ci` on the exact Node version in `.nvmrc`, run
`npm run verify:stage1:local` from a clean candidate checkout. This separate
[command](local.mjs) executes only the three [pinned furnishing cases](local-profile.ts)
for the local `goal-driven/GD02/independent-provider-substitution` slice:
an independently installed seating provider and cold recipe, actual geometric
refusal with bounded substitution, and an exact pin that must not be replaced.
The [shared fixture runner](../provider-fixtures/builder.ts) accepts only exact
executed file/title pairs and fails on skipped, absent or additional results.
It runs one local worker, with no shell commands or selectors read from evidence.

The JSON result identifies the source revision, lock file digest, Node profile,
exact case outcomes and the digest of the child process report. Exit 0 means
only this scoped source run passed; exit 1 is a failed run and exit 2 blocks
dispatch on a dirty/unavailable checkout, wrong Node version or unexpected
arguments. No manifest, snapshot updates, build pin or release approval is
produced. Release preflight is still pending; outside review, device and full
profile blockers are deliberately untouched.

## Inputs and names

The [input reader](inputs.ts) defaults to `test-results/stage1/manifest.json` (ignored generated evidence), or reads one local regular file with `npm run verify:stage1 -- --manifest /path/to/manifest.json`. Use an external/ignored path so adding a manifest does not change the source whose identity it records. Input is limited to 2 MiB and 4,096 rows per collection. The reader collects the current full Git commit, the SHA-256 of the actual package-lock bytes, the pinned Node version and checkout cleanliness. It never follows artifact references or executes commands inside a manifest. No arguments are forwarded to Playwright, a reproducer or an acceptance command.

The JSON envelope is `{version: 1, candidate, assertions, observations}`. It is a candidate's declaration of coverage, **not** the trusted release policy. All digests below are lowercase, full SHA-256 in hex:

- `candidate`: `revision` (full Git commit), `dependencyLockSha256`, and `buildSha256` (digest of the intended release build).
- Each assertion/profile row has `id` (`suite/gate/assertion-name`, such as `vision/V02/two-panes`), `profile`, `profileSha256`, `scope` (`full` or `stage1`), versioned `fixture` and `oracle` identifiers, `packLockSha256` and `kind` (`automated`, `physical-mobile`, `reviewed-visual`, `reviewed-architecture`, or `configured-adapter`). Repeat the assertion with a different profile to request separate evidence. A fixture ID identifies a case; it is not interpreted as an executable path.
- Each observation independently repeats those fields, the candidate fields, `artifactSha256`, `verdict` and integer `cases`. Only a positive case count and `passed` can match structurally. There is no manifest field that can authorize a reviewer, grant trust to a collector or make the command pass.

The [policy](preflight.ts) checks suite-qualified IDs and distinguishes the fixture, oracle, profile, hash and scope of each result. The gate-level floor covers the Stage 1 main and companion suites and ten presets; explicit assertion anchors prevent, for example, a different `generation/G24` case from replacing `generation/G24/physical-mobile`. A stale observation reports `StaleEvidence` against the assertion/profile key. Local emulation is not a physical-mobile result, even when everything else matches. Gate coverage is a **minimum**, not an exhaustive assertion catalog.

## Goal-driven production evidence

The [goal-driven gates](../../docs/GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates) use the manifest suite `goal-driven`. The preflight requires the following discriminator declarations independently of the ten named preset gates.

| Assertion | Required evidence |
| --- | --- |
| `goal-driven/GD01/chained-goal-closure` | Automated closure from a high-level demand through derived roles, requirements and physical witnesses. |
| `goal-driven/GD02/independent-provider-substitution` | Automated substitution from an independently installed provider and a mandatory pin control. |
| `goal-driven/GD03/novel-scoped-composition` | Automated novel scoped combinations, including a neighboring-context negative. |
| `goal-driven/GD04/failed-first-alternative` | Automated failed first realization, eligible alternative and clean rejection. |
| `goal-driven/GD05/cumulative-work-limits` | Automated cumulative budgets, repeatability and bounded progress. |
| `goal-driven/GD06/architecture-review` | Reviewed architecture of the candidate using `kind: "reviewed-architecture"`. Review the production call paths, hardcoding, extension evidence and real independence of challenges. |

GD03 also requires two open property cohorts, `goal-driven/GD03/development-properties` and `goal-driven/GD03/unseen-properties`, both automated. Pin each input cohort as a separate versioned fixture; a common generator, profile and independent spatial oracle may serve both. A second profile with the same fixture cannot make development inputs unseen. The [current generalization protocol](../../docs/tests/GENERATION_GENERALIZATION.md) illustrates a bounded matrix and explains how used challenges become regressions. New cases and property oracles can be supplied without changing this verifier. The architecture review checks how challenges were selected, the results and counterexamples, and the wider production migration.

The [site composition suite](../../tests/integration/generation/site-composition.test.ts), [furnishing checks](../../tests/integration/generation/furnishing-goals.test.ts) and [independent extensions](../../tests/integration/generation/furnishing-extension.test.ts) exercise concrete slices. These anchors establish a minimum inventory. Actual source, run, review and profile provenance still require verification for the release.

## What keeps a candidate pending

The release-level, reviewed assertion inventory is incomplete. The per-profile local suites are not yet wired into a deduplicated release run; the [builder command](../provider-fixtures/README.md) implements a bounded headless subset, not the full provider matrix; release visual checks remain outstanding. The preflight does not run a substitute subset and call it Stage 1. It checks the candidate's claimed build pin for consistency, not trusted provenance of that build. A self-consistent observation reports `UnauthenticatedObservation`, never a pass. Authorized verification of the artifact bytes, source/build/profile binding, actual reviewed images, configured-adapter smoke and the sustained physical-phone G24 run remains separate work. Deliberate source or snapshot updates belong outside the verifier.

[Integration controls](../../tests/integration/release/README.md) exercise a clean temporary Git candidate and the actual CLI, not only its JSON classifier.

## Production module boundary

The [Vite plugin](production-boundary.ts) inspects resolved application and worker modules at build time. It prohibits the retired hall, crossing and river-site request readers and scene-wide coordinators, including lazy imports. Shared measurements, construction routines and the isolated historical regression harness remain usable. [Build tests](../../tests/unit/production-boundary.test.ts) exercise an aliased dynamic import, Windows and POSIX paths, a real worker build, and allowed geometry. This gate cannot recognize an entirely new hardcoded scene handler. The [goal-driven review](../../docs/GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates) still applies to new source.
