# Release preflight controls

[Integration suite](../README.md) · [Verifier and input format](../../../tools/stage1/README.md) · [Testing plan](../../../docs/TESTING_PLAN.md#9-subsystem-coverage-and-executable-scenarios)

[Preflight tests](preflight.test.ts) make a wrong-suite V02, a missing MAT assertion family, an emulated G24, stale build/source/lock metadata and a mismatched measurement profile fail under their own keys. Even internally consistent metadata is deliberately not authenticated. The CLI test builds a clean temporary Git candidate, records its baseline and raw Git index, runs the actual verifier and checks that neither changed; an invalid flag cannot trigger a baseline update. The temporary checkout is removed after the test.

Run `npx vitest run tests/integration/release`. These tests verify the **verifier's rejection behavior**, not an engine gate, an approved visual or a physical-device run.

Goal-driven regressions require six suite-qualified production discriminators and distinct development and unseen property cohorts under GD03. They drop unseen evidence while inflating the development case count, reuse the same input fixture across profiles, try a visual or automated record in place of the GD06 architecture review, and confirm that unauthenticated metadata keeps the candidate pending.

[Local gate controls](local-profile.test.ts) verify that dirty source, wrong
runtime and arbitrary flags cannot dispatch a scoped source run. The default
GD02 and named GD04 profile fail even if a zero-execution child claims
success. [Preflight](preflight.test.ts) advertises their expected counts
without dispatch or release authority. The actual engine assertions run
separately with the [local reproduction commands](../../../tools/stage1/README.md#a-focused-local-execution).
