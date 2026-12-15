# Period exterior practicals

[Indoor props](../../README.md) · [Asset rules](../../../AGENTS.md) · [Settlement review](../../../../docs/MEDIEVAL_SETTLEMENTS_HANDOFF.md)

A small reusable case for a glowing wick and a separately supported charcoal bowl. The
[existing weather case](../lantern/housing.ts), millimetre Workshop and light-rig SDK supply
the original glazing, rain cap, part records and three LODs. The new wall mount and oil
reservoir replace the carry handle and generic bright core. The brazier is a low hollow bowl
with a separate ash bed, raised rim, stand and splayed feet. Nothing here simulates an actual
combustion process or prescribes real-world installation distances.

Reference cues: the [London Museum’s medieval lantern](https://www.londonmuseum.org.uk/collections/v/object-30367/toy-lantern/)
is a miniature, not evidence for universal full-scale window material. The
[Courtauld’s review of medieval lighting](https://courtauld.ac.uk/research/research-resources/publications/courtauld-books-online/parish-church/the-parish-church-illuminated/)
discusses surviving copper-alloy lanterns and the variety of oil and wax lighting.
The [Met’s medieval oil lamp](https://www.metmuseum.org/art/collection/search/445630)
informs the separate reservoir/wick; its [13th-century Spanish brazier](https://www.metmuseum.org/art/collection/search/471307)
informs the low metal container on legs. These are fictional stock families, not museum
replicas or a single universal lighting recipe for every culture or century.

![Night in the stock proof scene](oil-night.jpg)
![A separate case, flame and plate from the wall-side camera](lantern-seat.jpg)

## Commission and fit

[Vector adapter](../../../generation/resolver/period-lights.ts) offers only
`indoor-props.period-light`; exact classes `wall-oil-lantern` and `sheltered-brazier`
require medieval era. Even a high inherited sci-fi value cannot select a cold bulb.
Install the offers explicitly; this stock change does not register a placement rule.

| Dials | Meaning |
| --- | --- |
| `width`, `depth`, `height` | Lantern case mm: 120–236, 106–215, 165–342; independent. |
| `post`, `roof`, `crossbars`, `ventCount` | Case bars 7–15 mm; rain cap 44–112 mm; 0–3 horizontal rails and 4–11 cap relief marks. |
| `arm`, `plateWidth`, `plateHeight`, `strap` | Rear case clearance from seat 45–124 mm; plate 85–162 × 185–317 mm; arm stock 12–24 mm. |
| `mountHeight`, `flame` | Plate centre 2300–3460 mm from grade; isolated flame 19–58 mm. |
| `radius`, `stand`, `bowl`, `rim` | Brazier mm: radius 162–337, height of supports 117–294, height of bowl 112–187, rim thickness 12–27. |
| `legs`, `vents` | Brazier legs 3 or 4; relief fasteners 0–9. |
| `heat`, `brightness`, `lightMode` | Warm tint fraction and relative output 0–1 in 0.01 increments. `auto` follows darkness, `on` is a deliberate override, `off` overrides any brightness. |
| `paint`, `polish`, `wear`, `metallic` | Independent compatible stock finish controls. PBR roughness and local wear do not paint highlights on neighbouring objects; metal still remains metal. |

[Profile](profile.ts) and [stock](stock.ts) own all validation and start values. `size`
must remain 1; edit dimensions instead so the datum and outlines remain meaningful.
The adapter transforms its exact physical grade using metres. The mount is normal
`+Z` outwards from the wall, with a complete rectangular rear bearing at Z=0. The
parent must supply a solid planar, sufficiently large wall, clear of reveals and conflicting
hardware. `periodStock(...).seat` gives the exact centre, half extents and measured
conservative maximum occupied depth. The same data travel in scalar params with
`bearingX/Y/Z`, `plateHalfWidth`, `plateHalfHeight`, and `mountReach`. This is not
a World attachment transaction or a proof of a parent building's load capacity.
The independent bowl has a footprint; keep it outside the dominant pedestrian route.

## Stable light metadata and scene boundary

`periodLightPoint(instance.params)` checks the optical centre in local metres, range,
nominal artistic intensity rating, emitted colour, rated emission, declared mode, brightness,
and the exact luminous leaf owner. A host must transform the XZ point with instance yaw and
add instance position, just as for the geometry. Use `periodLightPower(mode,darkness,brightness)`
to compute a continuous dimming fraction and apply it once to the rated material emission
and the host's live light. Auto starts with dormant source geometry (zero opacity and
emission); explicit On can be bright even by day. Off and zero brightness omit the effect
without touching the ash bed, permanent glass or any anchor. Lit materials are
not lightmaps; no emissive mask is painted on the ground or wall.

The native inspection article binds the same lens owners to a real SDK light control,
including standby activation, and turns off only the flame or coals. No new UI registry,
light-pool or game fire simulation is included here. A world host can reuse a tightly
bounded local light pool; distant heads need not own real lights. The fixture angle does
not certify a light's shading reach into a real street.

Near bolts, bevels and small char features are progressively removed, not replaced by
flat flame cards. The flat mount plane, transparent sides and principal silhouettes survive
all three tiers; measured object maxima from 216 provider requests: wall 2,188 → 852 → 508
triangles; brazier 3,952 → 1,488 → 700. Near typed stream maxima 82,824 and 115,344 bytes
respectively, 6 and 5 draws. These are stock budgets, not benchmarks for the editor or a phone.

Run `npx vitest run tests/unit/vector-period-lights.test.ts` for the indexed mounting,
exact emitter ownership, continuous twilight, extinguished state and LOD checks. A native
stock comparison also hashes the complete original lantern model, including raw buffers,
for its 3 presets at all 3 LODs. All nine before/after hashes match.

The proof images are local Babylon HD renders, 1280 × 720. The test composes a
lantern on the measured wall plane and a brazier beside a shelled stone house;
a separate object pin cannot share the building's reserved frontage. The proof
harness applies the public daytime/twilight metadata to the host's existing
two practical slots. It does not certify a newly registered city placement or
a shipped runtime integration by itself. At the identical camera between 13:00
and 23:00 the metal and stone retain the same stock. A control image at 23:00
with zero power isolates actual warm light from the sky and ambient rig.

The review positions are: house (63, 5, 51), outward-facing mount (62.32, 5, 55.38),
and brazier (65.75, 5, 57.05). The 2.48 m bearing height is relative to grade. Shot
from (63.45, 6.92, 60.43) towards (63.86, 6.47, 55.76), vertical FOV 0.89 rad.
The final bracket detail uses the lens-facing and wall-side geometry in the same pose.
