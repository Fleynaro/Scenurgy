# Street networks and settlement fabric

This module of [Vector World](../README.md) owns local outdoor transport and
frontage geometry. It is not a World installer, a semantic solver or a source
of vehicle content. The author draws points, paths and regions, never provider
recipes or references from one asset to another.

[Station contract](types.ts): an occurrence is a local road graph, one XZ
origin, one reference elevation and a yaw in radians from +Z towards +X.
Links use **full** physical corridor widths (public strokes 2–30 m including
footways, 7 m by default). The links carry optional signed arc turns and
structural loads. A bridge is an elevated section with foundations; two
projected lines sharing XZ do not imply a junction. A hub trims all incoming
arms, and exposed lane sockets are the only joins to neighbouring owners.
Occurrence-space geometry stays near the origin even when the owner page is
hundreds of kilometres from (0, 0).

The types describe transport geometry, not proof of clearance. Acceptance
requires a measured continuous road surface, dry fitted approach, positive
under-deck space, legal approach grade and independently checked crossings.
Density likewise refers to occupied native ground area in a gross land window,
not the number of proposed buildings, floors or parcels.
