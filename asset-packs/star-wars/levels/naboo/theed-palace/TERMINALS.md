# Palace terminal door

[Theed Royal Palace](README.md) · [Builder](terminal.ts) · [Native Levels passage contracts](../../../../levels/plan/connection.ts)

A terminal is an independently built, **closed** static double door. It mounts on an unused square Levels mouth and presents the opposing port. It cannot be mistaken for a passage or route: the opaque door leaf planes, solid collider and visible seam meet the physical aperture at the same floor datum, and the thickness extends away from the passage. Other aperture profiles must first use a Levels adapter with a square terminal mouth.

![Actual Chromium frames for three LODs and two terminal aperture proportions](terminal-review.jpg)

Call `closeMouth(socket, id, lod, bronze, stone)` from `@scenurgy/star-wars-pack/levels/theed-palace`. Width and height come from the typed Levels socket, and the two finish colors are independently editable packed sRGB values. The width and height supported for this fitted closure are 2–9 m and 2.3–7 m, respectively. The result exposes optical surface ownership, static contact stock and a typed attachment in assembly space; it does not activate a door or change World state.

The default near/mid/far recipes emit 340, 216 and 104 triangles across six draws and keep the same 12 contact triangles. [Independent local tests](../../../../../tests/unit/theed-palace-terminal.test.ts) probe actual rendered surfaces and contact from both sides, test rotated and resized mouths, check replay and reject unsupported profiles.
