# Generalization checks for world generation

[Stage 1](../STAGE_1_WORLD_GENERATOR_PLAN.md) · [Goal-driven resolution](../GOAL_DRIVEN_GENERATION_PLAN.md) · [Implementation evidence](../STAGE_1_IMPLEMENTATION_STATUS.md)

## Why keep a separate challenge set?

Treat examples like training data for a neural network. A solver can overfit even with no learned weights. A switch on a preset, particular coordinates, a magic seed, a role label, an exact conjunction or a disguised lookup table can memorize every example. Passing all twenty once would still say little about a director's next request.

Define the property to observe first. Design the vocabulary and primitives with the development group. Keep the second group out of development fixtures and default inputs. Run it through the same public entry, compare measured properties, then change identities, positions, provider domains, styles and input order. Include a contradictory request and check that there is no partial publication. Once a challenge has influenced a design change it is a regression. Add a fresh independent combination for the next round.

## Development requests

Each line is a director intent. Names are for human review only. The [integration test](../../tests/integration/generation/site-composition.test.ts) expresses the requirements in typed data.

| # | Request | Observable property |
| --- | --- | --- |
| 1 | Give me a workplace and drinking water without naming a single object. | Functional roots expand into a work surface with a rest point and water source. |
| 2 | Place a shelter in the one remaining cell of a refuge. | The implementation fits that cell without shrinking a fixed building. |
| 3 | Put a meeting place on the west bank and a market on the east. Connect them. | Both centres stay pinned. The pedestrian route crosses the painted water. |
| 4 | I need a landing site in open country. | The platform has a nearby independent light. |
| 5 | Make a forest trail with an opening at its midpoint. | A bent course stays connected and the specified clearing has no vegetation. |
| 6 | Put a seven-storey lookout north of a well. | Floor count and minimum northward displacement both hold. |
| 7 | Make the workshop equipment futuristic in a traditional settlement. | The local finish survives without recolouring its neighbours. |
| 8 | Put a covered shelter and a work area in separate parcels. | Rotated footprints stay inside their respective boundaries. |
| 9 | Place a mooring on an exact stretch of painted water. | The vessel uses wet support at the specified coordinate. |
| 10 | Keep a sleeping area away from trade and close to storage. | Minimum and maximum distances hold simultaneously. |
| 11 | Link three public stops around a protected plot. | Every graph edge has a path. No road crosses the exclusion. |
| 12 | Give me a high, rocky ridge and a low meadow at a different sampling resolution. | Coarse facts cover their full extent on the fine grid. |
| 13 | Use the same lamp for two nearby stalls. | Exactly one shared support is bound to two service edges. |
| 14 | Fit a shelter into a triangular reserve. | All occupied cell centres fall inside the polygon. |

## Independent recombinations

| # | Request | Observable property |
| --- | --- | --- |
| 15 | Place an exploration entrance near a supply depot in wooded hills with a natural lake. | A lake, an entrance and nearby storage coexist. |
| 16 | Arrange a waterside beacon, a mooring and an inland rest point in that order from west to east. | Two ordered inequalities and one water pin survive. |
| 17 | Set up a reading area with uniform finishes on every seat serving its work surface. | A local rule reaches the inferred rest point through its typed relation. |
| 18 | Put two connected shelters on either side of a winding river with one tall modern structure. | At least one crossing, the height limit and an isolated style change all hold. |
| 19 | Build a compact shaded rest garden next to a protected rectangle, keeping a strip free of trees. | The shade and seat respect the reserve and the painted strip stays clear. |
| 20 | Set up a small expedition camp with shelter, a sleeping place, a work area and a light near a cave. | Independent goals, inferred seating, an exact entrance and a distance bound coexist. |

These probes concern the bounded construction interfaces in the installed pack. Do not count them as sign-off for the ten release worlds, the natural-language provider, streaming, physics, destruction or device measurements. Track unmet requirements in the [release checklist](../STAGE_1_RELEASE_CHECKLIST.md).

## A subsequent independent challenge

After the initial twenty, [125 further combinations](../../tests/integration/generation/site-variants.test.ts) cross five primary requirements, five secondary requirements and five landscape conditions. Role names, insertion order, terrain, placement and fractional sampling vary. The oracle checks the recovered owner and its indexed vertices, support edges, route continuity, dry bridge bearings and exact paint. Ten conflicting controls require an unchanged journal. Keep this suite as regression data for future versions. A new evaluation should vary the mechanism and conditions again.

The [service audit](../../tests/integration/generation/site-composition.test.ts) also compares a gathering request with a shelter narrowed by a required gathering use. Both must bind one gathering place and a serving seat. An additional scope goal can reuse that named gathering use. Removing the use removes the derived seating. A rock cannot satisfy a work surface's seated-use assignment. This exposed a missed rule when type refinement happened after closure. The repair indexes all admitted hard unary uses before any matching or slot reuse. Provider eligibility is still checked separately.

## Independent director exercise

Three separate authors received the sketch vocabulary and no examples or implementation source. They described and encoded twenty additional intents before running the engine. These are structured inputs, so this exercise measures the generator independently from natural-language interpretation. At [9ab7e37](https://github.com/Fleynaro/Scenurgy/commit/9ab7e37a6d12115814f6bdb17e1349ecee131b0b), all seventeen expected positive inputs published and reopened with their pinned coordinates, cover, service bindings, directional constraints and requested route components. The check also built both detail levels. Three intentional contradictions produced no writes.

The two direction cycles initially ran out of work and a dry floating support ran out of alternatives. The new [necessary bounds pass](../../asset-packs/settlement/site/domains.ts) rules out all three assignments before terrain synthesis. The submitted goals, coordinates and provider choices are absent from production code. [Permanent tests](../../tests/integration/generation/site-composition.test.ts) vary chain order and axis, mix a proximity limit into the chain, change the pinned medium and interrupt propagation. These are now known regression families. Use a new challenge for a future assessment.
