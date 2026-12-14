# Director translation review

[World composition host](../README.md) · [Director and input contract](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#3-director-contract) · [Shared admission](../../../packages/contracts/admission/README.md)

An optional **read-only** service offers a text interpretation for inspection. It cannot execute a command, discover another setting, allocate identities, weaken a retained constraint, choose a package, or write a World. No transport is enabled implicitly.

## Fresh worlds and model prompts

A [fresh world review](../../client/player/prompt-world.ts) starts with public controls for one or all installed world types. It sends the original description and omits the active draft, save data and world seed. The [composer codec](../../client/player/site-editor/prompt.ts) packs repeated objects into counts and painted areas into points, lines or rectangles. It expands those locally into the same checked sketch as a hand edit. Each raw array is limited to 256 entries. Locally expanded paint has its own 4,096-visit budget.

For multiple installations, [automatic discovery](form-discovery.ts) prices the serialized provider messages in UTF-8. If the original request reaches 10,000 bytes, the first page retains all form IDs, titles, control names and extension labels. A compound field may supply a shorter overview; independent panels advertise their field IDs and can be expanded as whole panels. On a deferred form, a `catalog` answer without packs uses the one follow-up to send that exact selected form. Its answer must stay on the requested type or diagnose a problem. Explicit pack lookups still request scoped Director vocabulary. A page that cannot fit asks the user to select one type rather than truncating the brief or hiding providers. Explicitly selected forms and direct Director mode bypass this overview.

Instructions preserve sparse requests, densities, ranges and exceptions. When an installation lacks a needed operation the model should report that gap. A guessed fixed number of houses would lose a housing density requirement. Semantic fidelity still needs human review.

When the form is insufficient the model may request the complete available vocabulary of one offered installation. Direct Director mode starts there. [Discovery](discovery.ts) checks every page against the retained setting and lock. The [message builder](world-prompt.ts) derives compact types from the public Director schema, preserves operation signatures, shares repeated usage notes and omits provider internals. The model can express entities, constraints and strengths, shapes, local rules, overrides, extent and commitment groups. [Composition](creation.ts) preserves exact numeric tokens and binds these to a fresh local envelope. No model choice can replace grants, set partial commitment, name live entities or choose a network destination.

The review issues at most two provider calls under one deadline. A direct Director request takes one. Unknown fields, unsupported vocabulary and invalid data fail before applying a proposal. The editor offers explicit approval, editing or discard. A valid draft can still fail physical planning. The provider may also ask for clarification or identify unsupported or contradictory requirements.

A [model prompt](../../client/gallery/README.md#generate-from-a-model-prompt) sends only one builder's public metadata, parameter domains, current values and description of the desired change. Its [reply](model.ts) is a partial settings update. Validation precedes local regeneration and the whole change is undoable together. This path has no World authority.

The [world suite](../../../tests/integration/generation/director-translation/world-prompt.test.ts) covers every installed world type, scoped vocabulary, raw input limits and expanded strokes. The [host suite](../../../tests/integration/generation/director-translation/vite-host.test.ts) exercises dev and built preview with temporary credentials and a local HTTP responder.

## Use and lifecycle

The following steps cover additive interpretation in **Describe more requirements**.

1. On the trusted host create a [TranslationSession](session.ts) with the same metadata catalog and `GenerationAuthority` as the form. Give it a transport only if an operator configured one. An explicit Review action calls `review(prompt, originalCommandJson, signal)`. A call without a backend returns `disabled`, not a fabricated interpretation. Neither importing the module nor typing in an editor performs I/O.
2. The session strictly decodes and admits the host-bound draft, discovers **all** eligible metadata through bounded pages of the real `Catalog.Discover` operation, then supplies the model with the authorized setting, lock digest, shared grammar, editable intent and prompt. Top-level authority, identity, revision, continuity and seed are not sent. Human-entered names and references in the editable intent **are** sent to the configured service; this is an explicit user action, not background monitoring.
3. The [shared lossless editor](../request-editor/README.md) preserves numeric tokens. The [proposal reader](proposal.ts) accepts additions to roles, shapes, constraints, request-local typed rules and new parameter contexts. For example, an added rule can set a finish on whichever seat an existing Work provider derives. This does not replace a prior rule or add an override; the same gateway checks authority, unique `local:` names and operand types. The review identifies the matched role and relation and shows the exact appended rule. Each addition has a nonempty source span, and every non-whitespace part of the prompt must be accounted for. Offsets are half-open UTF-16 editor offsets, never between surrogate halves. Exact JSON numeric tokens, omitted/explicit seed or revision, existing rules, overrides and commitment groups survive unchanged. To **change** an existing requirement, edit the original using the trusted form/JSON editor, do not let a model replace it. A model can report ambiguity, lack of support or a suspected contradiction instead of producing a misleading partial draft; these diagnoses are not solver proofs.
4. Proposed bytes pass the **same** gateway again. A `review` result carries the ordinary draft, admitted hash, lock, source pointers and explicit assumptions. Display this as plain text, including hard/soft strengths; check `isCurrent(result)` before offering to apply it. An authorized host can allocate the final command envelope after approval and must admit any rebound or edited command normally. Review has no side effect on journals, reservations, generation or saved slots.
5. Call `invalidate()` synchronously on every input, seed, setting or lock change or editor disposal. A new call supersedes the previous one. Explicit abort, stale edit, timeout, unavailable transport, contract fault and model clarification are distinct. Prompt coverage and assumptions do **not** prove linguistic fidelity: a human still needs to inspect the proposed intent. Ordinary admission is not proof of feasible geometry. If the added rule pins that seat inside a retained exact exclusion, generation refuses the combined request without changing the saved World.

For a scoped fallback such as “two storeys for these roles; three in this child ward”, append distinct typed context rows on previously unscoped roles. They may inherit an already present parent. The existing authoring gateway supplies lexical precedence and gives a direct hard constraint priority. Review shows each context, its parent, declared roles, exact parameter values and direct hard settings on those roles. The additive session refuses moves into a second scope, replacement of an old effective default, and redirection of an existing commitment that names an inherited predicate. The original numeric and context records remain unchanged. This is not a new runtime solver or a way to edit a published world. See [the production checks](../../../tests/integration/generation/director-translation/scoped-contexts.test.ts) for a counted population, hard exception, an unscoped sibling and rejected edits.

The host allows 4 KiB UTF-8 of prompt, 64 KiB per JSON document, depth 32, 6,144 nodes, a separate 131,072 UTF-16-unit budget for numeric source paths/tokens, and at most 192 scoped symbols after excluding host-only provider records (up to eight pages of 100). If discovery is incomplete there is no model call. A reply contains at most 32 edits and eight assumptions. The wall deadline is 15 seconds by default (host may set 1–60,000 ms); no retry, polling, per-frame requests or unbounded model tool calls. The OpenTelemetry observation hook emits only a fixed operation name and terminal classification, never prompt, request body, bearer, generated text or model error body.

## Configuring the host transport

From the repository root, run `cp .env.example .env`, fill in `SCENURGY_TRANSLATOR_API_KEY` on your machine, then start `npm run dev`. To run a built client locally, use `npm run build` followed by `npm run preview`. Both Node servers read the repository's `.env`, followed by `.env.local`. Exported shell variables take precedence over both files. Restart the server after editing settings. The [example](../../../.env.example) selects [MixRoute GPT-6 Luna](https://mixroute.ai/models/gpt-6-luna/) at `https://api.mixroute.ai/v1`, model ID `gpt-6-luna`, with medium reasoning, a 4,096-token request and a 60-second deadline. Its explicitly empty API key disables the relay until you fill it in. Keep credentials in the root operator file or the Node environment, outside client assets and `VITE_*` variables.

All rows below use the prefix `SCENURGY_TRANSLATOR_`. The [operator configuration](operator-config.ts) constructs one Chat Completions request for either editor.

| Setting                          | Behavior                                                                                                                                                                                                                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BASE_URL` or `URL`              | Supply one. `BASE_URL` includes any API version path, e.g. `https://api.mixroute.ai/v1`. The relay appends `/chat/completions`. The legacy `URL` accepts a complete endpoint. Use HTTPS or HTTP on literal `127.0.0.1` or `[::1]`. The relay rejects URL credentials, query strings, fragments and redirects. |
| `MODEL`                          | Required provider model ID. The adapter has no built-in model or URL.                                                                                                                                                                                                                                         |
| `API_KEY` or `BEARER`            | Supply one for an authenticated service. Only the upstream Authorization header carries the key. For a keyless local server, omit both lines.                                                                                                                                                                 |
| `REASONING_EFFORT`               | Optional. Choose an effort supported by the selected model from `none`, `minimal`, `low`, `medium`, `high`, `xhigh`.                                                                                                                                                                                          |
| `MAX_TOKENS`, `MAX_TOKENS_PARAM` | Integer from 1 to 65,536, default 4,096. The field defaults to `max_tokens`. Set `max_completion_tokens` when the provider requires it. The host's separate 64 KiB wire limit still applies.                                                                                                                  |
| `JSON_MODE`                      | Optional `true` adds `response_format: {"type":"json_object"}`. Omission or `false` uses the model's ordinary text output. The editor validates both.                                                                                                                                                         |
| `TEMPERATURE`, `TOP_P`           | Optional decimal sampling settings in [0, 2] and [0, 1], respectively. Unset fields are omitted from the request.                                                                                                                                                                                             |
| `TIMEOUT_MS`                     | Integer from 1 to 60,000. Default 15,000. The example opts into 60,000 to allow reasoning time. The same deadline covers the editor's discovery and translation work.                                                                                                                                         |

To verify local configuration without sending a prompt or invoking the provider, run `curl -I http://127.0.0.1:5173/api/director/translate` (preview uses port 4173). A configured server replies with HTTP 204, `x-scenurgy-translation: 1` and its deadline in `x-scenurgy-translation-timeout-ms`. A disabled one returns 404. Incomplete configuration also produces a server warning naming the relevant setting without its value. The browser probes on demand before sending a request.

The [loopback relay](local-endpoint.ts) requires a local peer and Host, a matching HTTP Origin including port, and a JSON POST. It admits one interpretation at a time and six starts per minute. Both the upload and the upstream HTTP response are bounded to 64 KiB. A disconnect cancels upstream work. Static file hosting needs an explicitly installed service for text editing. A multi-user deployment needs its own authenticated endpoint and per-user quotas.

A custom Node host can import `configuredTranslationTransport` from `@scenurgy/world-host/director-translation/host` with its own settings object or process environment. The [HTTP adapter](host.ts) accepts one completed assistant text choice. It rejects tool calls, refusals, truncation, malformed UTF-8 and oversized responses. [Browser code](browser.ts) speaks only to the local route. The reviewed draft still passes the editor's own admission checks.

## Evidence and boundaries

Run `npm exec -- vitest run tests/integration/generation/director-translation`. The [integration suite](../../../tests/integration/generation/director-translation/README.md) compares independently authored surface and passage requests with scripted interpretations, checks identical gateway hashes, verifies that only the separate generation call publishes and exercises actual HTTP **on loopback with a scripted responder**. Negative controls exercise scope and precision, duplicate keys, unsupported vocabulary, skipped clauses, stale and late replies, timeout and network/body bounds. The [player browser tests](../../../tests/browser/player-translation.spec.ts) exercise the visible review, explicitly separate generation, editing and stale-response rejection with scripted replies. An operator-configured smoke through a reviewed intent and downstream geometry remains a separate release obligation.

## Active rule metadata

Both [full creation](creation.ts) and [additive review](session.ts) accept `ruleGuide` from the [registered packs](../../client/composition/rule-catalog.ts). [Discovery](discovery.ts) starts with the host-selected catalog and setting. Only a visible rule can receive its authored name and the three lists in `policy` (activating operations, involved types and other operations). Typed links are filtered again by exact ID and symbol kind. [Prompt formatting](world-prompt.ts) renders each effect as `[id, strength, replaceable]` and documents both tuple orders. This keeps the existing prompt and HTTP bounds. Extended prose, source paths, formal World bindings, search attempts and program bodies remain local to the [rule explorer](../../client/player/inspector/README.md). Simple form requests still require no catalog follow-up.

A compatible new pack can contribute its own guide with its normal registration. Its name in a prompt gives the model no new authority. The [full prompt regression](../../../tests/integration/generation/director-translation/world-prompt.test.ts) checks two settings and the compact grammar limit. The [additive case](../../../tests/integration/generation/director-translation/site.test.ts) supplies a hidden trigger and a foreign definition and checks that neither escapes discovery.

## Scoped vocabulary and live development check

A pack can supply short operand, measurement and implementation notes through `ReviewOptions.usage`. The [session](session.ts) attaches them only to discovered symbols. The [site vocabulary](../../../asset-packs/settlement/semantics/site-stock.ts) derives the available forms for each use from the installed stock and explains route flags, directions, footprints and service bindings. The [player](../../client/player/text-review.ts) displays those notes with proposed roles and operations. A note is descriptive. It cannot add a symbol or authorize an edit. The model can ask for clarification when an available implementation has the wrong physical scale. A human must still check that interpretation.

On 2026-12-11, fresh GPT-6.2 Astra agents answered synthetic Russian requests through a temporary Chat Completions loopback relay. The model received only the ordinary adapter payload. No prepared proposal, engine source, scenario ID or answer key was given. The test used a 60,000 ms operator limit. Local Chromium software rendering used the [gamepad workaround](../../../docs/GOAL_DRIVEN_MIGRATION.md#verification-by-revision).

- Two host-only probes took about 23 seconds each. A workplace west of a water source retained both a path and the inferred seat through journal recovery. Two trading points shared a lamp and preserved exact pins at (5,9) and (8,9) with 2.7 m spacing. A pre-existing lamp and twenty wet cells remained in both surveys.
- A separate browser probe exposed two interpretation failures. A terse connection label hid pedestrian support. Then a generic storage role allowed a shelf where a separate warehouse had been requested. After the vocabulary changes another model asked for clarification before any generation. A full warehouse remains unsupported by that stock. The review is an explicit safety boundary for interpretation quality.
- In a new player request the model added a drinking water source, two northern trading points, a shared lamp and a two-edge pedestrian graph. The [review capture](reviewed-intent.webp) shows the complete proposal and sources after about 21 seconds, before any generation worker started. After explicit review the [production player path in the development browser](reviewed-world.jpg) published revision 1 with a well, two stalls and one lamp. The image joins the camera and World details captures from that same scene. Shared service identity does not measure illuminance.

The loopback bridge was temporary. It supplies development feedback and no running endpoint for the next checkout. These few examples give no quality guarantee for arbitrary language, and the signed release profile for GP02 remains pending.

## Mixed-scale site prompts

The site [field grammar](../../client/player/site-editor/prompt.ts) can express named terrain, item-to-feature distances, groups, named members, density, foundation coverage and global caps directly. [Discovery](discovery.ts) supplies the same operations for advanced Director requests. A river with an unspecified course needs a name when something refers to it. An unrelated patch of painted water cannot stand in for that course. [Worked forms](../../client/player/site-editor/README.md#mixed-detail-in-a-single-request) explain the units.

On 2026-12-12 isolated GPT-6.2 Astra agents received the literal messages produced by the auto-selection path. The temporary harness passed their unedited replies through the ordinary parser, admission, generation and cold site reader. These checks exercised model interpretation without an external provider key. The browser regression separately uses a scripted HTTP response.

- “Лес, река, поляна. У реки дом.” produced three named features and one house with a near constraint on the river. The model left both the house and the course unpinned. The clearing was independent. The stronger [menu example](../../client/player/examples/current.json) deliberately requires the entire house to be in the clearing as well.
- A 100 m square field with two outdoor work positions, a shelf pinned at [3,3] and 8–12 trees per hectare produced two tables, two benches, the pinned shelf and 11 trees at seed 82340. One population represented each of the two numerical requirements.
- A requirement for a blue roof only triggered a catalog follow-up and then an unsupported result. The installed whole-object palette cannot guarantee an isolated roof finish. A cupboard request was also declined. A shelf is a different physical object.

These results establish usable representations and a few observed translations. They cannot predict the behavior of a specific configured endpoint or guarantee the fidelity of every future prompt.

### Optional extension detail

The player lists editable extension labels by namespace only when the active edition
adds public vocabulary. A form reply can request one catalog with an optional nonempty
`packs` array. The host retains the stock vocabulary and includes the selected public
extensions with their rule explanations. Omitting the selection still requests the
complete catalog. The selection has no effect on execution, admission or the lock.
Unknown names, stale installations and incomplete or oversized discovery fail explicitly.
No implementation path, evaluator or provider identifier is part of the overview.

The compact form guidance and the detailed catalogue have independent budgets.
Detailed rows are grouped by declaration kind, preserving all offered IDs and
operand signatures while omitting repeated defaults; the prompt explains the
short field names. The creation and additive review views allow up to 192 editable declarations
within the same document byte, nesting and node ceilings. An oversized discovery
refuses before provider contact rather
than sending an incomplete catalogue or omitting an independent pack.

For fresh Director requests, a [table presentation](vocabulary-table.ts)
above 17 KiB of UTF-8 terms can use two additional conventions. `common[kind]`
holds a field definition or an effect list only if it is identical for **every**
row of that kind. A string in `a` uses one letter per argument; the table includes
its complete `domains` legend. A qualified or unfamiliar domain preserves the entire
original argument array. Notes and labels do not move. The host uses the smaller
representation only when the legend and instructions cost less than the saved bytes.

The [translation regression](../../../tests/integration/generation/director-translation/broad-table.test.ts)
expands the actual messages and compares every declaration with the ordinary
additive table. Its 21,000-byte check covers joined system and user content for
that request, not a guarantee for every possible extension, description or
4 KiB prompt. It does not raise the 64 KiB input limit or register a new catalog.

A multi-form discovery over 8 KiB of UTF-8 **complete relay data** (including
the user’s description) can use a separate
[form table](form-table.ts). The host describes each form as title, hint, fields
and optional extension labels. A scalar keeps its label, string default and all
options (omitting options for numeric inputs); a required compound keeps its
entire object guide. The reply is still ordinary keyed JSON. A single form,
unrecognized descriptor, additional qualifier or numeric source outside that
grammar retains the full input **without reserialization**. The host checks
that the shorter format saves space even after the extra JSON string escapes.

The [compact regression](../../../tests/integration/generation/director-translation/broad-forms.test.ts)
checks this particular multi-tool request against 10,000 UTF-8 bytes of serialized
provider messages, counting both messages, the notation guide and escaped input.
This is separate from the detailed table's joined content and from the unchanged
64 KiB wire contract. The first-pass [Site guide](../../client/player/site-editor/prompt.ts) uses compact units and field notation so the installed Cosmos and other neighboring forms remain visible in the same request. Do not remove provider labels, hide a form, or treat omitted choices as refusals to make this size check pass. The small field guide names the built-in service pairs from their actual declarations; full catalog discovery still serves exact operation IDs and published usage.
