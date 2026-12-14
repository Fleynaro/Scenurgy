# Scenurgy — Procedural GUI, Player Experience and Studio Plan

> **Status:** Implementation design; all gates below are required at their stated milestone, not claims of existing code or measured performance.
> **Parent:** [Engine architecture](IMPLEMENTATION_PLAN.md), especially §§7, 10–14, 16 and 18.
> **First delivery:** [Stage 1 world generator](STAGE_1_WORLD_GENERATOR_PLAN.md), M0–M3. See [§12](#12-implementation-sequence-and-stage-1-scope) for binding scope.
> **Related:** [Builder SDK](BUILDER_ARCHITECTURE_PLAN.md), [World/ECS](WORLD_ENTITY_ECS_PLAN.md), [Semantic layer](SEMANTIC_LAYER_PLAN.md), [Testing](TESTING_PLAN.md), [Vision](SEMANTIC_VISION_PLAN.md), [Destruction](DESTRUCTION_PLAN.md), [Issues](PROJECT_ISSUES.md).

## 1. Product direction and non-negotiable principles

The [player inspector](../apps/client/player/inspector/README.md) implements catalog search, review of formal input, selected rule effects, entity readback and local JSON export. Its reference policies and inactive exports are labelled separately. The original input and full explanation remain available for the current run. Loading a checkpoint shows the retained subset.

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

The visual editor, JSON and natural-language paths must expose the same sparse, multi-scale authoring model: global parameters, distributions, bounded groups, scoped defaults, named exceptions and precise pins. Do not require filling every form field, drawing every house, or choosing every asset. Provide an explicit automatic/unspecified state distinct from zero, forbidden and exact values; advanced constraints not representable by a simple widget must round-trip without loss. Translation must preserve high-level requirements rather than expanding them into a guessed complete scene inventory.

Scenurgy is a director-driven, browser-first engine for generating believable worlds and presenting interactive stories. It is not a fixed RPG or a generic CMS. The interface must support a quiet cinematic, a fantasy adventure, a space battle, a modern thriller and future interactions without requiring a new GUI implementation for every setting.

- **Two products, one foundation.** Player Client is a polished, restrained, immersive experience. Scenurgy Studio is a separate, neutral, professional developer/creator application. Share accessible widgets, design primitives, schemas, Babylon preview service and public contracts; never ship Studio's editor/debugging bundle to ordinary players.
- **Procedural UI is a first-class asset family.** Generate frames, patterns, ornaments, icons, backgrounds, layouts and animations from typed vector primitives and style parameters. No authored raster interface textures, sprite sheets, bitmap frames, background images, texture atlases or downloaded UI art. Use live/generated 3D content where meaningful; normal PBR world textures, font glyph rasterization and transient rendered 3D images are not decorative GUI textures.
- **One behavior, many skins.** The same inventory interaction, choice semantics, navigation, accessible controls and data bindings survive a style change. A theme must not supply domain logic. Design new widgets by extending a small, registered primitive set when a genuinely new interaction requires it, not by writing a second game client.
- **Cinematic by default.** Let the world occupy the screen. Show information when relevant, retain critical alerts and input affordances, and give the player a clear way to leave any menu. No permanent screen full of gauges, minimaps, quest trackers and counters in a dialogue-only film.
- **Truth and agency.** Show only implemented, authorized capabilities and facts available to the current player/actor. A director can request a presentation intent, not inject HTML, steal focus, force a payment or bypass actions. A UI never changes World facts directly. Studio is not a security boundary merely because it has a different URL.
- **Performance is part of design.** Respect the physical mobile gate G24, bounded worker/activation budgets and responsiveness while a world is being created. Never run a second continuous full-scene renderer for each card or maintain thousands of mounted controls. No speculative UI-specific solver, worker pool, scripting language, scene database or ECS.
- **Quality:** coherent typographic hierarchy, purposeful spacing, clear state and interaction feedback, excellent procedural silhouettes and ornament, predictable keyboard/touch navigation. A functional but unstyled debug form is not the player release; a decorative mock with dead controls is not a completed feature.

## 2. UX model and information architecture

### 2.1 Player journey

A player should understand the next useful action without knowing what an ECS, seed, solver or chunk is. Distinguish playing a story, inspecting a world and creating content. Keep controls persistent across settings; do not move core navigation on every scene transition.

| Surface | Purpose / primary interaction | Scope |
| --- | --- | --- |
| Bootstrap / splash | Scenurgy wordmark, accessible status, first paint before engine/pack boot, recoverable startup error | Stage 1 |
| Main menu | Continue (only if valid save exists), New world/story, Load, Settings, Credits; Studio entry only for permitted developer builds | Stage 1: New world / Continue / Load |
| New world | Ten ready-made presets, free-text intent with configured translation/review, or full schema-driven GUI; setting, original genre profile, optional seed (randomize/copy), advanced controls collapsed; describe actual generation outcome and availability | Stage 1: all three input modes; later story premise, live director and difficulty when mechanics exist |
| Loading / transition | Show genuine progress stages, cancellation/retry, resume state, procedural scenery/ornament optional; allow neutral shell before theme resolves | Stage 1 |
| World viewer / HUD | Minimal interaction/focus indicator, context help, readiness notification, pause/menu, touch camera movement; optional status only when capability and authority exist | Stage 1 viewer; gameplay M4–M7 |
| Pause / session menu | Resume, Settings, Save/Load when safe, return to menu with unsaved-change warning; explicit live vs paused semantics | Stage 1 viewer; M4+ control/time rules |
| Settings | Graphics, input, audio when available, accessibility, language, HUD/theme; safe preview/apply/rollback | Stage 1 applicable settings |
| Save library | Name, date, setting, slot, version/compatibility, optional generated preview; create/rename/load/delete/export/import, distinguish durable commit from visual readiness | Stage 1 |
| Dialogue / subtitles / choices | Speaker, localized lines, accessibility controls, choices with stable IDs, waiting/reconnect/cancel and safe continuation | M5 |
| Inventory / equipment | Search/category, actual item list, model inspection, avatar with equipped gear, contextual actions and comparison | M4 basic; M7 expanded |
| Character / status | Live read projection for attributes, gear, appearance, effects and capabilities; hide absent concepts | M4–M7 |
| Journal / objectives | Current objective, history, decisions, optional codex; only disclosed knowledge and director-provided goals | M5–M7 |
| Map / travel | Known locations, local floor/frame, routes and markers; unknown fog; semantic queries and validated travel, not global omniscience | M7; Studio map Stage 1 |
| Interaction / vehicle / combat | Contextual action prompt, capability-dependent controls, radial menu only if useful; adaptable touch layouts | M4–M7 |
| Photo / cinematic viewing | Hide nonessential HUD, accessible way to exit, camera controls only with proper authority; no accidental simulation time change | M5–M7 |
| Recovery | Offline/pack missing, unsupported intent, storage full, device loss, session disconnected, safety frontier, pending command, retry/export diagnostics | Stage 1 relevant cases; extend later |

Do not implement all future mechanics to complete the GUI. A visible control must work or give a precise contextual reason why temporarily unavailable; omit entire unrelated features, not a menu of twenty disabled buttons. Internal fixture-only screens may exercise planned contracts but must not masquerade as gameplay.

**Stage 1 generator entry.** New World opens the player generator from the neutral main menu. World Lab exposes the same public request with privileged inspection. Keep one editable draft and catalog lock for the preset gallery, configured text translation and structured spatial editor. Resolve a new World seed once and preserve advanced constraints, pending edits and seed across mode switches. An older translation reply cannot overwrite a more recent edit or submit a command after cancellation. Presets/forms work offline and Continue opens the existing save with its recorded seed. Exercise GP01–GP04 alongside UI01–UI07. [Entry and ten presets](STAGE_1_WORLD_GENERATOR_PLAN.md#generation-entry-and-ten-release-presets) · [Seed, translation and gateway](STAGE_1_WORLD_GENERATOR_PLAN.md#3-director-contract)

Expose [commitment groups](STAGE_1_WORLD_GENERATOR_PLAN.md#commitment-groups) in the advanced editor. Default to “Required now”. Let the author select the roles and constraints that need a future guarantee or may remain pending. During review show the requested policy. After publication show what is verified, reserved or still pending. Preserve group membership, exact quantities and the presence or absence of `expectedRevision` across preset, form, translation review and Studio export. Switching display units must preserve the [physical input and intent hash](SPATIAL_LAYOUT_PLAN.md#canonical-input-units).

### 2.2 Screen and overlay composition

Use a stable screen stack: root shell -> screen -> optional panel/drawer -> modal -> transient toast/tooltip. One topmost modal owns focus; Escape/Back dismisses the innermost cancellable surface before opening pause. Separate system-level loading/recovery and critical alerts from theme-controlled decorative layers. Preserve scroll, selection, focused entity and return route on theme switch or temporary loading. No nested modals except a narrowly justified confirmation; no stacked blocking notifications.

Desktop uses a full viewport, unobstructed central 3D view, restrained side panels and bottom actions. Mobile uses safe-area-aware bottom sheets, full-screen detail pages, touch targets and gesture alternatives; landscape may use a two-panel layout. Handle resize, orientation, browser zoom, soft keyboard and pointer-lock failure. Design for mouse/keyboard, touch and gamepad action names through a central input router; physical gamepad validation when supported. Never rely solely on hover, drag or right click.

Conceptual layouts (not pixel-perfect specifications):

~~~text
PLAYER / MAIN MENU           PLAYER / INVENTORY (wide)
Scenurgy                     Inventory   Equipment   Character     Close
Continue                     [search / category]   | [3D hero]
New world                    [item list]           |  orbit / zoom
Load                         [selected detail]     |  equipment slots
Settings                     [Equip / Use / Drop]  |  compare / stats
                         living preview, optional
MOBILE INVENTORY             CINEMATIC
Inventory    Search   Close  [full scene; no permanent panels]
[item list / categories]    [speaker + subtitles when needed]
[tap item -> detail]        [choices only while awaiting input]
[Character tab -> 3D]       [small menu / accessibility affordance]
~~~

### 2.3 Input, time and accessibility

- Route semantic intents (Confirm, Cancel, Navigate, Interact, OrbitPreview, OpenInventory) from keyboard, touch and eventually controller. Input context priority: recovery/modal > focused editable widget > active menu > authorized world control. Ignore world shortcuts while typing; suppress click-through, stuck keys and repeated actions after focus changes. Release pointer lock/control on menu open, restore only after a deliberate action and current lease validation. Native browser Back should have an understandable outcome.
- UI wall-clock transitions are independent of simulation time. In a single-player session, pause only through the runtime's safe pause policy. If a transaction, scripted sequence or later multiplayer cannot pause, show that explicitly; opening a menu never freezes a worker/authority by implication. Closing menus cannot automatically acquire actor control.
- Aim for WCAG 2.2 AA for browser UI, including real accessible names, semantic controls, keyboard focus order, modal focus restoration, visible focus, screen-reader announcements, reduced motion, adjustable text and captions, non-color cues. Target 4.5:1 ordinary text contrast, 3:1 large text and essential control boundaries; 44 CSS px touch targets where practical (WCAG minimum target rule still applies). Avoid flashing, continuous motion and opacity that destroys contrast over bright scenes. Offer a reliable high-contrast neutral skin overriding decorative choices. Never convey rarity, invalid state or status by color alone.
- Localize labels and descriptions with message IDs, plural rules, text expansion, units, locale formatting and RTL where enabled. No labels baked into procedural paths. Use system or licensed bundled vector fonts with proper glyph fallback; limit font families/weights. Test long text, missing translations and CJK/Cyrillic/RTL representative fixtures. Preserve names and IDs separately.
- Settings separate app preferences (local versioned store), save/world facts, director options and device capability. Apply graphics modes incrementally with rollback for unusable settings; don't promise a particular FPS. Settings accessible from menu and while playing; neutral system/recovery controls always reachable even with an invalid theme.

## 3. Visual design system

Define a small semantic token vocabulary rather than per-screen arbitrary CSS. Start with 4/8 px spacing, a readable base around 16 CSS px (adjustable), a clear title/body/caption scale, consistent control height, focus ring, semantic status roles, elevation and motion tokens. Mobile density is independent from style. Use readable neutral surfaces behind text over the moving world; translucent backgrounds only where contrast and GPU budget permit. Favor subtle borders, deliberate typography and asymmetrical accents over indiscriminate glass/blur, excessive gradients or neon outlines.

| Theme profile | Procedurally generated visual language | Avoid |
| --- | --- | --- |
| Neutral Scenurgy (menu, recovery, fallback) | Charcoal/ink or light neutral surfaces, warm accent, restrained geometric logo, generous spacing, fine line icons | Generic dashboard full of badges |
| Medieval / fantasy | Muted warm colors, ink-like strokes, vector corner flourishes, engraved divider, parchment-like flat tones or bounded gradients, optional serif headings | Fake bitmap parchment, unreadable body font, tiny ornate controls |
| Royal / renaissance | Symmetric inlaid gold-line frames, restrained deep hues, medallion geometry, elegant proportions | Mandatory gold on every control |
| Modern / industrial | Graphite, clear grid, steel-like line geometry, utilitarian labels, high-contrast accents | Grunge bitmap textures |
| Sci-fi | Cut corners, segmented vector markers, technical grid accents, cool emissive-looking strokes, clean monospace numerals | Flickering scanlines, holographic opacity, moving text |
| Hybrid / original | Blend semantic style traits, select one coherent ornament family and layout density, constrain contrast | Per-widget random style lottery |
| Studio | Fixed professional neutral style, optional light/dark/contrast modes, consistent diagnostic colors | Setting/epoch theme override |

Theme is context-aware, not a hard-coded era switch. Reuse the semantic setting/era/style/profile information and scoped package eligibility from the existing registry. UI style is a presentation projection, not a new world-generation constraint solver. A city in a sci-fi setting with medieval architecture can keep a coherent sci-fi player shell; a director may request an explicitly allowed temporary presentation profile for a scene. Do not infer the visual setting from the literal word in a user prompt. Resolve by stable IDs and validated traits.

Precedence (strongest first): non-overridable security and accessibility constraints -> explicit player accessibility/preferences and selected compatible skin -> authorized presentation override -> pinned setting defaults -> neutral. User may lock their skin across scene transitions. Theme changes at stable screen boundaries, not every tick or chunk; apply tokens atomically, preserve focus and existing domain state, fall back if the provider fails. Mix bounded normalized traits (e.g. formality, technological feel, ornament, geometry/angularity, warmth, surface contrast, density); interpolated colors need final contrast validation, categorical shapes choose deterministic families. Seed decorative variants from theme/slot stable keys, not per render or frame. Themes are not World entities, physical assets, actor knowledge or semantic geometry.

## 4. Procedural GUI asset SDK

### 4.1 Integration, roles and delivery

Extend the **existing** versioned Asset SDK/registry with a presentation category. Names below are provisional. Do not create a separate marketplace, dependency resolver, GenerationCoordinator or duplicate package lock. UI-only packs can be loaded without physics/geometry providers. UI descriptors are ephemeral presentation data; they do not enter F11 world commits. Optional presentation manifest references in a save identify an authored story's preferred UI; user's cosmetic choice lives in preferences. Missing cosmetics fall back to trusted neutral without preventing gameplay or substituting required world assets. Keep world-pack pinning strict.

| Provider/descriptor | Responsibility |
| --- | --- |
| UiThemeProvider | Deterministically map permitted profile, seed, platform density and preferences to validated semantic tokens, styles, icon/ornament recipes and optional compatible layout variants |
| UiScreenRecipe | Declarative, versioned screen template using named slots, layout primitives, semantic widget IDs and registered data bindings/actions; optional later extension for trusted authored screens |
| UiIcon/Ornament recipe | Bounded paths, lines, rects, circles, gradients, repeated geometric motifs, no external resources or arbitrary SVG markup |
| Widget registry (trusted runtime) | Accessible behavior, binding contracts, focus/input semantics, capability requirements, validation and error states |
| UiPreviewService | Shared bridge to renderer-babylon for actual generated model previews; not a theme provider's API for accessing scene/world internals |

A starter theme pack exports neutral, medieval and sci-fi; add modern/royal as style presets with the same provider if practical. No separate builder per button or epoch. Studio uses the foundation widgets and a fixed Studio preset, not the player's installable screen recipes. Package discovery advertises supported semantic slots, parameter schema, SDK range, profile tags, capabilities, license, content hash and dependencies without executing arbitrary code. Delivery reuses immutable hash-verified package cache. No user-supplied HTML/CSS/JS strings. Stage 1 user-selectable declarative themes and trusted local authoring; external community distribution later using the trust model in §10.

### 4.2 Typed contract sketch

~~~ts
type UiContext = Readonly<{
  settingId?: string; eraId?: string;
  style: Readonly<Record<string, number>>;
  seed: string; density: "compact" | "comfortable" | "touch";
  accessibility: { highContrast: boolean; reducedMotion: boolean; textScale: number };
}>;

interface UiThemeProvider {
  readonly id: string;
  resolve(context: UiContext, params: ValidatedThemeParams): UiThemeDescriptor;
}

interface UiThemeDescriptor {
  schemaVersion: number;
  tokens: UiTokens;
  decoration: Readonly<Record<string, VectorRecipe>>;
  variants: Readonly<Record<string, LayoutVariant>>;
}
type UiNode =
  | { kind: "stack" | "grid"; key: string; children: readonly UiNode[]; layout: LayoutSpec }
  | { kind: "widget"; key: string; widgetId: WidgetId; binding?: BindingId; action?: ActionId }
  | { kind: "slot"; key: string; slotId: SlotId }
  | { kind: "ornament"; key: string; recipeId: string };

interface UiViewModel<T> {
  scope: string; revision: string; data: Readonly<T>;
}
interface UiIntent {
  actionId: ActionId; targetId?: string; viewRevision: string;
  requestId: string; controlEpoch?: string; payload: unknown;
}
~~~

Types above refer to registered schemas, not a freeze of TS signatures. Prefer tagged unions, allowlisted tokens, typed parameters and bounded numeric values to untyped style strings. Required slots and action affordances cannot be deleted or hidden by a theme; the host validates screen compatibility, graph depth/node counts, unique keys, supported widgets/bindings, finite coordinates, clipping, token contrast and path complexity. On errors reject the descriptor atomically; use last known-good or neutral. Explicitly model pending/empty/error/stale/unavailable, not just happy path. No arbitrary callback, eval, expression language, remote URL, CSS selectors, script/event handlers, HTML injection, foreignObject, SVG external references or unrestricted filters. Theme context is small presentation-only data; no director prompts, credentials, raw World or undisclosed entities. Keep screen recipes initially fixed by trusted app code with configurable named slots; only generalize to third-party authored screen recipes after real independent use cases.

### 4.3 Rendering decision

Use HTML DOM + CSS (grid/flex, custom properties, media queries) and generated inline SVG geometry for screen-space UI. This preserves native accessibility, responsive layout, native inputs, localization and easy testing. Prefer a small component framework (initial recommendation React with strict TS and selector-based store; confirm in T01 against bundle and profiling, or use another equivalent lightweight DOM renderer). Do not build our own browser layout engine or render every menu using Babylon's texture-based GUI. The Babylon renderer remains responsible for the scene, previews and optional genuine world-space displays. Use one CSS token compiler/primitive renderer; no duplicate DOM and canvas implementations of the full widget library.

The [Stage 1 player](../apps/client/ui/Application.tsx) now uses React with strict TypeScript for the shell, workspace and inspector. Keep its menu free of renderer startup. Camera movement stays inside the active scene. The overlay samples position at 5 Hz and receives selection changes on demand. The [flight controller](../apps/client/player/flight-mode.ts) keeps fullscreen and windowed controls together, preserving the live canvas and restoring the preceding camera on exit. Studio retains its independent launch and lifetime.

Draw procedural borders, logos, icons, repeating angular motifs with CSS gradients/borders and validated SVG path generation. Generate once per resolved skin/size bucket if size-dependent. Limit complexity, use plain geometry with scalable viewBox, use currentColor, never generate a bitmap noise texture to fake material. CSS shadows/transforms/opacity used sparingly; no unbounded blur/filters or animated layout properties. Motion tokens govern transitions (~120–200 ms as defaults, zero/reduced when requested), not simulation effects. Use generated vector icons with accessible text labels. Real 3D preview outputs are transient render products, not assets used as decorative GUI textures. Font glyphs and browser compositing are allowed. This rule does not ban textures in the 3D world or a renderer-internal target.

Later diegetic surfaces (ship console, in-world sign, magic book) can use the same data model and vector appearance with a dedicated Babylon adapter (geometry or dynamically rendered surface). A display inside a scene has its own interaction/occlusion/picking/LOD and authority contract; do not force this into Stage 1 or allow a decorative theme to create physical World objects.

## 5. Architecture, state and director integration

~~~mermaid
flowchart TD
  R[Existing asset registry] --> T[Theme resolver and validator]
  T --> U[Shared DOM widget runtime]
  W[World / runtime read views] --> P[Scoped presentation projections]
  D[Director presentation intent] --> P
  P --> U
  U --> I[Input router and intent adapters]
  I --> G[Existing command gateway]
  G --> W
  P --> V[Preview service]
  V --> B[Babylon renderer adapter]
  B --> U
  S[Studio shell] --> U
  C[Player shell] --> U
~~~

Suggested modules, kept small and merged initially where practical:

- packages/ui-contracts: pure theme/node/view-model/intent/status schemas, binding and slot IDs; public asset-sdk references presentation descriptor schemas without importing DOM.
- packages/ui-kit: accessible primitives, theme resolver and DOM/SVG rendering, input/focus/overlay stack, localization and settings controls; no World/Babylon access.
- packages/presentation: read projections, disclosure filters, capability/action adapters, readiness/status and subscriptions. Depends on domain contracts/public gateway, not concrete asset packs.
- packages/renderer-babylon/src/preview: preview scenes/cameras/render products, leases, disposal and budget scheduling; no DOM ownership outside its host adapter.
- apps/client: bootstrap, routes, game screen composition, player controls; apps/studio: separate composition root, route chunks and diagnostic panels. Both consume the same public SDK and runtime; browser viewer JSON input migrates to Studio, not a hidden player debug menu.
- asset-packs/ui-base (or equivalent registry pack): independent built-in skins/vector recipes; apps do not import arbitrary third-party source. Shared fixture and capture infrastructure remains in test-harness.

Keep three distinct state classes: authoritative World journal/state (F11), transient app presentation state (focus, open panel, selection, orbit, pending request) and local user preferences (settings, chosen theme, input bindings). UI subscribes to narrow revision-consistent read projections, not mutable ECS objects, scene mesh references or complete world snapshots. Use entity/part/recipe IDs and explicit loading/unknown versus empty. Batch invalidation, selector memoization, coalesced snapshots; no UI updates for every physics tick or worker message. Preserve selected identity across sort, inventory changes and chunk rematerialization. Never show partially assembled revisions as committed facts.

Every authoritative interaction uses the existing typed command/action gateway with target ID, expected revision/appropriate current scope, request ID, actor/control lease/choice epoch and validated payload. Pending commands can show a spinner/ghost suggestion, not committed effects. Dedupe repeated clicks, ignore obsolete responses, refresh and explain conflicts, preserve rollback/recovery; do not silently retry a non-idempotent mutation with a new ID. A view-model is advisory and the actual command rechecks capability, permission, ownership, target availability and effects. UI navigation, preview orbit and purely local preference changes are not World events.

Director presentation requests are a small validated intent family (e.g. show subtitles, open a choice set, suggest objective, request cinematic mode, show interaction prompt). Carry narrative/scene identity, correlation, expiry/revision, disclosure scope, allowed actions, priority and cancel policy; local shell manages layout and focus. Choice submissions use stable choice IDs and N04 control/choice epochs; waiting for director is distinct from generation/loading. Do not expose raw director instructions, private NPC knowledge, future plot, undiscovered map entities or world query capabilities to player skins. Director can request what should be presented, not prescribe arbitrary widgets/HTML or direct mutation. Studio has explicit inspection permissions, development context and separate data projections.

## 6. Startup, loading, settings and session recovery

### 6.1 State machine and progress

~~~text
boot shell -> environment check -> menu ready
menu -> validate request/slot & package lock -> prepare required scope
     -> commit/restore -> activate required resources -> ready viewer
ready viewer <-> pause/settings -> save or return to menu
any pending operation -> cancelling / recoverable failure -> retry or menu
~~~

Boot first paint does not require Babylon initialization, remote theme, LLM, login or loading an entire planet. Check platform/WebGL/WebGPU support using actual renderer policy, storage and necessary capabilities; show meaningful diagnostics and a safe fallback if supported. Load app settings and neutral procedural shell, then lazily initialize renderer and selected preset/slot. Stage 1 starts with local scripted director, original presets, JSON gateway and durable IndexedDB; no network service required. Do not show a live LLM chat as functional until available.

Distinguish phases: validating catalog/lock, resolving requirements, preparing terrain/geometry, committing/restoring, activating resources and verifying entry readiness. Use actual counts only when denominator is known and stable; otherwise indeterminate and phase label. A completed job does not mean the camera can safely traverse the scene. Enter only on the current request/focus's readiness barrier (Stage 1 collision/support/shader/recipe conditions; N01 setup actions later). Do not wait for the whole world. Cancel requests and release transient leases with fencing; if commit already won, retain committed world and explain outcome, never promise undo. Timeout means delayed/failed work, not impossible world. Retry reuses appropriate canonical intent/outcome; stale attempt cannot replace current scene. Keep progress animated cheaply (reduced-motion static alternative), throttle diagnostics, never synthesize 0–100% from an interval. Optional seeded SVG skyline/abstract orbital geometry; optional live preview only after resources are ready and budget allows. Keep a simple progress UI while streaming during play; don't repeatedly force full-screen loaders at chunk edges. If frontier unavailable, explain safe hold and allow cancel/retreat.

A repeated submission with the same identity joins the command. Closing a view releases its lease. An explicit command cancellation shows “Cancelling” until the [writer confirms the winner](STAGE_1_WORLD_GENERATOR_PLAN.md#7-authoritative-commitment-save-and-recovery). Reconcile a lost reply with the same ID. If cancelled, Generate again uses a new ID. If committed, show the saved result and offer to retry activation. A verified unchanged result can have the same World revision as the previous screen. Match the receipt to the command ID and check current readiness separately.

Save UI displays actual durable checkpoint status and version compatibility, not optimistic success. Loading invalid/missing pinned world package offers retry/install compatible historical package, export or back, never silent replacement. Corrupt file, quota failure, multi-tab writer fence and lost context recover to safe view/menu with readable error and optional sanitized correlation ID. Preserve last good save; confirm destructive deletes/overwrite. Separate restore from opening a new story; no director reroll on restore. Device loss releases preview resources and follows renderer recovery before resuming. Avoid auto-resume of an outdated lease. Stage 1 saves support the viewer and committed world; director checkpoint continuation belongs to M5.

### 6.2 Settings surface

Graphics: quality preset, resolution scale, draw distance, permitted LOD/shadow/effect controls and auto quality, active mobile tier summary, reset. Explain tradeoffs, apply on safe budget boundary. Input: keyboard/mouse/touch camera controls and sensitivity, invert axes, bindings when available. Accessibility: text scale, contrast, reduced motion, subtitles preferences, HUD density, skin lock, language; audio controls only when audio service exists. System controls include storage/save management and support info, not debug toggles. Stage 1 settings must affect actual runtime or be omitted. No background theme download from untrusted URL.

## 7. Inventory, equipment and live character presentation

### 7.1 Domain and UX

Inventory is not a UI list of mesh names. Use actual persistent entity/item instance IDs, container/ownership/quantity/stack rules and equipment relationships from World/ECS. Stack/group rows are a view over actual identity and quantities; never merge distinct authored subjects or items with differing state without a domain stack rule. Categories derive from semantic types and available capabilities; no fixed sword/magic/gun assumption. Support slots supplied by body/equipment schema (humanoid, robot, creature or vehicle loadout), and list/map fallback for arbitrary anatomy. An item can occupy multiple slots; layers, handedness and compatibility are mechanic constraints, not hard-coded GUI assumptions. Unknown/inapplicable properties are omitted or clearly unknown, not zero.

Read projection: item ID, recipe/version/appearance key, localized name/description, category, quantity if defined, condition if disclosed, supported actions, equipped location, relevant stats, comparison units, disabled reasons, container and revision. Character projection includes actor identity, model/rig recipe, body proportions, equipment/clothing/hair/accessories, appearance and permitted visible condition, preview-safe animation list, current slot constraints and revision. Only show actual known data. Do not leak item content from unauthorized containers or NPC state through previews.

Default wide inventory: filter/search/virtualized item list on left, selected detail and actions near the list, rotatable full-body avatar and equipped slots on right. On compact screens use Inventory/Equipment/Character tabs and a full-page detail or bottom sheet. Preserve item selection, sorting, filters and scroll; offer gamepad/keyboard navigation, clear Close, Equip/Unequip/Use/Drop/Transfer only if supported. Drag/drop optional; equivalent button action mandatory. Quantity selector only for meaningful stacks. Compare same-unit attributes and contextual changes with source labels; no unverified derived damage calculation. Confirmation for destructive high-impact changes, not every equip. On equip pending show state clearly; update avatar only from accepted revision, optionally mark a separate try-on preview as hypothetical (never commit until authorized). If item no longer exists or actor changes, close or refresh safely. No live mutable reference to a world mesh.

### 7.2 Preview rendering: Babylon bridge

Provide one shared, bounded preview service for item details, animated character, builder inspection, generated thumbnails and multi-angle capture. It consumes the same pinned descriptors/materialization path as production, not a hand-made proxy icon that misrepresents the item. Recipe resolution reuses accepted descriptor cache and the asset registry. Preview never commits a World entity, does not acquire world simulation authority, does not demand entire chunks, and is safe for unloaded objects with a known pinned recipe. A preview is a distinct visual instance; share immutable geometry/material resources only where renderer ownership permits, use separate skeleton/animation state and instance-specific material overrides. Never reparent or mutate a live actor to rotate it. Missing appearance/asset returns explicit placeholder and retry; don't generate a new canonical identity.

**Default implementation:** one Babylon engine/context and one active preview surface per client. When a menu opens, use a lightweight isolated preview scene with fixed camera, local lights/environment, isolated meshes, no physics/navigation/AI, and orbit controls. Compose via the same canvas using a clipped viewport and controlled render order (or a preview-scene render target plus GPU composition if the pinned backend requires it). DOM panels remain separate and transparent only at the reserved preview slot; resize mapping accounts for CSS size, canvas scale, devicePixelRatio and viewport origin. Validate depth/clear/scissor restoration, orientation, resize and pointer routing in a T01/T05 renderer spike. Do not assume a texture can be bound to DOM directly: avoid per-frame GPU readback/canvas copies. A second engine/canvas is not default; only an explicit measured ADR may justify one. If overlay composition is difficult, use an exclusive dedicated full-screen preview mode on weak devices with the world render suspended when allowed, not duplicate contexts. Studio uses the same adapter with its own app runtime; it can use one full viewport and sequential capture instead of four live engines.

Character preview: instantiate actual visible actor appearance and current equipment using validated attachment keys, rig, skinning, clothing layers, scaling and pose; camera frames actual bounds, full body visible by default, orbit/zoom/reset, optional focus on selected gear. Idle breathing/stance or small permitted animation loop independent of World clock, never plays an authoritative action or changes pose in World. Keep animation subtle, stop on hidden/reduced-motion settings and use a still frame. On confirmed equip or change of character revision, update relevant parts/pose with correct recipe; preserve orbit unless dimensions require safe reframing. No copy of actor AI/physics or simulation action graph. For Stage 1 use actual procedural item and a clearly labeled original demo avatar fixture if feasible; M4 provides rigged live equipment and independent animation, not a claim of a full character system at M3.

Preview request fields: caller scope, recipe/pack hash, appearance/equipment revision and part mapping, purpose, quality/size class, camera preset and allowed animation. Return lease ID, readiness (loading/ready/error/stale), bounds, actual recipe fingerprint, accessible label and release callback. Cache keys include recipe/appearance/material version, lighting/camera, quality, renderer backend where relevant; not display name alone. Reject stale response with selection token and lease epoch. On resize/scroll/cancel/unmount/device loss cancel pending jobs, stop idle animation, release meshes/skeletons/material references/render targets, and retain only bounded cache entries. Track GPU estimated bytes and CPU resources; no leaked observers or hidden camera input. Use actual Babylon animation groups/camera and shared descriptor ownership via the adapter after API spike.

Thumbnails: generate on demand from the same pinned asset, fixed light/camera and suitable LOD, then cache small bounded snapshots (runtime-generated image, never a hand-authored texture). Render only visible/near-visible list entries under shared scheduler, sequential or low concurrency; no render target per row. On mobile start with procedural category vector icons and selected item live preview; thumbnails optional/degraded first. No recurring readback for static images; if capture readback needed, limit to explicit thumbnail/capture jobs, asynchronous/budgeted where supported. Do not create an empty canvas per list row. Only visible detail or avatar animates, at reduced 15–30 fps if needed; idle static preview renders on invalidation. Keep UI input responsive regardless of preview readiness.

References for the spike: [Babylon GUI and HTML options](https://doc.babylonjs.com/features/featuresDeepDive/gui/), [multiple scenes](https://github.com/BabylonJS/Documentation/blob/master/content/features/featuresDeepDive/scene/multiScenes.md), [RenderTargetTexture](https://doc.babylonjs.com/typedoc/classes/babylon.rendertargettexture), [WCAG 2.2](https://www.w3.org/TR/WCAG22/). Verify APIs against the pinned package rather than importing sample code from a moving upstream branch.

## 8. Scenurgy Studio — developer/creator interface

Studio is a real desktop-first tool, not the player menu with all diagnostic switches exposed. Use a neutral theme, compact but accessible density, persistent dock/sidebar preferences and a central viewport. Mobile Studio may be read-only or limited inspection; player mobile remains first-class. Avoid building a full general-purpose docking IDE in Stage 1: start with resizable left workspace navigation/list, central viewport/editor, right selection inspector, bottom collapsible jobs/logs/trace panel. Global command/search palette after core workflows work. No floating windows everywhere. Use links between related identifiers instead of dumping graphs/tables by default.

~~~text
Studio | world / pack | seed | revision | run/cancel | quality
Catalog / World / Requests | 3D viewport or editor | Inspector
  search, filters          | orbit/free camera     | facts
  selected asset/entity    | overlay toolbar       | parameters
                           |                      | evidence
Jobs / Diagnostics / Events / Captures (collapsible, virtualized)
~~~

### 8.1 Workspace catalogue and priority

| Workspace | Core UX and capabilities | Priority |
| --- | --- | --- |
| Home / project | Open/create local session, recent fixtures, active lock and setting, health, shortcuts | Stage 1 |
| Asset catalog | Search by semantic type, pack, provider, capability, style, version; compare eligible vs rejected, pinned metadata, resources and licenses, provenance | Stage 1 |
| Builder Lab | Schema-driven controls, units/ranges/defaults, seed, low/high style controls when schema provides them, generate/cancel/reset/compare; actual Babylon model, orbit/zoom, bounds, orthographic front/back/left/right + perspective, optional top/bottom, material/LOD/collider/semantic-part/attachment/fracture overlays, screenshot/contact-sheet export | Stage 1 |
| Theme Lab | Same registry and schema controls; preview main/menu/loading/settings and synthetic inventory UI, desktop/mobile, neutral/medieval/sci-fi, seed/style mix, contrast/overflow diagnostics, reset/export declarative recipe; real item preview smoke test | Stage 1 |
| World Lab | Preset/full schema-driven form/text intent/JSON, seed/catalog lock, world generation and safe restore, actual terrain/settlement/interior/underground viewer, focus/camera, selection, semantic picking, layers and known/pending/unready state | Stage 1 |
| Director request console | Schema/operation discovery, JSON editor, validation paths, example templates, submit/cancel, actual result/evidence, stable ID bindings, unsupported/contradiction/budget distinctions, copy sanitized request and repro | Stage 1 scripted, M5 live protocol |
| Semantic inspector | Entity/part/type, properties, relations, frames, ownership, provenance, constraints and resolved parameters; rule trace/candidates/cuts, unknown vs absent, bounded graph expansion | Stage 1 read-only; full editor M6 |
| Spatial / streaming | Chunk/detail-unit map and lifecycle, residency/demand reasons, ownership, boundaries, portal routes, deferred commitments, worker queues, budgets, CPU/GPU/collision readiness and safe frontier; overlay toggles | Stage 1 |
| Vision / destruction | Synthetic observer placement, query cone/results/occlusion coverage, ray or surface overlays, partial/local damage command and fracture/attachment/support before-after, collider/LOD and restore probes | Stage 1 baseline |
| Persistence & events | Save/restore/import/export, journal/outcome inspector, selected revision and event filter, replay evidence and safe checkpoints; no direct log surgery | Stage 1 |
| Test / visual evidence | Shared harness cases, run selected fixture, report status, generated four-angle sheet, baseline candidate vs approved, failed oracle, trace, seed/hash and repro command; navigate to actual entity/part | Stage 1 |
| Performance | FPS/frame tails, main-thread/activation, workers/queue/bytes, resource counts/LOD, input latency and memory estimates; link telemetry by correlation, record device/quality; stop capture | Stage 1 |
| Character / animation / mechanics | Rig/attachment/equipment and action timeline, pause/step test clock in isolated fixtures, capability probes, reservations, animation state and preview | M4 |
| Cinematic / director | Story/choice timeline, dialogue/subtitle preview, camera framing, shots/action barriers, director context/feedback and approved replay | M5 |
| Authoring | Rule/schema editor, spatial field painting and graph authoring, asset/package validation, publish/review workflow, more advanced scene tools | M6 |
| Server operations | Authenticated service health, catalog publishing/moderation, audit and deployment when server exists | Later, separate role-gated application surface |

### 8.2 Builder Lab workflow (critical for agents)

The [Asset Browser](../apps/client/gallery/README.md) implements pack discovery, example editing, card rotation and isolated geometry inspection. The [Studio fixtures](../apps/studio/README.md) remain separate. Preview controls and examples have no authority over a live World.

1. Select provider and pinned version; show its actual typed parameter schema, supported quality and seed. Use schema descriptions/units/dependency conditions, grouped basic/advanced parameters, valid range sliders/numeric inputs, enums, vector/style editors, seed randomize/copy. Do not hardcode separate forms for every builder. For high-level profiles and low-level overrides respect schema mutual exclusion and context; preview resolved values and actual provenance, not a second semantic engine. No automatic generate on every keystroke; validate locally, debounce optional preview, explicit Generate, cancel stale jobs.
2. Resolve/generate through SDK/harness, show lifecycle and errors. Distinguish isolated asset preview, proposed plan and committed world. A preview does not write World. Inspect actual semantic geometry, material swatches and real model. Toggle one overlay at a time by default; use a legend, clickable part IDs, details and bounded data.
3. Compare seeded variation cases using the existing Testing Plan Q02/Q03 independent oracles and four orthographic sides plus perspective. Reuse its camera/framing/lighting profiles, artifact metadata and reporting. A grid of captured images is not four simultaneous live render loops. Show expected vs actual parameter, recipe hash, geometry counts, semantic IDs and oracle failures.
4. Export portable request + seed + lock + resolved params + capture profile + screenshot/report paths + failure evidence and CLI repro command. The agent must be able to run the same headless/Playwright CLI without manually driving Studio; Studio is a viewer and launcher, not a required test server. Explicit baseline approval after actual visual review; no automatic pixel-perfect acceptance or approving all changes to suppress defects. Do not hide geometry failures with a pretty skin.

Builder Lab also exposes the [material inspection contract](MATERIALS_PLAN.md#8-stage-1-scope-studio-and-verification): per-part/slot material picker, substrate versus coating, inherited design role/override trace, swatch and real asset preview, supported parameter controls and effective feature/resource diagnostics. Reuse preview isolation; native Babylon graph authoring is a development-only optional integration, not a player dependency.

World Lab links selection to semantic inspector, spatial frames, relevant commit/events and trace. The request console uses the same gateway as a scripted director; show JSON with structured errors, no unchecked eval, no broad mutation shortcuts. Separate preview, dry-run (only if genuine capability exists) and actual commit; destructive tools require explicit target/scope/confirmation. Edit through registered commands in isolated dev worlds; retain reproducibility. Display diagnostic history separately from current revision. Cap graph expansions, table rows and log history; filter/search on demand, virtualize and export bounded data. Full authoring later uses same schemas and transaction boundaries.

## 9. Responsive performance and resource ownership

Apply G24 to GUI-inclusive workloads. All input, DOM, accessibility and Babylon activation initially run on their owning main thread; no worker for ordinary button rendering. Pure expensive schema/index/filter/preview-preparation work may use the existing bounded worker pool with cancellation, scoped inputs, transferable buffers and shared priorities if measured. No separate UI worker pool; urgent input and frontier work win over thumbnails and decorative previews. UI must remain responsive during worker congestion and main-thread upload slices. Never do synchronous readback, large JSON formatting or full graph layout in an input handler.

- Load neutral boot shell before engine, lazy-load routes, Studio and heavy inspectors separately. No Studio modules, debug hooks or editor dependencies in production player dependency graph/network waterfall. CSS/token compile once per profile; cap SVG paths, nested layouts, dynamic filters and animations. Use native scrolling, lists and virtualization; preserve accessible focus for virtual rows.
- Subscribe to narrow immutable projections; coalesce worker/telemetry updates (diagnostics initially 2–5 Hz, progress up to 5–10 Hz when useful; critical events immediately), avoid per-frame whole-store updates. World camera/animation uses renderer loop, not reactive DOM re-render. Update world anchors only when visible/needed, batch transforms.
- Use one GPU preview budget shared with renderer and existing 2–4 ms background main-thread allowance; provisional mobile defaults: one selected live preview, max 256–512 px render size depending on quality, 15 fps idle animation when allowed, static on invalidation otherwise, one queued thumbnail job, LRU count/bytes cap (start 32 thumbnail entries / 8 MiB CPU cache, 16 MiB estimated preview-only GPU allocations excluding explicitly accounted shared assets). Desktop higher caps only after measurement. These are hypotheses, not measured guarantees. Define admission, resize cap, time/byte/count limits and cancellation. No per-row scenes, unbounded preview cache or more contexts by default. If a lease cannot fit, use icon/static state with clear loading/unavailable reason.
- Priority: input/accessibility and critical recovery > required world readiness > visible selected preview > visible thumbnails > speculative/decorative work. Lower preview resolution/animation/update frequency, remove costly ornaments/blur and suppress speculative work before degrading required gameplay. Never alter canonical item/world state for UI performance.
- Stop hidden/background preview render and animation, release temporary GPU resources on close/device loss, abort stale jobs and remove event listeners/subscriptions. Use scoped leases/refcounts and disposal diagnostics. Keep CPU/GPU memory estimates honest (browser cannot always expose exact GPU allocation).
- Measure cold shell first paint, route load, menu open, input-to-feedback latency, frame tails, main-thread tasks, layout/reflow, bundle sizes, DOM count, preview GPU estimates, memory plateau and thermal trend. Initial targets: menu open/feedback p95 <= 100 ms after shell warm, no UI-caused main task > 50 ms in steady interaction, uphold G24 frame intervals/input latency on the named device. T01 records baseline bundle/first-paint budget on chosen physical phone; use a measured cap and regression limit instead of inventing a release-wide absolute download time. No change to G24 thresholds without its recorded approval.
- Extend the G24 physical route: open/close settings and preview repeatedly while chunk preparation/vision/damage occurs, switch themes, scroll large synthetic inventory and Studio test lists separately (Studio desktop), retry/cancel loading, rotate/resize touch, save/load, context loss/restore where supported. Record pre/post warm resource plateau and foreground thermal behavior. Browser emulation is functional evidence, not mobile FPS evidence.

## 10. Trust, community customization and fault isolation

Treat presentation packages as potentially hostile data. Stage 1 accepts bounded declarative theme manifests/recipes and reviewed local trusted TS providers; no arbitrary community JS in main thread or worker just because it is called a builder. Allow safe import/export of theme JSON with schema version, content hash, license, compatibility and parameter defaults. No networking, storage, cookies, credentials, hidden World/Director data or arbitrary commands exposed to theme. Built-in trusted widgets own event handlers and semantic action dispatch. Validate every path, size, layout variant, token, binding and action against registered schemas and capability allowlists; reject unsupported/oversized/cyclic/malformed values, URL injection, prototype pollution and hidden/covered required controls. Use text nodes/escaped content, restrictive CSP and no raw innerHTML. Themes cannot replace login/security/recovery/permission UI, intercept arbitrary input, spoof a confirmed command, hide cancel or force navigation. Keep neutral emergency reset accessible.

For later community publishing: use existing package pipeline and curated review, explicit opt-in, provenance/hash pinning, compatibility/migration, preview of permissions, uninstall and fallback. Prefer data-only community themes indefinitely; if executable extensions are needed, separate-origin restricted execution, narrow message interface, explicit permissions, watchdog and resource limits per §7.5 of the engine plan. Worker alone is not sandbox. Trusted new widget types require reviewed code and accessibility/behavior tests; untrusted packages may compose registered widgets only. Do not allow arbitrary CSS to overlay credential prompts or send network requests.

Studio is separately loaded and disabled in ordinary release build by default; privileged operations require actual runtime/server authorization, not hidden routes. Stage 1 local development is not a multiplayer security model. Later server admin, content author and ordinary player use distinct least-privilege permissions, with audited destructive actions. Sanitize exports/logs by default; no secrets, private NPC facts, user text or director prompt dumps without authorized scope. Diagnostic failure cannot block authoritative commit or recovery. Existing F11, N03, N04, P03, P04 and P05 remain applicable; [P15](PROJECT_ISSUES.md#p15) tracks presentation isolation and stale projections.

## 11. Tests, visual quality and verification gates

Use the shared [Testing Plan](TESTING_PLAN.md), Vitest for pure functions/store/reducers, property tests for seeded themes and descriptors, DOM/component tests for focus and accessible behavior, Playwright for real browser layout/input/renderer integration and deterministic capture. Run core production entry points, not a duplicate demo. Keep fixtures for neutral, medieval, sci-fi, mixed and invalid theme; fixed seed, font, viewport, density, browser, capture timing and stable IDs. Capture wide desktop, phone portrait/landscape, large text/long locale, reduced motion and high contrast. Use stable semantic selectors, accessible roles, deterministic readiness, layout bounds/overflow checks, independent command/World assertions. Automated contrast and axe-style checks plus manual keyboard, screen-reader and physical touch review. Visual screenshot tolerance applies only to aesthetic differences; focus, legibility, required slots, geometry, actions and data leakage are hard failures. Agent reviews actual screenshots and writes rationale for intentional baseline changes. Use screenshot contact sheets with real rendered 3D assets; no external UI textures.

| Gate | Milestone | Required evidence |
| --- | --- | --- |
| UI01 foundation and shell | M0 | Neutral splash/menu/recovery, first paint before renderer, navigation/back/focus, responsive settings, no Studio dependency in player build, keyboard/touch and reduced-motion fixture; real screenshots |
| UI02 procedural packs | M2 | Independent theme pack registered without app source edit; same screen/action semantics in neutral, medieval, sci-fi; deterministic mixed style; validate no decorative raster/UI art assets, stable slot IDs, contrast, bounded vector descriptors, invalid/missing skin fallback and theme switch retaining selection/focus |
| UI03 preview isolation | M2/M3 | Actual generated chair/tool and second appearance; orbit/zoom/reset, front/back/left/right + perspective capture, same recipe identity and semantic parts; no journal/actor/scene mutation, stale selection discarded, visibility/lease disposal, one preview context; model fixture exercises attachment/idle if supported |
| UI04 Studio authoring loop | M2/M3 | Schema-driven form -> real builder -> inspect/overlays -> shared CLI report/capture; world request/result/evidence, chunk/part/vision/damage and perf panels reflect real outputs; export exact reproducible fixture and inspect failure |
| UI05 session lifecycle | M3 | New/continue/load/save/import/export, genuine phases, cancellation before/after commit, restore compatibility, frontier hold, missing pack/storage/device error, stale result rejection; player cannot enter unsafe scene or lose last good save. Repeat the cancellation race after reopening and verify a receipt with unchanged revision |
| UI06 responsive and safe composition | M3 | Player keyboard/touch/responsive layouts, contrast/large text/RTL cases, no click-through or hidden critical control; reject hostile theme/binding/action, Studio permission boundary, mock private facts never exposed, matching duplicate joined or replayed, conflicting and stale commands rejected via actual gateway |
| UI07 performance | M3 | G24 GUI-inclusive physical device trace with [usable entry, frontier waits and timed route](STAGE_1_WORLD_GENERATOR_PLAN.md#entry-and-traversal-timing), budget admission and repeated open/close/theme/preview cancellation, large virtualized list, hidden previews stop, stable resource plateau, no production Studio download, inspect screenshots and verify measured UI timings |
| UI08 real character and inventory | M4 | Actual equipped model and clothing/attachment state changes only after authoritative action; independent rig/animation, orbit and reduced motion; rejected equip, stale revision, quantity/slot/unknown cases, actor unloaded/changed, no World mutation from preview |
| UI09 cinematic | M5 | Subtitles/speaker, choice IDs/epochs, director waiting/reconnect, input/control lease and safe pause, no secret narrative facts, accessible focus and director checkpoint continuation |
| UI10 authoring and expanded gameplay | M6/M7 | Full Studio tools and registered gameplay surfaces, map disclosure, gamepad and action routing, community data pack validation and permission tests; extend budgets on real target devices |

UI01–UI07 are Stage 1 release blockers within their specified scope. UI08–UI10 are future gates, not skipped tests disguised as pass. Add executable gate manifest entries to the shared test runner and include them in verify:stage1. CI verifies deterministic work/caps, contract failures, actual screenshots and reports; G24 physical measurements and human/agent-reviewed visual quality are separate release evidence. A mocked screenshot cannot prove real renderer isolation or world correctness.

## 12. Implementation sequence and Stage 1 scope

**Build the complete reusable GUI foundation now, and complete all screens required by the world-generator product. Do not build the full final game GUI now.** Stage 1 M0–M3 has no general character, action, inventory, narrative or live director runtime. Building them as apparent working screens forces duplicate mock state and future rewrites. Build thin, explicitly fixture-only inventory/character and choice samples in Theme Lab to exercise layout/preview contracts; do not ship them as playable functionality. Later screens plug into the same theme/slot/widget, projection, command and preview system, adding behavior only when domain capability exists.

| Work package | Integrate with | Deliverable |
| --- | --- | --- |
| U1 Design system / renderer spike | T01 / M0 | Tokens, native DOM primitives, input/focus/overlay, neutral vector shell, responsive and accessible controls; choose framework, one-engine preview composition spike and device baseline, Studio separate route/build entry; UI01 |
| U2 UI contracts and catalog | T02–T05 / M1–M2 | Presentation category/schema/pack pins, theme resolver and validation, neutral/fantasy/sci-fi, deterministic style mix, preferences and fallback, accessible screen variants, independent pack; UI02 |
| U3 Asset preview / Builder and Theme Labs | T05 / M2 | Shared Babylon preview service, real generated asset, sequential multi-angle capture, schema-driven builder and theme forms, result/error/export, synthetic inventory/actor screen sample in Studio only; UI03/UI04 first slice |
| U4 World Lab and usable viewer shell | T06–T10 / M3 | Ten presets/new world/seed, full visual request editor and bounded text adapter, actual loader readiness, viewer controls, settings and pause menu, structured public gateway console in Studio, actual entity/part/spatial/streaming/worker indicators; integrate save/restore and error flows; UI05/UI06 |
| U5 Release diagnostics | T10a–T11 / M3 | Baseline vision/damage controls, overlay/trace/perf/event reports, reproduction and visual review, actual mobile stress, UI01–UI07 in verify:stage1; no direct control beyond viewer |
| U6 Live character/interaction | M4 | Inventory read model and functional basic equip/use/drop/transfer as implemented, body-aware slots, animated actual avatar/equipment, action prompts, safe input and pause; UI08 |
| U7 Cinematic | M5 | Dialogue/subtitles, director choices, waiting/reconnect, scene transitions, director checkpoint and authorized presentation intent; UI09 |
| U8 Studio completion / broader gameplay | M6–M7 | Advanced authoring, full inventory/character/journal/map, direct-control HUD, vehicles/combat and optional diegetic displays, community customization/publishing after trust gates; UI10 |

Stage 1 acceptance scenario: from cold boot, select original medieval-style setting and seed, see real loading stages, traverse/inspect streamed world without debug clutter, adjust graphics and accessibility, save, close/reload, resume same committed facts; switch to a compatible sci-fi presentation skin and verify unchanged world hash and controls. Open Studio separately, select chair provider, set a style/seed, generate real model, rotate and inspect parts, capture four sides and export a failing and passing fixture via same test harness. Inspect a world request, optical/destruction results, queue and resource budgets. Cancel a stale preview and generation, restore safe state and demonstrate mobile responsiveness. No claim of full inventory or animated player from synthetic UI fixtures.

## 13. Risks and decisions to validate

| Risk | Mitigation / evidence |
| --- | --- |
| GUI grows into a separate game engine or every era forks screens | One widget behavior, semantic slots, style tokens/recipes; independent theme and same-action test UI02/UI06 |
| GUI preview changes live mesh/actor or leaks undisclosed state | Isolated visual instance, scoped projections, read leases and explicit commands; P15/UI03/UI08 |
| DOM/Babylon layering is brittle or expensive | One-engine preview composition spike, resize/input/depth tests, budgeted static/mobile fallback; UI03/UI07 |
| Procedural style becomes ugly, unreadable or cluttered | Curated profile families, semantic tokens, contrast, density, actual screenshot review, system fallback; UI01/UI02/UI06 |
| Loading reports fake completion or cancel races commit | Actual phase/readiness + attempt/commit fencing and explicit durable outcome; UI05, F11/N01 |
| Theme package runs code or spoofs actions | Data-only recipes, trusted widget handlers, bounded allowlists, neutral recovery and existing trust policy; P04/P15/UI06 |
| Full GUI ahead of mechanics forces duplicated state | Complete shared foundation and real Stage 1 surfaces, gated future integration and fixture-only prototypes; UI08–UI10 |
| Mobile lag from previews, inspector subscriptions or effects | Shared budgets, no hidden renders, virtualization, cap cache and vector cost; G24/UI07/P03 |
| Style switch changes save or actor facts | Separate cosmetic preference/optional presentation metadata from authoritative world and required lock; UI02/UI05 |
| Accessibility or localization breaks custom skins | Mandatory slots/contrast, text expansion and non-color cues, semantic DOM and high-contrast fallback; UI06 |

T01 decisions: framework and actual bundle budget, exact renderer composition for selected Babylon backend, mobile baseline and input policy. T02–T05: freeze minimal versioned theme schemas/slot IDs after independent pack round-trip and validation; no general layout DSL until concrete need. Later: final actor/inventory domain schema at M4, authoring extension and sandbox at M6/M7. Numeric defaults are proposed and must be measured; implementation results and issue status recorded centrally. No runtime or UX usability study has been executed by this design document.

**Definition of done:** a real user can navigate the supported product without developer knowledge, a developer can reproduce and inspect actual generated results, a theme author can independently change appearance without changing behavior or importing raster UI art, and the supported device remains responsive. Do not trade World truth, accessibility, or performance for ornamental complexity.
