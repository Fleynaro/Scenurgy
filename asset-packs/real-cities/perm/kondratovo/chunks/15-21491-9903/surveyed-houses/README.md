# Southeast Kondratovo: four separately surveyed residences

This tranche demonstrates street-by-street work from the eastern source inventory. No object appears outside the registered red outline: an exact polygon/outline intersection gives 100% for each of these four selected source groups, including the three that fall in the outline's 13 m uncertainty band. Nearby red group 105861557 is intentionally left as source data because only about 55% lies inside the nominal rectangle.

| Alias | Source group | Observed distinction |
| --- | --- | --- |
| №1 | 105867642 | Long muted clay-red shell with wide white glazed balcony groups |
| №3А | 105898418 | Pale panel block, narrow dark brown balcony bays on the side and larger white bays from the yard |
| №6 | 105904287 | Long gray-beige slab, ordinary windows mixed with narrow pale bays |
| №5 | 105875239 | Peach panel field and light projecting enclosed balconies around a bent footprint |

Each Typescript entry owns the independent address plan and visible facade rhythm. It uses the common `surveyedHouse` exporter/construction primitives but has no mutable shared owner data. Roofs stay at their recorded nominal 15 m tops: the photos establish roof type and five facade levels more reliably than absolute height. Unobserved returns are declared approximate, not photogrammetry. The separate MapToGame evidence uses several geographically distinct locally saved camera stations per residence. No photo pixels, cars or people are built.

The data is produced by the `export-reviewed-residences.mjs` codec from the verified registered area manifest and the explicit groups in this table. Source point order and parts are checked; split wall boundaries join only at integer tile seams. For №5 only, the western export has a polygon closing on the archive clipping rim with no physical-wall metadata: the adapter removes that one cut edge after checking its two integer endpoints against the eastern fragment. All real exterior vertices remain. The lower architecture respects source-anchored residential entries that can be unambiguously associated. At Far, precise contours and window bands remain, whilst frames and depth details simplify independently from the texture tier.

Run `npx vitest run tests/unit/real-city-east-housing.test.ts`. The built-in native Models card model keys come from each JSON, and the district lane independently replaces only these resolved source IDs.
