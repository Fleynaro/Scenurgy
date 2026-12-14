# Indexed sidewalk fixture receiver

This read-only [transport contract](../README.md) observes a signed oblique
walkway in an actual ordinary Site, including after cold Continue. It provides
a measured dry **paved shoulder** in its page frame and a native placement,
without issuing a World grant, authoring a new plot, adjusting terrain or
silently narrowing the public passage. Suspended structures, motors, canopies
beyond an observed page, entry flares, hubs and graded off-pavement supports
are not admitted by this contract.

[Read the receiver](index.ts) on the unchanged original issued World with
`openSidewalkRead`; its station selector names the exact signed street, one
constant-heading station and the lower/higher transverse side. It verifies
issued native stock, the original indexed walkway contacts and matching
walkway faces in both near and far pages. A copy or expired read cannot be
renewed by naming its address. Signed addresses and binary64 page origins
remain separate from local Float32 render/physics buffers.

Then request a locally installed fixture by its semantic capability, optional
exact type, style/seed, required clear walk width and headroom, and an inward
setback from the actual outside edge (mm). With an explicitly authored walk
width, the greater required clearance wins. If nothing is left, it refuses
instead of taking away the owner's clear width. The trusted
[native fixture projection](../../../../../asset-packs/settlement/builders/site/native-ground.ts)
uses the same stock factory and exact SDK supports at both requested levels.
[The fit](fixture.ts) measures each required foot and the actual visible faces
and solid box colliders below the clearance, while reserving a separate
through strip. A high lamp arm does not displace the pedestrian strip.

[Indexed measurement](indexed.ts) rotates to the unnormalised integer tangent
chart, retaining exact coordinates for the relevant packed faces. Its
candidate outside cut uses the whole longitudinal footprint and exact
outward rounding, not the farthest corner of a clipped grid cell. Exact
triangle-union coverage then proves both complete rectangles, not just
centres or known feet. Clearance is measured against committed solids and
both visual levels, and unobserved neighbor pages cannot supply space.

[Native integration tests](../../../../../tests/integration/spatial/signed-sidewalk-receiver.test.ts)
reopen two ordinary certified non-cardinal directions and use a real
Streetscape fence and Civic clock, with bounded width/headroom, bad fit and
interior slit controls. Only read-only receiver placement is proved: any
future production commit must also authorize the exact swept location,
reserve the remaining space jointly with other fixtures, attribute it to a
signed owner/page within byte and owner limits, and independently replay that
placement. Existing local grid roles and historic signed building editions
are unchanged.
