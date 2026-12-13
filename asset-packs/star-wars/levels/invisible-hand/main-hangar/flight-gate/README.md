# Invisible Hand · Hangar flight gate

[Main shell and shared parameters](../README.md) · [Control domains](../controls.ts) · [Builder](index.ts)

| Blue flight mouth                                                              | Closed pressure wall                                                         |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| ![Open chamfer, narrow light rim and translucent atmosphere curtain](open.jpg) | ![Opaque eight-section pressure shutter and diagonal stiffeners](sealed.jpg) |

Open `/models.html?model=star-wars%2Finvisible-hand-main-hangar-gate` or use `buildMainHangarPart("gate", lod, edits)`. The wall plugs into the room's `star-wars:main.gate-seat` at the centre of the −Z sill. The independent **Clear flight gate** example removes both screen and inspector sky and changes the corner clip and guide color. An aircraft opening is not an ordinary crew passage.

- `width` and `height` set full plate size. `aperture` (0.45–0.965, default 0.91) scales width, `head` (0.39–0.76, default 0.653) scales height. `bevel` (0.035–0.235, default 0.115) multiplies aperture height to give the equal X/Y corner clips. Default opening: 58.24 × 13.713 m. `lip` sets the surrounding gasket, 0.11–0.87 m. `drop` reserves the overhead carrier and `roofPanels` sets the upper return's rib cadence.
- `flightClosed` replaces the flight opening with an actual solid, opaque, clipped shutter. `leaves` (4–18, default 10) distributes face sections between the clipped corners. The rear wall of a complete room always uses a closed version. This is a static choice, not an animated door.
- On an open gate, `atmosphere` enables a transmissive plate with `opacity` 0.02–0.62. The screen is absent from physical contact. The light bead follows the aperture instead of filling the centre. Only open configurations publish `star-wars:main.flight-mouth`. The room's `flight` record reports its dimensions, clipping, state and floor centre.
- `spaceView` adds a camera-relative synthetic star field to the inspector, never the physical construction. `seed` controls its noise and stellar positions. `line` colors the guide and `lamp` the upper return. Shared enamel, alloy, polish, wear, metal reflectance and practical gain remain separate.

Near/mid/far open gate: **276 / 164 / 96 triangles**, 280,936 / 78,280 / 5,424 mesh bytes, 34 invariant structural contact faces. Distant levels drop fine lenses and the broad optional fringe but retain the screen when requested. The plate, seal, return, lenses, screen and individual shutter braces have distinct semantic owners. Studio captures: eye (11, 7, 11) towards (0, 9, −39), FOV 0.872; sealed eye (4, 11, 4) towards (0, 10, −39), FOV 0.799.

## Babylon HD inspection

![Atmosphere curtain in its frame](../../../review/hand-main-hangar-gate.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)
