# Integration tests

[Tests](../README.md) · [Telemetry](../../packages/telemetry/README.md)

[Trace test](trace.test.ts) checks actual OpenTelemetry provider correlation with a serialized parent. Run npm run test:integration. The real worker boundary is tested in Playwright, not simulated here.

[OTLP cases](otlp.test.ts) use an ephemeral loopback HTTP receiver to validate official SDK trace, log and metric bodies and ensure HTTP 400 responses do not prevent subsequent operations. No production telemetry server or Docker is required for these cases.

[Transaction tests](transactions.test.ts) cover in-memory same-revision named-subject races, duplicate replies, hash conflicts, writer fencing, cancellation and independent verifier refusal. They are initial G11 prerequisites, not full physical/IndexedDB acceptance.

[Role binding and logical sessions](role-binding.test.ts) exercise admitted role identity relations against a committed World and compare every small pinned assignment with a direct equality and inequality oracle. Negative controls cover an extension evaluator, property operands, an incomplete candidate scope, and rule budget exhaustion across rejected branches and scheduler yields. The same fixture checks open versus closed membership, authored effect IDs in refutations, and equal soft scores across seeds and slice sizes. The [OTLP fixture](otlp.test.ts) checks solver attributes and explicit dispatch parentage on real SDK wire bodies.

Logical cancellation tests retire attempts before work, after a yield and during trusted callbacks. They check that pending policy and provisional objective scores cannot obscure cancellation. The loopback OTLP case also verifies that cancellation reaches the SDK as its own terminal outcome.

The [specialist graph OTLP case](otlp.test.ts) covers a successful cyclic plan and a missing producer under the same parent trace. It verifies aggregate graph attributes and the absence of job keys from the wire payload.
