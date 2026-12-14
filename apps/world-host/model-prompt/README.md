# Asset Browser model prompts

This optional same-origin relay supports the Asset Browser's **Model prompt**.
A Model prompt can edit only the installed parameters of the open model.
The separate [world prompt](../../../tools/world-prompt/README.md) shares the local
operator configuration but uses its own authoring contract. The
[model codec](model.ts) admits parameter domains, limits the prompt to 4 KiB,
and accepts only a parameter patch, clarification or unsupported message.
The editor validates the complete amended draft with its normal builder
validator before scheduling a rebuild. No code, credentials, tool calls, or
scene instructions are accepted as a response.

## Local setup

Copy the [environment template](../../../.env.example) to `.env`, fill in
the model provider settings, and restart Vite. The Node host reads `.env`,
then `.env.local`, and finally the `SCENURGY_TRANSLATOR_*` process environment.
Set either `SCENURGY_TRANSLATOR_BASE_URL` (appends `/chat/completions`) or
`SCENURGY_TRANSLATOR_URL` (full endpoint), plus `SCENURGY_TRANSLATOR_MODEL`.
Supply the operator's API key in `SCENURGY_TRANSLATOR_API_KEY`. An explicitly
empty key disables a partial configuration; omit it for a backend that does
not require authentication. Remote endpoints must use HTTPS; a local test
backend can use HTTP on a literal loopback address.

Optional settings configure the reasoning effort, token budget, JSON mode,
sampling and deadline for the installed provider. The browser never receives
the configuration or credentials. The [Node relay](host.ts) accepts one
completed assistant text response and rejects tool calls, refusal, incomplete
output, duplicate JSON keys and excessive responses.

To check availability without invoking the provider:

    curl -I http://127.0.0.1:5173/api/models/prompt

A configured loopback server replies with HTTP 204 and its deadline in
`x-scenurgy-translation-timeout-ms`; a disabled one returns 404. The
[browser adapter](browser.ts) probes only after the author submits a prompt.
The [local endpoint](local-endpoint.ts) requires the same origin, caps decoded
JSON at 64 KiB and cancels the upstream request on disconnect. The regular
controls work when the relay is disabled.

Run the focused [host checks](../../../tests/integration/model-prompt-host.test.ts)
and [model codec checks](../../../tests/unit/model-prompt.test.ts) before
changing the relay or the wire contract.
