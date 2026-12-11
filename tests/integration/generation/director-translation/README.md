# Director translation integration oracles

[Generation suites](../README.md) · [Host boundary](../../../../apps/world-host/director-translation/README.md)

[Review tests](review.test.ts) feed scripted additions through real, independently authored [terrain and portal installations](fixtures.ts). They compare the actual gateway hash and World receipt, temporal/precision fidelity, source-span coverage, authorization, discovery pagination and editor lifetime. The mocks supply external output only; the admission and generation paths are production code.

[Transport tests](transport.test.ts) exercise a Node HTTP round trip on ephemeral loopback and inject malformed responses and excessive payloads. The local responder is **not** evidence of a live language model. Run both suites with `npm exec -- vitest run tests/integration/generation/director-translation`; no external API credential or HTTP service is needed.
