# Provider fixture commands

[Engineering tools](../README.md) · [Provider testing contract](../../docs/TESTING_PLAN.md#4-mandatory-provider-test-manifest) · [Independent geometry oracles](../../docs/TESTING_PLAN.md#5-geometry-and-semantic-correctness-oracles)

Use the pinned Node version with `npm ci`. This test-side harness runs existing production providers through their public registry; it is not a second builder, a scene dispatcher, a release decision, or an asset generator for the client.

## Headless geometry

    npm run test:builder -- --list
    npm run test:builder -- --provider chair
    npm run test:builder -- --provider table --case trestle-walnut
    npm run test:builder -- --case chair/transformed-support
    npm run test:builder

Without a selector all **registered** cases run, not all engine tests. The [typed catalog](catalog.ts) identifies each by provider/case, stable seed(s), English oracle description and exact test file/title. These are handle names for reproducible tests, not spatial or semantic rules. `--list` does not start a worker. Unknown, ambiguous, duplicate or conflicting selectors never fall back to the full suite. The starter set includes:

| Case | Observations on real output |
| --- | --- |
| `chair/ladder-oak`, `chair/upholstered-walnut` | Distinct chair stock assemblies: measure emitted extents/foot contacts, point-test joined convex meshes and compare near/far triangle counts and slots. |
| `chair/transformed-support` | Independently check a translated quarter-turn on four real feet. A forged contact with a self-consistent recipe pin, insufficient work and missing floor evidence must not pass. |
| `table/apron-oak`, `table/trestle-walnut` | Intersect actual indexed top triangles at five points, inspect contact and knee-approach clearance, and check coarse slot identities. |
| `table/thin-long-boundary` | A long, thin admissible tabletop keeps extents and load/attachment contracts across seeds; excess width and a deliberately tiny budget are rejected. This case alone does not certify geometry. |

The [chair oracles](../../tests/integration/assets/chair.test.ts) and [table oracles](../../tests/integration/assets/table.test.ts) remain their canonical implementations and already belong to the full integration suite. Keep both their tests and the selectors together when renaming a title. Do not count a second invocation of the same cases as additional release coverage.

The [CLI](builder.mjs) calls the [headless runner](builder.ts) once, with specific files, escaped exact titles, one Vitest worker, 15-second oracle timeouts, two minutes overall and a 4 MiB output cap. No fixture name is a command, regex or filesystem path from the user. The result binds each executed verdict to its public case ID and prints the replay command, full Git revision, npm lock digest, Node version and clean/dirty state. Use the reported clean commit and `npm ci` to reproduce; a dirty-tree result is local feedback, not an exact-candidate attestation. A renamed test, zero/skipped cases, an unexpected executed test, invalid reporter output or child failure exits nonzero.

Run `npm run test:fixture-tools` for the [selection/accounting controls](builder.test.mjs). The local output is not the reviewed assertion manifest, an external authorization, a visual baseline, a physical-device result or a provider matrix for every installed pack. No core runtime or World state participates in this fixture selection.
