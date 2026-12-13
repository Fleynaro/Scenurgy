# Jedi Temple · Star Map Rotunda

## HD inspection

![Star chart above a circular floor medallion and curved glazing](../../hd/jedi-temple-star-map-rotunda.jpg)

**Jedi Temple · Star Map Rotunda** · LOD 0 · 9,336 triangles · 26 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Tower kit and all 59 controls](../README.md#controls) · [Implementation](index.ts)

![Internal projection and glazed tower bays](interior.jpg)

Use `buildStarMapRotunda(lod, edits, socket?)` or search for `jedi-temple-star-map-rotunda`. The name describes the two supplied **tower** images. They show a shorter single-tier drum with dark fluted shafts, an ochre crown, a blue and brass floor, ceiling starbursts and a suspended field of light. None of those choices locks out high windows, chairs or another finish.

![The open throat, illuminated jambs and arch](entry.jpg)

![Looking into the cutaway drum](survey.jpg)

With a 5.45 m apothem, 5.05 m clear height and a 27% upper band, seven broad panes surround the projected points. `projection` and `spread` control luminous points **inside** the chamber. They have their own stable semantic IDs, ignore optical occlusion and do not collide. In contrast, `starfield`, `haze` and `horizon` affect only the gallery atmosphere beyond the windows. Set `projection: 0` to remove the field entirely or increase `arms` above zero to replace the ceiling compasses with a lamp. See [construction and LOD evidence](../README.md#construction-and-lod-evidence).

![Star map, Seminar and Still room](presets.jpg)

Left to right: **Star map**, **Seminar** (nine chairs and a concentrated golden light field), **Still room** (overhead lamp only). Camera eye → target / FOV for the first preset: interior (0.3, 1.61, −1.13) → (−0.3, 2.16, −7) / 1.05; reverse (−2.1, 1.68, −9.2) → (1, 1.98, −1) / 1.09; cutaway (−3, 8.65, 4.45) → (0, 1.6, −6) / 1.02.
