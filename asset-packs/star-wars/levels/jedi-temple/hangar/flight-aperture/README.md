# Jedi Temple Hangar · flight aperture

## HD inspection

![Elliptical opening, metal rim and projecting threshold on the hangar gate](../../hd/jedi-temple-flight-aperture.jpg)

**Jedi Temple · Flight aperture** · LOD 0 · 1,760 triangles · 8 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Room](../README.md) · [Builder](index.ts) · [Fields](../controls.ts)

![Wide apron and taller copper reveal, real Babylon views](presets.jpg)

Use `jedi-temple-flight-aperture` in Models or call `buildTempleFlightAperture(lod, edits)`. The origin is the floor midpoint on the interior plane. The seat points +Z; the separate flight datum points out along −Z at half clear rise. It is not a Levels pedestrian entrance.

- `width`, `height`: outer plate dimensions in metres. `opening` and `rise` multiply them for clear span and height. `flattening` trims the lower ellipse, and `rim` sets the reveal band width. `apronDrop` controls how far the optional facade continues below the floor.
- `catwalk` and `tongueWidth`: clipped external landing tongue length and width, in metres. Its tread, returns and underside remain solid at every tier. The split inner roundel belongs to the host floor, not this cartridge.
- `panels`, `ribTint`, `deck`, `brass`, `lamp` are independent sRGB colours. `trim`, `wear`, `gain`, `lod` adjust polish, near panel aging, emitted radiance and optical detail.

Each side of the aperture follows 36 angular intervals between the exact floor intercept and crown. Edge samples feed the physical wall, inner returns and visible rims; no hidden plane or decorative transparent cap blocks the opening. A fixed contact shell keeps the ends mated across all three LODs. Marker lamps and engraving simplify separately. This ungated opening does not provide pressure containment.

[Capture setup](../README.md#reproduce): default camera (12, 12, −59) → (0, 4, 0), second preset (16, 16, −59) → (0, 8.5, 0), FOV .66 rad.

**Models interactions.** Port and starboard approach lamps have independently
addressed light circuits. Each controls the visible locator and its assigned
runway indicators plus one real point light seated at the locator. Painted
guides never change. The circuits retain their material ownership across LOD
and do not add or bake light into the signed World room.
