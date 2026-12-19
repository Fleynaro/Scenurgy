# Testing streets that do not face a road

An inner garden can have several paths and still have no paved route to the street.
In the metro case below, one short garden occupies only the middle of its station.
All its paths previously ran into a tiled strip that ended 6.29 m before the next
sidewalk. Conversely, many empty places are not public rights of way.

## What counts as an opening?

Use the civic land-use decision before furnishing the plot. Look only along the
same side of this one court, one original station away. The far side of the
neighbour must already have a surveyed, at-grade return and the near side must
already have its public passing strip right up to the boundary. The neighbour's
interior, gate and private use are immaterial: **the missing pavement ends at the
property line**.

The short section is 1.9 m deep like the passing strip. Keep the same finished
height at both ends and throughout the direct return. Recheck the four corners,
ground bearing, pinned features, streets, no-build polygons and water clearance;
keep the original site and decline the connection on failure. Never cross an
intervening garden, railway or missing address. Survey a whole candidate bank
before the page cut; only the owner of the new slot materialises geometry.

## Cut-back apartment fronts

In a dense modern Russian court, one occupied address may also pay for the
missing **1–8 m of its own station**. The strip spans just the clear 1.90 m
passing band; it neither widens the apron across the rest of the grass nor
cuts diagonally through a play area. A pedestrian repair is not a new street
frontage for the housing selector. The adjacent full-width through-walk must
already have an independent, level lateral return. Check both sheared tips
against the **same bank** of a retained native street (at least 1.40 m of
walk), its trimmed ends and service posts. Do not move a bench, building,
driveway, tree, garage or fence to manufacture an exit. This is not a car route.

[Native checks](../../../tests/integration/vector/russian-court-access.test.ts)
use the Seeded long avenue example. On seed 138, page (0,−1), the measured
5.043 m break is between an existing apartment and a play garden. Sample
five tracks through the repaired seam and on to the street, using the
native drive surface and obstacle envelopes at Near, Mid and Far.
Seed 152 has a different 6.380 m break on (−1,0). A missing receiving bank and
a 30 cm exclusion prevent the repair. These checks cover sampled ground
contact, not autonomous pedestrian navigation or vehicle routing.

## Independent review cases

Reproduce using the indicated example map, replacing the seed and fields below.
The audit uses 25 signed pages per map (X and Z both −2 through +2), counting
each admitted plot once at its centre. These are planning counts, not buildings,
GPU calls or claims about all possible seeds.

| Base map and edits | Admitted | What the plan and screen showed |
|---|---:|---|
| Hillside homes, 48017 | 194 | 175 surveyed grades and 19 reserved groves. Separate driveways and porch walks. Planted strips are still repetitive. The visible addresses are gentle grades, not a steep hillside test. |
| Mixed-use metro, 60343, density 1 | 212 | 22 public gardens including 11 inner courts. A 6.29 m infill walk reaches a parallel allée. Two other courts still lack a proven exit: the unsafe gap remains open. The grass looks too rectangular from above. |
| Snowbound neighbourhood, 71863, density 0.65, warmth 0.63, snow 0 | 172 | 14 public gardens. A 4.77 m section reaches the public walk **in front of** a fenced neighbour from a playground. The railings and the neighbouring entrance are not cut. Some residual ground behind the fence remains bare. |

The same 578 addresses kept their anchors. No disagreement between duplicate
observations of the edges or discovered use of a disabled address. The check
does not simulate every possible pedestrian route or game physics. The approach
is structural, not furniture. See the two regression fixtures and the 40 cm
zero-density island in `tests/integration/vector/court-walk.test.ts`.

## Cost and exclusions

At fixed X,Z = (0,0), (0,0), (−1,0) respectively, run real Near pages with
urbanDetail and snow independently set to 0 and 1, and density at 0, 1 and
the above review value (deduplicate 1). All 32 packets reported no generation
issues. At density 0 there were no automatic plots or new links. A drawn route
is still an authored feature. Both links survived all four detail/weather
settings for the reviewed density. Optional garden stock responded independently:
22 → 46 and 11 → 16 items. These observations were made in the integration
candidate; rerun after changing a shared provider or the example maps.

Peak CPU packet charges from the production packet meter were 16,767,162,
6,718,794 and 7,075,788 bytes in map order. **48017 has only 10,054 bytes of
headroom** under 16 MiB. This is a pre-existing residential stock risk, not a
court or extra path (zero links there). The normal 18-row `SCENURGY_URBAN_COST`
route did not expose this worst case. Neither count measures GPU memory or FPS.
