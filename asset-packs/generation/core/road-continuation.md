# Explicit road continuation into a through collector

A selected, usable surface road can connect to the interior of a signed
collector when the existing receiving-end or town connection cannot
fit. The endpoint of the extension lies on the receiver's actual
chord. No written coordinate or existing road section is replaced.
The new link must reserve both shoulders, exit the source in its signed
direction, meet the collector at a sensible angle, and leave room on
both of its real branches before the next physical join.

The native graph must contain a T at that exact coordinate and carry
the same receiving road outward on both sides. A point inside a
polygon, overlapping pavement, or only one direction is not evidence of a
connection. Water, rail, preserved plots, required placements and unsuitable
or dead-end local receivers do not receive a connection. An unselected
road receives no continuation from this rule.

Regression drawings cover an orthogonal Russian collector and an oblique
American collector, with reverse page requests and physical pavement checks.
The rule does not extend or close an intentional neighbourhood cul-de-sac.

### A country link between two editor towns

Two compact modern settlements can sit on independently built street networks
without either having a drawn road, seeded connection or accepted outlet.
As a fallback, each looks for its nearest unserved compact neighbour among
the four closest eligible outlines. A pair must pick each other, keep a
real rural gap, and meet existing road bodies directly at original street
stations. Trimmed shoulder tips are not ports, and no separate access road
is stitched beyond either end. A fallback cannot remove a pre-existing town
street arm. It
does not introduce city-to-city motorways or connect every city to all its
neighbours. The two admitted town envelopes allow public approaches only;
protected lots, tracks, slopes and water still constrain the fit.
Previously admitted country links and individual approaches keep priority.
The optional two-lane course is unowned by the viewport, receives one
canonical ID, and is not written back into the saved drawing.

Regression: `editor-paired-town-outlets.test.ts` exercises seeds 149 and
120 through native streamed pavement, including mixed Russian/American
contexts, both receiving junctions, both directions of tyre contact and
reversed feature/owner order. Drawing a serving road, reserving a corridor,
adding a lake, or setting one town's density to zero prevents the extra road.

### When both towns already have an internal collector

An internal drawn street is not an existing exit. Two mutually nearest
compact towns can receive a separate country road when each has exactly
one signed public collector that is entirely internal, at least 9.60 m
wide and at least 72 m long. Verify the full swept margin within each
town; a chord across a concave boundary is not internal. This is an
addition between the old networks, never an extension of the user's
polyline. Authored continuations, actual exits and established or seeded
connections take precedence. Do not pair an unmatched town (one drawn
collector and one roadless city) or infer a route through protected land.

[Outlet selection](authored-town-exits.ts) retains the original
roadless pairing order and searches bounded native mouths for this
separate case. After the existing direct-contact test proves the
trimmed aperture and preserves the original arms, [the port
survey](road-ports.ts) starts at their actual wearing sockets. It
follows the surviving local motor graph and must reach an installed
segment of the named signed collector on **each** side. It cannot use
the proposed country road as a shortcut or accept an unrelated private
cul-de-sac that happens to meet the town outline.

[Exact owner regressions](../../../tests/integration/vector/editor-collector-town-outlets.test.ts)
exercise two separately sketched cases (both Russian, then a mixed
Russian/American pair), both collectors and tyre contact across the
country road. They preserve the signed drawing, reject a disconnected
local mouth, and test an authored external route and an unmatched
town. The existing roadless cases and reserve vetoes are unchanged.
