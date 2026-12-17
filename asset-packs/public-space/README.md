# Public Space

[Asset packs](../README.md) · [Requirements](AGENTS.md) · [Workshop](workshop/README.md) · [Public API](index.ts) · [Models](gallery.ts) · [Fixture matrix](../../tests/integration/assets/public-space.test.ts)

Twelve independent civic landmarks, play structures, court fixtures and amusement components. The [observation wheel](observation-wheel/README.md) and [ticket landing](ride-entry/README.md) share a boarding datum and independent [motion checks](../../tests/integration/assets/public-space-rides.test.ts). The [carousel pavilion](carousel/README.md) couples a revolving floor to alternating vertical saddle strokes. Each invocation returns one measured object. The [Models checks](../../tests/integration/assets/public-space-interactions.test.ts) exercise post-build clock hands, individual swing seats, a coupled fountain distributor and actual powered inlays. These local controls never alter the static Site editions. A swing with multiple seats shares one beam; a goal includes its own return and cords. There is no park, plaza, street or court layout, automatic scatter, character animation or internal placement solver here. Streetscape still owns shelters, seats and curb furniture; Routes owns connections and paths.

| Builder                                      | Controls excluding LOD | Editable presets | Default near / mid / far triangles |
| -------------------------------------------- | ---------------------: | ---------------: | ---------------------------------: |
| [Tiered fountain](fountain/README.md)        |                     27 |                4 |                11328 / 7408 / 4272 |
| [Plinth and spire](memorial/README.md)       |                     27 |                4 |                    752 / 416 / 176 |
| [Figurative monument](statue/README.md) | 20 | 4 | 4656 / 2832 / 880 |
| [Open pergola](pergola/README.md)            |                     23 |                4 |                 5616 / 3744 / 1424 |
| [Street clock](street-clock/README.md)       |                     25 |                4 |                 8000 / 2240 / 1080 |
| [Suspended swing](swing/README.md)           |                     23 |                4 |                  1984 / 1320 / 712 |
| [Climbing frame](climbing-frame/README.md)   |                     20 |                4 |                12864 / 8040 / 3624 |
| [Sports goal](sports-goal/README.md)         |                     23 |                4 |                  5280 / 2248 / 456 |
| [Basketball hoop](basketball-hoop/README.md) |                     28 |                4 |                  5584 / 3776 / 464 |
| [Observation wheel](observation-wheel/README.md) | 23 | 4 | 36896 / 19456 / 7136 |
| [Ticket landing](ride-entry/README.md) | 23 | 4 | 6912 / 2928 / 944 |
| [Pavilion carousel](carousel/README.md) | 28 | 4 | 36032 / 21040 / 7656 |

The [sandpit](sandpit/README.md) and [play slide](slide/README.md) add two family-play options without allocating a new park or changing neighbouring road access.

## Using and checking the pack

Install `publicSpace.current` from `@scenurgy/public-space-pack` for schema 1, edition 1.4.0 (retained 1.0.0 keeps its initial eight operations; 1.1.0 retains all nine including the statue; 1.2.0 keeps the wheel and admission landing; 1.3.0 retains all twelve including the carousel). The editor auto-discovers `gallery.ts`. Each card calls the same provider as the linked operation, not a preview-only approximation. Choose **Public Space** in Models. See individual leaf notes for available native captures.

Run `npm exec vitest run tests/integration/assets/public-space.test.ts` from the root. The focused matrix covers all fixture presets at three requested levels, held-out combinations, opposite alternating limits, invalid controls, replay tampering, low leases, cancellation, deterministic geometry, aperture picks and structural seating. The default visual review uses near perspective, front, rear, both sides, and matching mid/far perspective. Captures used local Chromium software rendering. These checks do not establish device frame budgets, contact safety, live play, NPC perception, collision engine cooking or World publication.

## Use in a generated world

The [Vector World asset catalog](../generation/resolver/README.md) adapts independent
native fixtures by class. Builders own real geometry, fit controls and LOD. The caller
supplies available space and verifies the placement; a Models preset does not select a
world layout or grant physical support.

## Models: geometry quality

Choose **Near** and change **Geometry quality**, independently of the material setting.
Eco cuts lighter sections without removing the Near inventory. Standard keeps the native
profile. High and Ultra turn the inside and outside lips of bored stock, ease timber and
metal ends and sweep continuous strands along the solved stations. Ultra rounds the
return with additional tangent rings and samples the jet arc between knots. The ring
opening, net anchors, swing pivots, nozzle addresses and basin fill are not detail knobs.
Under tight curvature a stream may narrow to avoid folding over itself at the crest.

This uses the same prepared stock, range owners and finish batches, not a second
fixture model. A Models-only Near reservation allows at most 50,000 triangles and
3,000,000 bytes of geometry. An over-budget choice falls back **as a whole** to
High or Standard, shown under Geometry (budget limit). Mid and Far use native distance
profiles regardless of the preference. Site construction, physical evidence and
installed recipe ceilings do not use the inspection reservation.

Default Near profiles measured through [Models discovery and mechanism partition](../../tests/integration/assets/public-space-detail.test.ts).
Counts exclude presentation scenery. Batches are geometry batches, not a GPU performance estimate.

| Fixture | Triangles, Eco / Standard / High / Ultra | Mesh bytes, same order | Batches |
| --- | ---: | ---: | ---: |
| Tiered fountain | 8048 / 11328 / 16400 / 40368 | 252432 / 350832 / 342480 / 793104 | 5 |
| Plinth and spire | 512 / 752 / 1920 / 4992 | 21168 / 30864 / 36912 / 92976 | 3 |
| Figurative monument | 3008 / 4656 / 11664 / 30688 | 99072 / 151392 / 213600 / 556224 | 3 |
| Open pergola | 3744 / 5616 / 14976 / 40128 | 162864 / 241488 / 275184 / 727920 | 3 |
| Street clock | 5312 / 8000 / 13568 / 28208 | 213504 / 317952 / 342912 / 652512 | 7 |
| Suspended swing | 1320 / 1984 / 4544 / 10912 | 47712 / 70704 / 92592 / 210288 | 6 |
| Climbing frame | 8040 / 12864 / 20960 / 36288 | 250848 / 395568 / 521328 / 850992 | 3 |
| Sports goal | 3808 / 5280 / 6728 / 10008 | 121248 / 165408 / 161616 / 232752 | 4 |
| Basketball hoop | 4064 / 5584 / 7696 / 13936 | 133248 / 180960 / 170016 / 291936 | 6 |

![Tiered fountain rims and jets in Standard and Ultra Geometry, same Babylon camera](geometry-quality.jpg)
