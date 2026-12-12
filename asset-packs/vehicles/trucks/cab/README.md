# Cab, bonnet and driving position

[Trucks](../README.md) · [Vehicle requirements](../../AGENTS.md) · [Construction contract](../../../../packages/asset-sdk/README.md) · [Optical surfaces](../../../../docs/SEMANTIC_VISION_PLAN.md#3-builder-output-and-semantic-surface-attribution)

The cab is a local fabrication stage of the truck provider. It shares the powered unit's deck and steering axles and owns the complete front assembly above and ahead of those axles, including their wheel arches. The chassis owns the tyres and the remaining arches. Dimensions are unscaled right-handed metres, measured from the road below the front face. Positive Y points up, positive Z forward. The cab occupies negative Z. Only the provider applies the unit transform and uniform scale.

[Control definitions](controls.ts) are the source for the editor, spelling, domains, increments, defaults and component vocabulary. [Visibility rules](visibility.ts) hide inapplicable details without changing the assignment. Every percentage is a position in a feasible styling range. Counts are exact. Boolean switches add or remove physical parts and their bindings. The cab has no random geometry or preset dispatch. The parent owns recipe validation, worker cancellation, the support and collision model, optical classification and batching by PBR finish.

The construction invariant is a single belt line, header, door division and deck datum for every panel, seal and actual aperture. A steeply raked four-door sleeper and a short two-door flat front can share the same section equations. A cab too short for the requested door rows and berth is extended during layout admission. A visible closed leaf is a semantic part and does not imply any hinge motion, damage, drive controls or access simulation.
