# Death Star · Hangar overlook

## HD inspection

![Long glazed walkway along the hangar wall](../hd/death-star-flight-overlook.jpg)

**Death Star · Hangar overlook** · LOD 0 · 2,100 triangles · 7 draw calls in this view.

[Capture settings](../hd-review.json) · [HD rendering notes](../README.md#hd-inspection)

<!-- End of HD inspection -->

![Standalone upper observation gallery looking along the windows](overlook.jpg)

`buildFlightOverlook(lod, edits)` builds an independent room. The floor is
local Y=0; its −Z entrance accepts a 4.2 × 3.8 m Levels passage. In the
[sector](../assembly/), the port meets the head of the stair. The assembly
shares a **single** physical window with the adjacent hangar, never a
duplicated pane or a painted view of the room. Solid glass blocks a foot;
the mapped semantic slot admits light (transmittance 0.84).

![Same component fitted to the occupied level, viewing the lower deck](../assembly/window.jpg)

[20 controls and defaults](index.ts) include [common finishes](../assembly/README.md#finishes-and-capture)
and the [shared pane dimensions](../hangar/index.ts). Width × depth × height
defaults to 6 × 42 × 5.6 metres. `west` means this gallery sits west of its
host; its glass therefore faces east. `window` is the glazed/depth ratio,
`panes` the number of divisions, `glassHeight` the clear height, and `sill`
the offset from this deck. `posts`, `conduit`, and `boxes` respectively count
slotted light recesses, overhead service feeds and individual equipment cases.
The second preset reverses the window, widens the aisle, simplifies the ceiling
and removes all cases.

![Open inspection floor](outlook.jpg)

LOD0/1/2: 2,100 / 1,536 / 822 triangles. The standalone gallery retains
264 contact faces as lights and ducts simplify. See [tests and rendering](../assembly/README.md#finishes-and-capture).
