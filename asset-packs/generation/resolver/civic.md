# Entrances, public buildings and workshops

A museum should occupy a plausible site and look different from the office beside it. A café can rent the street floor of a hotel without turning all the rooms upstairs into cafés. These are two different decisions. The planner selects a use for a plot; the resolver and the existing [commercial](../../buildings/commercial/README.md), [apartment](../../buildings/apartments/README.md) and [industrial](../../buildings/industrial/README.md) builders implement it. No placement depends on a gallery preset number.

## Walking a commercial street

[Frontage selection](../urban/civic.ts) considers substantial, accessible, urban plots only: at least 25 × 24 m, urbanity ≥ 0.8, density > 0.5 and centre score ≥ 0.22. Private courts, villages, exposed frontages and medieval districts keep their existing programme. A terminal shop is possible only where the shared street rule already expects trade. A public hall needs a collector. A stable choice of one block, bank and frontage station per two-block stretch limits repetition; failure to fit does not transfer a landmark across a page boundary. This is a ceiling, not a required count.

[Use and form](civic.ts) are independent of the observer, page request order and LOD. A taller retail address stays an office over a shop instead of becoming a 25-storey market. A theatre avoids roof glass above the stage; a reading room can have deep sunshades. Width, depth and service access constrain the choice of workshop, warehouse, utility or laboratory. A station or shipyard needs transport connections, so neither is inferred from a large lot alone. [Explicit pins](buildings.ts) take precedence over defaults, including zero. Actual mesh fit is still required.

The entrance owns the name, pulls and canopy. [Ground-floor use](../../buildings/courses.ts) selects a dining or counter display in unmodelled street windows. A restaurant gets tables and chairs instead of clothing rails; the storeys above keep their own use. This is a depth effect, not a walkable room. It must not replace a real modelled interior. At the horizon, the regular facade course stands in for the building; the sign and doors are native features, not part of this proxy.

## Reference decisions

- [Kimbell Art Museum, Kahn Building](https://kimbellart.org/art-architecture/architecture/kahn-building): a daylit vault and sheltered approach read as a public hall even without a sign. Reserve depth for the portico instead of pushing it past the kerb.
- [The Broad, Veil](https://www.thebroad.org/tour-stops/veil): combine deep, changing apertures with a legible entrance. Our [folded reveals](../../buildings/commercial/facade/veil.ts) use the upper glazing grid, not a separate collision shell.
- [Historic England, Worcester Cross weaving sheds](https://historicengland.org.uk/listing/the-list/list-entry/1457827): roof lighting and brickwork distinguish production space from an enclosed goods shed. The resolver favours sawtooth or monitor roofs for workshops and fabrication halls.
- [NYC Small Business Services, Storefront Improvement](https://www.nyc.gov/site/sbs/neighborhoods/storefront-improvement.page): keep a continuous shopfront with a door, display, lettering and shade, rather than floating graphics on an unrelated upper wall.

## Controlled comparison

This compares the civic and entrance changes in isolation against the pre-change planner. It is not a distribution guarantee for later changes to zoning, relief or site admission. Use the [example maps](../../../apps/client/generation/examples.ts) and request native LOD 2 with `openVectorGeneration(map).page({page:{x,z},lod:2})`. Count only admitted instances whose provider starts with `buildings.`, not distant silhouettes. Inspect `params.purpose`, `groundUse`, `roof` and `gateSystem`; count each address with a `letter` part once. The closely related [tests](../../../tests/unit/vector-civic.test.ts) also exercise mesh-level entrance and use distinctions.

- Metropolis 321, unchanged; then the same boundary with two replacement contexts: seed 78463, modern, warmth 0.82, cost 0.39, density 0.47; and seed 6307, modern, warmth 0.22, gothic 0.57, cost 0.83, density 0.81. Each uses x and z from −4 to 3 inclusive.
- Opposite banks 167, x from −2 to 2 and z from −1 to 1 inclusive. Total: 207 pages per pass, zero reported page issues in either pass.

| Measure | Before | Civic and entrance changes |
|---|---:|---:|
| Native buildings | 1,111 | 1,111 |
| Houses / apartments | 331 / 520 | 331 / 499 |
| Commercial addresses / different host uses | 204 / 4 | 225 / 11 |
| Museums / libraries / theatres / exhibition halls | 0 / 0 / 0 / 0 | 5 / 2 / 1 / 1 |
| Industrial addresses / different host uses | 56 / 1 | 56 / 7 |
| Commercial / residential addresses with lettering at native Far | 0 / 0 | 98 / 33 |
| Building triangles summed over occurrences | 5,682,772 | 5,618,744 |

A permit to use more forms does not imply equal probabilities. The gallery contained 13 commercial and 16 industrial uses, but the original sample had only offices, civic buildings, hotels, labs and a single factory recipe. After the change, the nine cultural buildings used three pediments, two vaults, two domes and two folded screens. The 56 industrial sites included 30 roller, 18 sectional and eight folding gate settings. An early version lost eight sites to projecting gate guards; reserving an extra metre of depth retained all 56 without relaxing physical fit. The warm, low-density trial received no collector landmarks.

The aggregate triangle count includes the change of use on some plots. It is not a frame-time benchmark. The commercial subtotal alone increased from 829,092 to 923,794 triangles across all occurrences. Apartments still used three of the ten gallery footprints. A narrow lot does not become a courtyard or tower group just to increase variety.

## Visual check

The [street sheet](../../buildings/commercial/civic-street.jpg) was rendered with integrated site changes, not isolated geometry from the table. It shows Metropolis 321 in the Babylon viewer, Chromium WebGL2, HD materials and native Far geometry. The street captures keep buildings and vegetation within a 66 m local sample and retain the page roads and paving. They do not test draw distance. Each image is a full 960 × 540 frame.

- Restaurant: near (−98, −153) m. Use pages (−1, −2) and (−1, −1). With positive z towards the street and local yaw −1.88 radians, look from (−7, 1.86, 23) to (1, 2.72, 13) m above the terrain datum with 0.84 rad vertical field of view. At 14:00 compare the previously blank plate, flat door and bed display with the new diner. Repeat at 23:00. The neighbouring panes can be dark even in the same tenancy; the renderer varies occupancy by window rather than simulating opening hours.
- Museum: near (359.363, 133.282) m. Load pages x = 2, 3 and z = 0, 1. At 14:00 use local yaw 1.319103 radians and look from (−5, 2.5, 32) to (0, 6.25, 13) m with 0.95 rad field of view. Check that the creases surround clear apertures and leave the lower lobby free.

## Adjacent office plates

A block can share one wall supplier without sharing one window schedule. On an
inferred modern office with a measured street frontage, [officeGrid](office.ts)
uses the height-to-frontage ratio to space the piers, and working depth relative
to floor height to bias the glazed area. The supplier still caps the number of
bays. There is no address noise. A pinned builder or extra authored parameter
keeps the original controls. Shops and reception remain on the street floor.
The [course check](../../../tests/integration/vector/facade-courses.test.ts)
compares real upper glass with the quantised horizon profile, including the case
where one ribbon spans several pitches.

In a controlled comparison, use the [city examples](../../../apps/client/generation/urban-examples.ts)
with just the seed replaced. Request pages at native Near (0) and Far (2).
Read the width in [courses](../urban/courses.ts), not the number of glass meshes:

| City / seed | Pages (x, z) | Office centres in metres (x, z) | Upper bays before → after |
|---|---|---|---|
| Mixed-use metro 8731 | (−1, 1) | (−48, 182), (−16, 182) | 8/8 → 7/8 |
| Freeway and construction corridor 26483 | (−1, −2) | (−61, −185), (−50, −152) | 9/9 → 7/8 |
| Market tram ring 92057 | (1, 0), (1, 1) | (178, 110), (196, 140) | 11/11 → 8/8 |
| Mixed-use metro 14507 | (−1, −2) | (−64, −198), (−21, −219) | 5/5 → 5/5 |

The last two seeds were held out. The 30 × 29 m neighbours at the tram ring
still share a regular upper course, but have different street uses; the last
pair retains five bays with different proportions. In a separate planning
check on those two seeds (x and z from −2 to 2), the first host option on
each owned frontage yielded 85 offices among 333 candidate buildings. Of 79
office pairs less than 75 m apart, six previously shared the same bay count,
packed upper course and floor height; one still did. This counts options,
not admissions. On the five complete pages above, all 43 building addresses
were retained; only office rhythm and glazing controls changed. Maximum
packet sizes were 11,031,658 bytes Near and 6,421,926 Far, with no increase
in any sampled packet. The skyline keeps its original triangles. These are
sample measurements, not a frame-rate or citywide uniqueness guarantee.
