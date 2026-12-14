# Technical interior props

[Electronics](../electronics/README.md) · [Workshop](../workshop/README.md) · [Lighting](../lighting/README.md) · [Office](../office/README.md) · [Appliances](../appliances/README.md)

Each article in [the catalogue](gallery.ts) owns its dimensions, assembly and examples.
A named example is data. The [factory](builder.ts) never receives its name when
building a model. A design can freely combine independent aspect, count, spacing,
finish, exposure, polish and wear controls. Counts are bounded before entering a loop.
Inputs outside the declared intervals or increments, missing controls and extra keys
are rejected by the public SDK.

## Construction

[Plan](plan.ts) records semantic stock in right-handed millimetres: X across the
workbench, +Y up, +Z towards the operator. The common floor is the lowest conservative
extent, **not** the lowest vertex of a requested LOD. The size multiplier is applied
once on conversion to metres. This preserves tiny lead dimensions and prevents contact
drift when removing trim. Repeated addresses use construction keys such as
`pins.pin1.shoulder`, not buffer ordinals. Group frames share the article origin;
individual stock pivots sit at their design centres.

The public `articles` export returns each builder. Its `build(values)` gives Gallery
meshes and facts together with an SDK `AssetConstruction` and indexed geometry over
the same typed buffers. Slots carry stock, finish and optical response. A contact box
only represents **coarse static occupancy**. It deliberately fills visible apertures:
never use it for optical answers, detailed grasp or physical clearance. No movable
joints, load ratings, destruction, registered World provider or published simulation
are implied by the inspection path.

## Retained Gallery mechanisms

The Gallery variant may publish a mechanism over exact stock owners. An
article attaches translations, hinge pivots and telescope anchors in the
same drawing units as the visible stock. The Workshop scales these once,
removing controls whose owners are absent. An optional last visible LOD
also suppresses controls if a round knob survives but its mark does not.
A published joint is a visual operation on the bound model, not a claim
that the native collision proxy moves or that a device is simulated.

Use [detents](detents.ts) for physically named settings, including the
as-built pose even when it falls between settings. One [abacus](../office/abacus/index.ts)
row has one count with ordered bead phases. The [vise](../workshop/bench-vise/index.ts)
moves the jaw and handle together but telescopes the exposed screw about
its stationary end. No preset name or card ID is needed by the player.

## Fidelity and checks

[Mesh fabrication](mesh.ts) uses bevel strips and corner caps for cast stock,
frusta with split cap normals, ellipsoids with shared poles and swept tube frames.
Near views keep small inscriptions and edge breaks. Room views use 12-sided main
shafts and omit tiny details; distant views use 8 and omit secondary features.
Plan costs are exact triangle counts; the conservative byte cap reserves three
unshared XYZ position/normal tuples and three 32-bit indices per triangle.
The common box diagonal bounds displacement from omitted protrusions. Per-item
tables report **actual** default buffer costs, excluding the inspection metadata.

Run `npx vitest run tests/integration/assets/indoor-tools.test.ts` from the repository
root. It checks the three SDK levels, default and alternate geometry, held-out
combinations, fixed contact, actual triangle ownership and parameter admission.
The older `preview.jpg` files are CPU studio views of the default near buffers, rendered at 1280 × 1024
then reduced to 640 × 512. Lighting, shadows and tint are illustrative, not a Babylon
or mobile performance claim. The same inspection also checks front, rear, top and
distant silhouette. The gallery supports arbitrary viewing angles and independent edits.

The [shared native review](../README.md#native-models-review) is separate. The
`context.jpg` in each article folder comes from Models in Babylon. The registered
[Gallery projection](builder.ts) adds procedural grain to wood and a weave to woven
fabric for near inspection only. Neither the raw construction nor its memory-sharing
geometry changes. A fixture's `brightness` remains a material control. In the
inspection context only, a nonzero emitter also supplies one live point light.
