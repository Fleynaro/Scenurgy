# Routes core

[Routes](../README.md)

A route's centre progresses in horizontal arc length using metre coordinates with Y up. Heading zero points toward +Z; positive heading turns toward +X. Elevation, bank and horizontal bend are independent parameters. Endpoint forwards point out of each attached segment and must face each other. The physical join checks frames, elevation and section compatibility instead of connecting nearby endpoints by name. Coincident projections at different heights are distinct unless an explicit compatible connector exists.

Run `npm exec vitest run tests/unit/routes/core.test.ts` to check evaluated frames, signed and flipped joins, and incompatible profiles. This is a geometry and port contract, not yet the stock builders or the city solver.

The [shared mesh writer](skin.ts) seals material and semantic ranges, contact geometry and endpoint anchors through the Asset SDK. Gallery meshes do not serve as contact proof.
