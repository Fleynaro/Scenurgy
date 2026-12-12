# Bus side construction

[Bus builder](../README.md) · [Vehicle pack](../../README.md) · [Surface contracts](../../../../docs/SEMANTIC_VISION_PLAN.md#3-builder-output-and-semantic-surface-attribution) · [Visual targets](../../../../docs/images/README.md)

This folder owns the longitudinal shell, openings, glass, trim and doors between the two end seams. It is private to the bus provider. [The controls](controls.ts) define the typed inspector groups, units, default values, conditions and component vocabulary. They describe geometry independently of model names, eras or gallery fixtures. Counts are integral, pitches are target distances in metres and continuous percentage controls select fractions of the available local clearance. Paint comes from the common bus palette.

Unit coordinates have +Y up, +X right, and +Z forward. The side extent runs from the rear seam to the front seam. The ground deck supplies the sill, entry threshold and clear height. Upper decks do not inherit holes from lower doors. The roof rounds meet the end panels along 90 mm quarter circles. The floor and wheel boxes belong to the interior. Tyres, end faces, roof equipment and any bellows have separate owners. This module supplies static representations without action, accessibility or motion-clearance claims.
