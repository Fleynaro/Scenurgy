# Russian private homes

[Russia stock](../README.md) · [Generic Houses builder](../../buildings/houses/README.md)
· [Urban parameters](../urban/parameters.ts) · [Asset gates](../AGENTS.md)

**Models → Russia → Residential buildings → Russian private home** wraps the
existing Houses card. The five editable examples combine brick, silicate tones,
or plaster; gable or hip; brown, green, blue, red and weathered sheet pigments;
porches and optional side annex. The owner's aerial samples inform massing and
colour variation, not baked textures. Contemporary masonry blocks are distinct
from [Izba](../izba/README.md), which retains its own log courses and carving.

Call `privateHousePins({ cost, warmth, wear }, seed)` from
`@scenurgy/russia-pack/urban/parameters` before merging explicit house pins, then
call the normal Houses decoder. The three optional axes have unit domains and
defaults 0.52 / 0.53 / 0.27. The unsigned 32-bit seed independently varies stock,
palette, roof form, roof steepness, frequency of dormers, glazing and modest
joinery. No seed selects a particular property address. Higher cost increases
the chance of hipped roofs/fine joinery, not the storeys or plot size. Wear fades
intrinsic pigments and lightly changes condition, without baking light.

The card inherits the parent Houses controls and geometry tiers; it keeps
actual porch and door stock, optional rooms, architecture colliders, PBR,
non-baked materials and any admitted original inspection damage. Its samples
leave rooms off by default. Explicit author choices such as `width`, `depth`,
`floors`, `annex`, `plinth` and neighbour constraints stay editable. The site
planner reserves grade/steps and yard-side access with the native shell;
never duplicate its fences, gates, garages or driveways here. A lot context is
not a claim that every private property contains a car, person or interior.

The cold appearance module imports only type data; it needs no native survey
and is safe to call during deterministic candidate selection. Compositing or
terrain placement does not happen in this adapter. See the native Houses media
and reproduction path above; visual verification of these additional presets
belongs to the associated branch check.

Use [fixed Native cameras](views.json) under the shared stage when reviewing
this card. Run the [focused tests](../../../tests/integration/assets/russia-private-homes.test.ts)
for palette composability, editable size, native LOD equality and cold
entrance evidence.
