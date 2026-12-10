# ADR 0002 — Setting-specific content and the first generator release

**Date** 2026-12-10

**Design authority** The owner requested recognizable authored objects, independently installable setting packs and a complete first-stage world generator driven by declarative director requirements. Implementation and runtime verification are pending.

## Context

The previous roadmap placed a terrain/tavern slice in M2–M3, broad city and cave content in M6, and the director gateway in M5. A GLB could be loaded, but a request for a particular fictional ship could still select a generic procedural freighter through style ranking. Installing two universes could also make the rules of both eligible in the same scene.

## Decision

1. Represent a setting and edition in the existing scoped design context. Use the trusted catalog lock and explicit eligible exports for discovery and rule expansion. Neutral dependencies, exact authored designs, procedural families and explicitly permitted crossovers use the same resolver. Historical queries follow World identity and authority.
2. Let assets declare fixed representations or pinned construction recipes, locked features, allowable variants and stable parts. Bind a named individual once per continuity instance in a timeline. A repeatable model or class can have arbitrarily many distinct entities within ordinary generation budgets. Identity, edition and geometry pins each answer a different question.
3. Ship the first generator across M0–M3. Bring forward the JSON discovery/query/generation gateway, representative terrain, settlements, houses, furnished rooms, dungeons, caves, authored-content selection and the browser streaming viewer. Later cinematic milestones retain the runtime action, scene-entry, player and director-recovery gates. Use Vitest for unit/integration and Playwright for browser evidence.

## Alternatives and consequences

A separate franchise registry or prefab resolver would duplicate the existing type, role, precedence and version machinery. A global style score admits the wrong design even when an exact identity is required. Making all imported rules globally active also lets unrelated installed packs change generation. The chosen scopes allow a neutral tree and a highly specific vehicle to coexist, with a traceable reason for each selection.

The change advances concrete content and a generation entry point. It preserves the Entity/Constraint/Rule model, independent asset delivery, F03–F06/F10–F11 and N01–N08. F11 publication and restore still use a single authoritative World writer. A request can always receive a classified response. Successful generation requires realizable hard requirements, sufficient evidence and resources. The first-stage fixtures establish a measurable supported domain which future packs can extend.

## Verification

The [Stage 1 handoff](../STAGE_1_WORLD_GENERATOR_PLAN.md) specifies execution order, positive required fixtures, counterexamples and release evidence. [B15](../BUILDER_ARCHITECTURE_PLAN.md#121-builder-regression-gates) covers exact design, continuity, mixing and restore. [P12](../PROJECT_ISSUES.md#p12) tracks implementation and verification. [P11](../PROJECT_ISSUES.md#p11) retains its previous status for continuously valid live obligations. The conservative static generator can deliver the requested world before that runtime policy is chosen.
