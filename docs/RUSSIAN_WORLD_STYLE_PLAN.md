# Modern Russian regional generation

Target: `feature/russia-world-style`, starting from the integrated modern and
medieval generator, `main` at `eb98df1`. Generate plausible fictional districts,
not a replica of a particular city, a heritage reconstruction, or a road-design
compliance tool. Buildings and ordinary street life share the existing vector
world; don't fork the road solver or import a second generator.

## Authoring contract

| Local field | Meaning |
| --- | --- |
| `region` | Omit to inherit, `american` to explicitly restore original modern stock, `russia` to request Russian modern stock. Other regions can be added through a new policy and catalogue registration. |
| `cost` | Existing independent 0–1 affluence influence. Zero is valid. This biases stock and finish, not a hard distinction between historical value and housing cost. |
| `centrality` | If omitted, use the planner's parcel score against its district structure. An authored 0 means outskirts; 1 means centre. It does not independently change density or relocate the city. |
| `winter` | Seasonal leaf-off intensity, regardless of warmth or snow; an explicit 0 restores foliage where inherited winter was stronger. |
| `snow` / `warmth` | Existing independent cover and climate controls. Winter examples set both ground cover and season; a temperate snow-free dormant season is also valid. |
| `roadWear` / `wetness` | Independent 0–1 axes for maintenance and local moisture. The same region can have dry damaged roads, wet maintained roads, and puddles only on suitable depressions with wetness. A zero-valued local scope cancels the matching inherited setting. |
| `riverfront` | Author a positive local strip over a suitable fresh-water bank; not a mode for every bank. |
| `parkPaths` | Set a positive value on a designated field to allow short walks between nearby public sidewalks. A local zero vetoes inherited permission. Bare or farmed land keeps its original use. |
| `overheadUtilities` | Bias eligible signed local spans, independently of the tram lines. Zero suppresses them. |
| `industry` | Local industrial land-use strength for the surveyed compound stage, not a direct choice of factory or required presence. |

Continue using the current world → area → nested area and priority rules for
contextual overrides. Unequal values at the same effective priority and
specificity must use the existing conflict reporting, not the drawing order.
Russia's stock policy must never replace an explicitly authored provider.
No automatically selected Russian stock inside medieval or sci-fi contexts.
Without regional/seasonal overrides, the original fixtures and packets stay
unchanged; this also protects the authored medieval scenarios.

## Delivery gates

1. **Context/GUI:** global and local editor controls, round-trip saved mixed
   map, explicit zero and inherited values, conflicting/unknown controls fail
   rather than becoming a guessed region. Existing defaults remain.
2. **Blocks:** prove ordinary repeatable sections, a continuous inhabited
   corner when its true builder supports it, and composed L/U courts only
   where a legal shared parcel and a clear approach exist. A site that cannot
   fit the building gets alternate stock, not a shrunken door or an
   overlapping courtyard. Centre selection distinguishes historical stock and
   civic functions from a ubiquitous skyline; outer housing varies by age,
   section arrangement, colour, repair and frontage. Vary a stable address
   seed, not the load order, observer or LOD. No traffic, NPCs or animals.
3. **Street read:** select road furniture in a contextual step after
   connectivity, frontage and crossings have been established. Reuse shared
   sign, signal and pole builders with regional parameters rather than copy
   the route logic. Keep distinct nearby district choices and the same sign
   roles and approach side at seams. Place yard benches and play areas off the
   clear paths that connect actual door steps to the shared courtyard lane.
   Keep damage and moisture separate and do not represent surface decoration
   as physical vehicle damage. This is game stock, not a traffic simulation.
4. **Winter:** keep structural tree positions and published identities across
   seasons. At full winter remove deciduous leaf geometry, not the tree.
   Conifers retain foliage. Check off-axis Far and Horizon and a street-level
   and aerial read; empty snow cover still need not imply summer foliage.
5. **Editor and signed proof:** at minimum a Russian city without a manual
   centre, the same area in winter, and a mixed city with a rich local
   override nested in a poorer Russian area and an American district.
   Verify real native/distant ownership and the packet limits at more than one
   seed. Inspect grouped courts, a centre and the seam, and compare against
   an unchanged original scenario. Files or manual review must say what
   couldn't be reproduced; an isolated builder render is not a city proof.

## Appearance references

The supplied images separate low and mid-rise panel backgrounds, green
multi-wing courts, detached historic street fronts and cold-weather boulevards.
Use them for geometry vocabulary, not as textures or measured plans. For a
separate planning cross-check, the [Moscow Architectural Council housing
criteria](https://archsovet.msk.ru/image/uploads/file/press/material_for_archsovet_5_kriteriev.pdf)
illustrate the importance of configurable corner sections and both street and
courtyard entries. The [Moscow Transport Portal](https://transport.mos.ru/mostrans/all_news/123720)
illustrates modern signal types, and the [Danilovsky Val street
survey](https://www.mos.ru/upload/documents/files/169/AKT_GIKE_Danilovskii_val_2709pdf09.pdf#page=141)
is a useful example of historical frontage and contemporary transport with
winter street conditions. These are reference settings, not a claim that
all Russian cities match one skyline, season or visual era.
