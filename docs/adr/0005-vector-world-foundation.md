# ADR 0005 — Vector World is the generation foundation

**Date:** 2026-12-14. **Status:** Accepted. **Authority:** The owner requested
one world generation foundation and a codebase aligned with its vector model.

## Decision

Home's **New world** action opens the vector authoring page. A bounded,
versioned geometric document describes points, strokes, polygons, seed,
scoped context, and explicit object demands. Independent local domains
complete underspecified terrain, urban and interior shapes. They send typed
native needs to the provider registry and check actual geometry, support,
clearance and seams. A single dedicated Worker boundary drives the same
render path for examples, freehand drawings and file imports.

There is no separate intent/inference runtime for the world generator. When
choosing new vocabulary, prefer extensible geometry or scoped values, local
deterministic algorithms, and native providers to global reasoning over
arbitrary relations. Do not turn the Models prompt or Studio into another
world generation entry.

## Boundaries

A rendered generated scene is an observer projection, not authoritative
World state, physical readiness, or a promise of durable gameplay. The
generation editor saves and opens admitted map documents only. Keep neutral
asset providers, Models, Studio, foundations and independent engine contracts.
Reusable model schemas, physics/optical/runtime protocols and retained asset
pins are not owned by the generation UI.

Use the [design](../VECTOR_WORLD_GENERATION_PLAN.md), [editor guide](../../apps/client/generation/README.md)
and [verification plan](../TESTING_PLAN.md) to review the shipped path. Test
native browser reachability, actual Worker and lazy dependencies, cancellation,
and positive/negative spatial holdouts. Desktop software-rendered evidence
does not imply a mobile performance result.
