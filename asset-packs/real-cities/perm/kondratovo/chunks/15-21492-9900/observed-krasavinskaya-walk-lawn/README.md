# Krasavinskaya south walking connection and street frontage

The west part of signed MapToGame route 18370938, 15/21492/9900 #235, between its exact southwestern cap and the same feature already drawn in northeast-mulyanka-outer. The 60.5886 m axis is selected from the original link before buffering at the original 1.65 m nominal model width; the published east paving is retained exactly and the new surface meets it with no gap or overlap. Three separate source greens (2549941, 2549934, 2296090; 249.9465 square metres) cover the visible structural lawn strips. Source land and path are separate materials. Dated MapToGame street references are used for visual plausibility, not baked textures.

The southwest archive cap has a real 6.59 m gap to the nearest modeled public paving: no guessed extension. A second missing section of the same archive axis farther northwest runs behind the observed construction fence and cannot be validated as open from the retrieved street views. No new road, parking, access designation, paths through a fence, cars or people. Existing polygons and fence are not altered.

Run `python compile.py --check` and the scoped integration test under `tests/integration`. Both surfaces are included in actual Near/Mid/Far chunks, not the global preview framing mesh.
## Surveyed southwestern park connection

Two additional authoritative segments, `14785307` (#240) and `1363576`
(#167), show that the old southwestern gap need not be guessed. They join
the existing `6353233` and `18370938` footprints by their original source nodes.
The exact axis totals 14.67314 m, with about 20.11 m² of new paving after
cutting away the already drawn paths. The original ground-level unenclosed
walk is corroborated by public street views 1408509798, 1408508002 and
1408506658. Width is the same nominal 1.65 m as the neighboring network.
No additional access, paths through the distant construction fence,
new road paint or photographed pixels are added. Run
`python compile-park-seam.py --check` to validate the deterministic clipping.
