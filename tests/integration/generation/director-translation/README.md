# Director translation integration oracles

[Generation suites](../README.md) · [Host boundary](../../../../apps/world-host/director-translation/README.md)

[Review tests](review.test.ts) feed scripted additions through real, independently authored [terrain and portal installations](fixtures.ts). They compare the actual gateway hash and World receipt, temporal/precision fidelity, source-span coverage, authorization, discovery pagination and editor lifetime. The mocks supply external output only; the admission and generation paths are production code.

[Transport tests](transport.test.ts) exercise a Node HTTP round trip on ephemeral loopback and inject malformed responses and excessive payloads. The local responder is **not** evidence of a live language model. Run the suites with `npm exec -- vitest run tests/integration/generation/director-translation`; no external API credential or HTTP service is needed.

[Local development endpoint](local-endpoint.test.ts) serves real loopback HTTP with a scripted transport. It checks the body-free probe, exact origin and media type, byte bounds, refused authority fields, concurrency limit, upstream cancellation and slot recovery after a disconnected caller.

[Fresh world prompts](world-prompt.test.ts) compare admitted requests with the manual authoring path across installed types, including exact numeric input, a full catalog follow-up and a painted site with more expanded samples than raw wire entries. [Local host integration](vite-host.test.ts) creates temporary operator settings and sends Chat Completions requests to an ephemeral responder through real Vite dev and preview servers. It checks credential isolation and the upstream request format. No vendor connection is needed.

[World prompt regressions](world-prompt.test.ts) also distinguish an exact two-house requirement from a density interval. They require the compact site form to disclose named features and all aggregate measures, and the second-stage catalog to expose their corresponding operations. Hourly traffic analysis is a negative control.
