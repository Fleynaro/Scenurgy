# ADR 0004 — Opt-in local fracture in the Models viewer

**Date:** 2026-12-13  
**Status:** Accepted design for a gallery pilot. The verification checklist is not evidence of completed work.  
**Authority:** The owner requested a realistic-looking and fast playable destruction demonstration, starting with the Venator, and explicitly separated provider data from the destruction mechanism.

## Decision

Do not mutate an installed World recipe to make a preview destructible.
A builder can opt a particular result into a local damage session; ordinary
builds retain the original render path and do not carry fracture metadata or
allocate damage state. A Models session owns the mutable state and its
resources. Leaving the range destroys the session; resetting it restores
the original mesh and clears effects. This is not World persistence or replay.

- **Provider:** Supplies stable local component identifiers and bindings to
  actual visible surfaces. Each kind of construction provides its own
  reaction properties: for example, thin glazing opens earlier than thicker
  plating. Connections or support, where described by the builder, express
  how pieces relate, not a scripted result for a named hit location.
- **Runtime:** Works in asset-local space and depends on neither the
  ship builder nor Babylon. It queries the surviving geometry and applies a
  bounded local damage update. Detached render fragments and the remaining
  mesh are separate outputs. Repeated impacts in one session act on what
  remains, including geometry newly exposed by an opening.
- **Presentation:** A standalone flight range is discovered from the Models
  asset's capability. It reads pointer/keyboard input, draws the fictional
  projectile and effects, displays damage and debris, and optionally adds
  arcade gravity to detached fragments. A flight effect may call the damage
  adapter at the actual scene intersection; a flash is never proof of a hole.

## Alternatives and limits

Do not eagerly instantiate one body per intact shard or copy a pristine
mesh per rendered frame. Do not bake explosion lighting into material
textures. Do not treat shader cracks or decals as the sole representation of
a broken open surface. Prepared partition and localized edits are compatible
with the [destruction plan](../DESTRUCTION_PLAN.md); this pilot does not
promise arbitrary volumetric fracture, continuum stress, or full rigid-body
collision simulation. Its intensity controls have no real-world units.

## Verification

1. A normal non-opt-in Venator carries no damage session or extra stock;
   the existing signed World edition retains its verified geometry.
2. A supported unfamiliar fixture can use the same runtime without
   importing the Star Wars pack. Damage is localized, a miss changes nothing,
   damage can accumulate, and a test ray goes through a proven opening.
3. In actual Models, verify launch-to-contact timing, material-dependent
   damage, two shots at one place and one elsewhere, gravity off and on,
   and exit/reset. Capture real Babylon frames of impact, detached pieces
   and the persistent damaged state. Note observed budgets and distinguish
   desktop render checks from mobile performance.
