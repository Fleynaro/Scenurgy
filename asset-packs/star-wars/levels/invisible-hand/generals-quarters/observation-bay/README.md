# Observation bay

[General’s Quarters](../README.md) · [Parameter table](../controls.ts) · [Construction](index.ts)

## Babylon HD inspection

![Observation bay, pane and sill](../../../review/hand-observation-bay.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

![Standard canted observation pane with warm mullions](standard.jpg)

Open **Invisible Hand · Observation bay** or call `buildQuartersComponent("observation-bay", 0)`. The standalone card takes the centre chord of an odd-panel bow in the same metre frame as the room. Supply two independent ribs to `appendObservationBay` for a custom chord. In a connected chain, call `appendMullion` once per shared rib rather than twice per bay.

`halfWidth`, `bowRadius` and odd `bays` determine the chord length, spring and end tangents. `height` is the crown datum. `sill` ends the vertical foot, `rake` sets the head displacement and `cowl` determines where the roof returns inward. `stile` sets the strut width, `reveal` the gasket depth, `cassettes` the overhead cladding count and `railLights` the number of light segments. `glass` is opacity; `glassColor`, `lampColor`, `plateColor`, `rimColor`, `bevelColor`, `roughness`, `wear`, `bounce` and `glow` control the independent finishes.

`verifyBayJoin` tests opposed horizontal vectors, equal depth and coincident foot, sill, inclined head and crown in the two **parent** frames. Shifting the head while leaving the sill in place is not a connection. A pane is transmissive and physically sealed: it has a distinct slot and structural triangles, never a walkable socket. The two seam ports are local to the bay.

![Steeper and wider comparison bay with cool lighting](raked.jpg)

The default near / mid / far versions have **268 / 220 / 110 triangles**, 15,240 / 12,264 / 5,940 visual bytes and 14 fixed contact triangles. Near adds the segmented runner, crown details and rounded lenses; mid reduces these, far keeps the structural chart and simplified lights. See the [room verification notes](../README.md#geometry-queries-and-costs) for commands. Native Gallery cameras: `[5, 5.6, 3]` aimed at `[0, 5, 17]` and `[-6, 6.01, 2.01]` aimed at `[0, 5.2, 17]`.
