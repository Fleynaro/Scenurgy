# Seated work and use rules

[Interior semantics](../README.md) · [Authoring contract](../../../../packages/rule-sdk/README.md) · [Layout checks](../../layout/README.md)

[Seated work](seated-work.rules.ts) derives a usable work surface from a scope goal and a seating assignment from a requested use. An existing compatible assignment can satisfy the corresponding slot. An idle worktop imposes no seating requirement. [Seated use](seated-use.rules.ts) separates mandatory access, a replaceable facing default and independent measured clearance. It operates on directed assignments irrespective of the concrete provider.

The formal station and lexical member never select meshes or grant authority. Geometric failure returns to the shared search. [Goal tests](../../../../tests/integration/generation/furnishing-goals.test.ts) and [provider substitution](../../../../tests/integration/generation/furnishing-extension.test.ts) exercise access, named seats, failure and replay. Run both with `npx vitest run tests/integration/generation/furnishing-{goals,extension}.test.ts` in a shell supporting brace expansion.
