# World prompt relay

[Tools](../README.md) · [Local prompt host](../../apps/world-host/README.md) · [Vector editor](../../apps/client/generation/README.md) · [VectorMap contract](../../asset-packs/generation/contracts.ts)

This optional authoring operation translates one request into the **same
VectorMap v1** used for drawing, importing and exporting. It does not call
generation, store a discussion, choose an external tool, or modify the
editor. The author reviews the returned draft before applying it; the
local generator continues to own physical fit, reservations, deterministic
completion, native assets and geometry budgets.

This server-only composition lives in development tooling: Vite combines
the installed generation pack and generic prompt host, without giving
`world-host` a dependency on any asset pack.

## Operator installation and route

Use the existing [`SCENURGY_TRANSLATOR_*` environment configuration](../../apps/world-host/model-prompt/README.md#local-setup).
No new credentials or environment variables are required. Restart Vite after
changing operator settings. The installed asset vocabulary is prepared on
the first admitted World prompt, not during startup or a capability probe.
The developer server and built local preview
serve **HEAD /api/world-prompt** (204 when configured, 404 when disabled).
The capability probe does not send text or call a model.

An explicit submission sends a same-origin **POST /api/world-prompt** with
content type application/json:

    {"prompt":"Create a small medieval town on a river with a crossing","seed":321}

The server sends the prompt and fallback seed, together with bounded
[system instructions](instructions.ts), to the configured provider. No
previous drawing, files, URLs or credentials from the editor are accepted.
The configured provider receives user text, so do not include secrets.
The same-origin browser sees neither the destination nor the credentials.

The operator lock permits one in-flight request shared with Model prompts
and no more than six accepted starts per minute. Prompt input is at most
4,000 code units and 4 KiB UTF-8. The strict wire budget is 64 KiB and 256
elements per array; a large hand-authored file can still use Import's
distinct canonical VectorMap budget. The upstream operation has the same
operator-configured deadline as Model prompts and is cancelled if the local
caller disconnects. Invalid JSON, duplicates, tool calls and truncation are
refused. One explicit request makes at most one provider call; there are no
implicit retries.
Telemetry records only the operation kind, admitted status and outcome,
never the request, world seed, provider URL, model text or secret.

## Admission

The [codec](model.ts) returns exactly one kind:

- **map** with the admitted **map** object. Dimensions, scope, topology,
  counts, contexts and feature fields use the canonical VectorMap validator.
  Required class/provider pairs are checked against the actual registered
  stock; render representation controls are not physical requests.
- **clarification** or **unsupported** with a short **message** in the
  Director's language. Neither is an editable map or a partial substitution.

Unknown or invalid structure is rejected (422), excessive input/output is
413, cross-origin and nonloopback attempts are 403, rate/busy is 429, and
unavailable providers fail without leaking their raw response. Being a valid
map does not prove an exact native parameter combination or spatial fit:
conflicts, missing support and room/transport clearance still belong to
the real generator. Invalid outputs never become editor state, and offline
drawing/import/generation are unaffected. The local-only handler is not
an authenticated sharing or production multi-user endpoint.

Run the [world codec checks](../../tests/integration/world-prompt.test.ts)
and [dev/production host checks](../../tests/integration/model-prompt-host.test.ts).
Fixtures use a scripted OpenAI-compatible loopback response; they do not
claim behavior or availability of a paid model.
