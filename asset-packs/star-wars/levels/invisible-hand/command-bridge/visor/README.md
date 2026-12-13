# Invisible Hand · Bridge pressure visor

[Command bridge](../README.md) · [Shared controls](../README.md#parameter-reference) · [Fabrication](index.ts) · [Aft mate](../bulkhead/README.md)

![Pressure visor and pierced brow, independently generated in the same metre frame](presets.jpg)

In Models open `/models.html?model=star-wars%2Finvisible-hand-bridge-shell-visor`. **Pressure visor** is the supplied bridge reference interpreted as editable geometry. **Pierced brow** changes the count, width, belt fraction, opacity and projection of the panes, not a style branch. Generate the cartridge with `buildBridgeShellPart("visor", lod, edits)` from the [public module](../index.ts). The open rear is intentional: the bulkhead, floor and roof are separate stock.

## Babylon HD inspection

![Panoramic visor, posts and glazing](../../../review/hand-bridge-shell-visor.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

## Stations and controls

The [parameter table](../README.md#parameter-reference) defines exact units, defaults, increments and bounds. The 27 controls here are all **Hull** and **Visor** controls, plus `iron`, `lightMetal`, `light`, `tint`, `opacity`, `glow`, `bounce`, `wear`, `roughness`, `seed`, `lod` and `spaceView`. The seed affects the geometric stock’s shared metal grain and the optional preview sky. A pane remains optically transmissive at 1 − opacity, even at far LOD; a strut stays opaque and both are solid.

For a perimeter sample (x,z) the horizontal map is (kx, aft + k(z − aft)). Scale k = 1 at the toe and sill, 1 + flaring at the elbow and 1 − taper at the soffit. Shared edge stations prevent cracks. The elbow lies at `belt × (height − 0.36)`. The two mirrored oblique cheeks take `corners` bays each; the front and long flanks use independent pitches. Each upright is a swept rectangular bar: cross the tangent with the inward normal to get width, cross back to keep its thickness perpendicular to the sloping spine. Status marks follow the face of that bar, not a screen-space overlay.

During replacement, check the opposed `star-wars:bridgeShell.visor` plug with `checkBridgeCartridge`. The mate is at (0, sill/2, depth/2), on the forward coaming. An incompatible shoulder, footprint, rake or folded cross-section fails even if the plug centre happens to coincide.

![Visor installed on the empty structural room seen from outside the bow](approach.jpg)

## Evidence

Measured near/mid/far: **4,048 / 1,060 / 640** triangles, 6 / 5 / 3 draws, 334,368 / 89,880 / 34,560 mesh bytes, 392 / 143 / 108 parts. The 640 contact triangles do not change. Near shows retaining clips and light ticks, mid keeps the inset race, far retains the glass and pressure frame. See [shared verification and limitations](../README.md#cost-and-evidence). Both sheet frames use eye (6.8, 9.4, 24) → (0, 2, 1), FOV 0.94 radians. The installed exterior uses (4.2, 9.4, 26) → (0, 1.4, 0), 0.83. Sky off for these studio views.
