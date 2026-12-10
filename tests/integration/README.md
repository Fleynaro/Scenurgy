# Integration tests

[Tests](../README.md) · [Telemetry](../../packages/telemetry/README.md)

[Trace test](trace.test.ts) checks actual OpenTelemetry provider correlation with a serialized parent. Run npm run test:integration. The real worker boundary is tested in Playwright, not simulated here.

[OTLP cases](otlp.test.ts) use an ephemeral loopback HTTP receiver to validate official SDK trace, log and metric bodies and ensure HTTP 400 responses do not prevent subsequent operations. No production telemetry server or Docker is required for these cases.

[Transaction tests](transactions.test.ts) cover in-memory same-revision named-subject races, duplicate replies, hash conflicts, writer fencing, cancellation and independent verifier refusal. They are initial G11 prerequisites, not full physical/IndexedDB acceptance.

[Role binding and logical sessions](role-binding.test.ts) exercise actual admitted IR, scoped subtype/design/subject candidates, fresh-only versus reuse policies, non-greedy hard selection and top-level soft preference search. The committed-World fixture additionally exercises local hard rules and open versus closed membership. These are logical feasibility tests, not geometry generation or durable storage acceptance.
