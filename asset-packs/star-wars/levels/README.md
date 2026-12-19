# Star Wars level modules

[Star Wars pack](../README.md) · [Levels pack](../../levels/README.md) · [Theed and Invisible Hand: 52 HD views](review/README.md)

## [Naboo](naboo/README.md)

The [Theed Palace Power Core](naboo/theed-palace/power-core/README.md) owns its wall shell, openings, light shafts and composition. Its suspended decks are supplied by the independent [walkway](walkway/README.md) builder rather than welded into the hall shell. To reuse the deck vocabulary, call the walkway builder directly or open its own Models card. The [console](../props/console/README.md) is a separate provider in Props.

The hall's corridor fixture uses the normal Levels passage compiler and its native socket frame. It does not draw a decorative hall wall across the opening, move the corridor after construction, or require a World event. The complete preview is not a ready-made persistent World.

- [Theed Palace Power Core](../../../apps/client/gallery/README.md#star-wars-architectural-modules)
- Models links: `/models.html?model=star-wars%2Ftheed-power-core` and `/models.html?model=star-wars%2Fwalkway`

### Theed Palace hangar

The [Theed Palace hangar](naboo/theed-palace/hangar/README.md) uses a vault bay, docking alcove, service deck and boarding stair, all available as their own editable Models cards. The [Royal Starship](../spacecraft/ships/naboo-royal-starship/README.md) and the [N-1](../spacecraft/ships/naboo-n1-starfighter/README.md) are separate spacecraft providers. The architectural shell does not depend on a particular fleet preset. The pedestrian opening uses a native Levels adapter; the much larger flight aperture is an independent interface.

### Theed Royal Palace

[Theed Royal Palace](naboo/theed-palace/README.md) links the hangar, Core and four palace interiors by real Levels passages. Use the complete preview to inspect the routes or edit the room graph. Unused pedestrian mouths and the flight opening are sealed by explicit doors in the assembled example; individual component cards keep their original editable ports. The [interiors](naboo/theed-palace/interiors/README.md) and [palace furniture](../props/theed-palace/README.md) can be built without constructing the entire palace.

## Venator

The [Venator interior](venator/README.md) connects the dorsal and lateral hangars, service rooms and the lift landings beneath the upper bridge. The three exterior-facing rooms are available in their own Models cards and mount into the refit hull in close previews.

## Invisible Hand

[General’s Quarters](invisible-hand/generals-quarters/README.md) is the flagship’s observation room, not the command bridge. Its panoramic hull, [observation deck kit](invisible-hand/kit/README.md), rear Levels connection and [furnishings](../props/invisible-hand/README.md) are independently configurable. The room is a metre-space interior model, not a modification of the existing ship exterior or a claim that both are automatically colocated in World.

The [Observation Route](invisible-hand/observation-route/README.md) joins the quarters to the turbolift lobby by reusable [transfer corridors](invisible-hand/transfer-corridors/README.md). The [turbolift modules](invisible-hand/turbolifts/README.md) can be built and configured independently.

## Death Star

The [Death Star hangar sector](death-star/README.md) connects the two bays, upper observation galleries, service decks and Hall 1. Each room and compatible corridor also has its own Models card.

## Jedi Temple

The [Coruscant interiors](jedi-temple/README.md) include the connected temple and separately adjustable rooms, galleries, corridors and lift.

## Mustafar

[Mustafar mining complex](mustafar/README.md) connects the landing platform, droid lookout, war room, conference room, elevated collection plant, extractor and basalt bank via two river crossings. The separate [terrain](mustafar/terrain/README.md) supplies a dry contact stream and independent lava probes. The combined site lives in **Locations**, outside the Levels damage projection; its standalone architectural modules are ordinary **Levels** cards.

## Local damage review

All **Levels** cards here use the pack's optional [interior projection](shared/fracture.ts).
In Models, enter **Flight mode** and **Enable damage**. Both standalone modules
and their connected layouts use the same metre-scale response; adding another
wing does not enlarge a local mark. The projection reads provider finish
dictionaries, not room names, displayed colour or a hand-painted damage mask.
A local owner containing both a frame and a pane gets separate hit responses,
without changing the original draws or material slots.

Enclosure stock remains backed, including decks, soffits and returns beside
windows. Brittle panes can open; existing doorways stay open. This is a
disposable visual preview, not an edit to the signed asset, its collision
data or the layout graph. The installed spacecraft and independent props
retain their separate capabilities. See the [overlook and substrate probes](../../../tests/integration/assets/level-interior-fracture.test.ts).

### Inspection budgets

The [local editable window](../../../packages/asset-runtime/damage/windows.ts)
is limited to **300,000 triangles and 1,000,000 vertices**. It operates on
the displayed model without changing its geometry detail or HD setting.
Theed Palace, Jedi Temple and Invisible Hand exceed one such window at Near;
their independent anchored finishes opt into two immutable source spans.
An edit selects the whole affected draws, including matching pieces across
the span boundary. Distant native meshes stay installed. A custom build or
crowded local revision can still hit a budget: select Mid or Far explicitly
or reset accumulated edits. This is not a way around structural support.

Run `npx vitest run tests/integration/assets/level-interior-fracture.test.ts`
for native adjacent recesses, window panes, open thresholds and two local
edits per large layout. The separate [opt-in audit](../../../tests/integration/assets/level-interior-fracture-sweep.ts)
opens all 267 presets at Near, Mid and Far and exercises all 94 cards.
