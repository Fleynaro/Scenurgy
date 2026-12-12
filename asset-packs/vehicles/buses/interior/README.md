# Passenger decks and driver station

Part of the [bus provider](../README.md) inside the [vehicles pack](../../README.md).
The [control schema](controls.ts) describes the inspector controls, wire defaults, inclusive
domains, units, visibility predicates and construction vocabulary. A seat count is a bank
capacity, never a reservation across a wheel or an entrance. The deck envelope is the
authority for usable space. Coordinates are unscaled metres, +X right, +Y up, +Z forward.
The shared provider handles materials, scale and articulation under the
[SDK contracts](../../../../packages/asset-sdk/README.md).
