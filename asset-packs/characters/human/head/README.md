# Parametric human head

[Human provider](../README.md) · [Construction contract](../../../../packages/asset-sdk/README.md) · [Visual and geometry checks](../../../../docs/TESTING_PLAN.md)

The [control schema](parameters.ts) defines the skull, facial features, colours
and grooming choices of the human provider. This directory owns the local
sculpt and its facial deltas. Character placement, body proportions, bones,
material batching, validation and animation playback belong to the caller.
These modules do not read the World or the browser.

The human decoder supplies every missing value from `headDefaults`. The
normalized sliders have an inclusive 0–1 range and a 0.01 editor step.
A midpoint generally denotes the reference sculpt. `maturity` controls soft
tissue relief in the adult form. It does not determine chronological age.
The same fields apply to any body shape. Hair and beard choices are
independent. The iris, hair, brows and lip tint use packed 24-bit sRGB.
The lip finish interpolates 58% of the way from the skin swatch to its tint.

The design invariant is shared landmarks. Changing jaw proportions, eye spacing
or the selected detail must carry lids, lip contours and their displacement
fields with the generated shape. A held-out combination pairs a narrow face,
broad jaw, widely spaced eyes, ponytail and goatee. Bald with no beard should
remove both sets of visible fibres while retaining brows and lashes. These
are tests of one local construction, independent of presets or scene labels.
