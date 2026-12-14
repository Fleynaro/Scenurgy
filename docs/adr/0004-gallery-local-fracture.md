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

## Follow-up — permanent dents and contact footprint

The owner requested a second form of damage: a fictional contact can deform
a surface without opening it. This extends the same transient Models
session; it does not authorize World state changes or model a real collision.

The builder may add relative compliance to an existing component response.
The common runtime applies the dent to current vertex positions and refreshes
picking and normals for affected geometry. It must not add a crack decal as
a substitute for displacement, close already opened holes, or mutate the
original asset. Preserve stable owner ranges, UVs, and shared seams as the
surface stretches. Hard stock with no suitable response does not silently
become soft. Current impact controls use abstract gameplay values, not
engineering estimates.

The contact profile separates **intensity** (depth) from **relative contact
area** (footprint). Area is linear in the control value; the corresponding
length scales with its square root. Projectile blast controls retain their
existing meaning. A compact visual contact cue does not decide the hit or
substitute for a dent. Deformation and fracture share the same current
mesh, picking and reset path.

**Verification:** Re-hit a displaced panel and prove a changed surface depth
with a ray; vary area at fixed strength and strength at fixed area. Test
welded/coincident render vertices, rigid adjacent parts, and a later fracture
through the bent surface. In Models, compare the same plate and camera
before and after the ram and verify that the reset matches the clean panel.
Do not infer ship-wide rigid-body collision, stress propagation, mobile
performance or persistent World support from this pilot.

## Follow-up — free flight, compartment stock and separation

Flight is a presentation capability for every Models asset. A damage recipe
enables an independent switch, off on entry. A normal flight needs no
destruction build, and a late reply to an unarmed projectile cannot mutate
the displayed state. An eligible model can prepare additional authored
internal geometry when damage is first enabled. Turning damage off neither
repairs the hull nor stops already detached pieces from drifting.

Where a builder supplies economical compartment stock, it describes floors,
partitions and equipment before contact, not a decorative mesh invented for
one screenshot. The result must remain consistent with installed rooms and
authored openings. The historical World recipe stays unchanged. A cross-
section must show some recognizable interior behind a missing wall, while
genuine open deck space remains open.

The runtime may turn a provably disconnected group into a moving section.
Load-bearing owners are separate from cosmetic batches; disconnected
geometry that predates the damage is not evidence of separation. Compare
the supported configuration against current surviving contacts, not against
overlapping outer bounds or one chosen impact coordinate. The section keeps
its real geometry and material slots, leaves the surviving stock and gets a
bounded impulse and rotation. The view retains a separate bounded pool for
these sections, so they do not vanish with transient sparks. This does not
introduce rigid-body interactions between free sections or World saves.

**Verification:** Start flight on a damage-capable and unrelated ordinary
asset; verify disarmed controls and cancellation of a pending projectile.
Check the Venator's unbroken hangar openings and the contents exposed from
the same vantage after a large loss of exterior plating. Prove true
separation under repeated edits and that a surviving seam or alternative
support keeps the section attached. Capture the same section at two times
after disconnection, and verify reset restores the original geometry.

## Follow-up — anchored stock and closed recesses

A preview may declare its surviving body anchored, so an impact does not
translate or spin a building or rooted object as a whole. Detached pieces
still use the same renderer path. Fixed roots are actual surveyed geometry
with immutable support; declaring a root does not add an invisible floor or
create contact where the provider emitted a gap.

A shallow recess is a bounded provider contract for an opaque plane, not an
opening. Replace only the clipped surface with a closed backing and side
reveal at the measured, provider-limited depth. Newly exposed backing is
pickable but never a new front for a deeper cut. Nearby uncut surface can
still be edited; authored doors and apertures are untouched. Glazing uses
separate, thin translucent fragments and never advertises a closed recess.
