# Stage 1 release preflight

[Engineering tools](../README.md) · [Stage 1 release decision](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order) · [Assertion mapping and evidence policy](../../docs/TESTING_PLAN.md#9-subsystem-coverage-and-executable-scenarios)

Run `npm run verify:stage1` in the checkout with the pinned Node version. It emits a JSON **pending** verdict and exits nonzero. The [entry point](verify.mjs) only inspects inputs: no network, suite dispatch, device enrollment, artifact creation, baseline acceptance or helpfully invented test results. A missing manifest is a release blocker, not a request to generate one. `npm run verify:foundation` remains a separate executable local regression suite. A green foundation run does not close T11.

## Inputs and names

The [input reader](inputs.ts) defaults to `test-results/stage1/manifest.json` (ignored generated evidence), or reads one local regular file with `npm run verify:stage1 -- --manifest /path/to/manifest.json`. Use an external/ignored path so adding a manifest does not change the source whose identity it records. Input is limited to 2 MiB and 4,096 rows per collection. The reader collects the current full Git commit, the SHA-256 of the actual package-lock bytes, the pinned Node version and checkout cleanliness. It never follows artifact references or executes commands inside a manifest. No arguments are forwarded to Playwright, a reproducer or an acceptance command.

The JSON envelope is `{version: 1, candidate, assertions, observations}`. It is a candidate's declaration of coverage, **not** the trusted release policy. All digests below are lowercase, full SHA-256 in hex:

- `candidate`: `revision` (full Git commit), `dependencyLockSha256`, and `buildSha256` (digest of the intended release build).
- Each assertion/profile row has `id` (`suite/gate/assertion-name`, such as `vision/V02/two-panes`), `profile`, `profileSha256`, `scope` (`full` or `stage1`), versioned `fixture` and `oracle` identifiers, `packLockSha256` and `kind` (`automated`, `physical-mobile`, `reviewed-visual`, or `configured-adapter`). Repeat the assertion with a different profile to request separate evidence. A fixture ID identifies a case; it is not interpreted as an executable path.
- Each observation independently repeats those fields, the candidate fields, `artifactSha256`, `verdict` and integer `cases`. Only a positive case count and `passed` can match structurally. There is no manifest field that can authorize a reviewer, grant trust to a collector or make the command pass.

The [policy](preflight.ts) checks suite-qualified IDs and distinguishes the fixture, oracle, profile, hash and scope of each result. The gate-level floor covers the Stage 1 main and companion suites and ten presets; explicit assertion anchors prevent, for example, a different `generation/G24` case from replacing `generation/G24/physical-mobile`. A stale observation reports `StaleEvidence` against the assertion/profile key. Local emulation is not a physical-mobile result, even when everything else matches. Gate coverage is a **minimum**, not an exhaustive assertion catalog.

## What keeps a candidate pending

The release-level, reviewed assertion inventory is incomplete. The per-profile local suites are not yet wired into a deduplicated release run; the [builder command](../provider-fixtures/README.md) implements a bounded headless subset, not the full provider matrix; release visual checks remain outstanding. The preflight does not run a substitute subset and call it Stage 1. It checks the candidate's claimed build pin for consistency, not trusted provenance of that build. A self-consistent observation reports `UnauthenticatedObservation`, never a pass. Authorized verification of the artifact bytes, source/build/profile binding, actual reviewed images, configured-adapter smoke and the sustained physical-phone G24 run remains separate work. Deliberate source or snapshot updates belong outside the verifier.

[Integration controls](../../tests/integration/release/README.md) exercise a clean temporary Git candidate and the actual CLI, not only its JSON classifier.
