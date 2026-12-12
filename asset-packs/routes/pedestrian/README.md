# Pedestrian corridor

[Routes](../README.md) · [Metric frames](../core/README.md) · [Verification](../../../tests/unit/assets/routes-pedestrian.test.ts)

[planPedestrian](alignment.ts) fits a tapered walking width to one horizontal
arc. Use it from `@scenurgy/routes-pack/pedestrian`. The [control table](controls.ts)
is the machine-readable reference: each row gives inclusive bounds, increment,
default, meaning with units and inspector group. Placement is separate:
`from` fills an omitted entry heading, origin and width from a `walk` port;
`to` fills an omitted exit width and verifies the resulting alignment. A conflict
throws rather than moving the neighbour. Use a sequence of spans to change turn
direction. No global route layout, site clearance or World writes happen here.

Coordinates are local metres, +Y up, +Z forward at heading zero, +X right.
Bend and heading are degrees. Width blends cubically and transverse relief
fades at both open sockets. Independent outer toe heights accept 2–129
equidistant survey samples per non-zero shoulder. Sampling is at the emitted
course boundaries, not a claim to fit a terrain mesh between those points.

`steps: 0` follows the shared ramp grade. For N risers, N−1 spaces separate
level end aprons. Every `flight` rises an intermediate landing replaces one
space. The remaining horizontal run is fitted to equal treads and checked on
the inside stringer, not the centreline. Use 4–28 cm risers in either direction,
zero crown, ruts, wander and relief for steps. The inside ramp grade guard
is 60%, not an accessibility guarantee. Keep spans within 500 local metres;
whole-turn, folded, off-grid and over-budget requests fail explicitly.
This layer only plans sections, not runtime activation.

Run `npx vitest run tests/unit/assets/routes-pedestrian.test.ts` for 120
translated and rotated ramps/flights, pitched and incompatible seams,
independent ground, numeric validation and resource refusals.
