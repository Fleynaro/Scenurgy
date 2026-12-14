# Venator · Crew compartments

[Connected Decks](../layout/README.md) · [Passages](../passages/README.md) · [Independent builders](index.ts)

Each card has one genuine rear opening at `[0, 0, -length/2]`, normal −Z. The shared shell closes the other three sides. When installed on opposite sides of the trunk, the entire module rotates, including local part poses, its physical soup and the Levels interface. No actors or free-standing vehicles are spawned.

| Standalone builder                             | Purpose                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| [Briefing Room](briefing/README.md)            | Glazed meeting room, table, seating and displays                   |
| [Shipboard Relay Hall](relay-hall/README.md)   | Multi-band vertical service core and peripheral panels             |
| [Escape Pod Gallery](escape-gallery/README.md) | Sealed, paired radial bay collars                                  |
| [Crew Companionway](companionway/README.md)    | Stair and guarded service landing, **not** the route to the bridge |

Shared dimensions default to width 16 m, length 20 m and clear height 6.5 m. Controls, local axes, coatings, construction semantics and reduced-detail strategy inherit the [passage domain](../passages/README.md#fields). [The range table](../passages/controls.ts) defines all increments and defaults. Each builder can be imported via `@scenurgy/star-wars-pack/levels/venator/rooms`; controls are edits on the same geometry, not a choice of static meshes.

## Inspection

The [render protocol](../layout/README.md#inspection) applies to every picture. Base preset triangle / material batch / resident geometry+map bytes on desktop:

| Model      | LOD 0                | LOD 1                | LOD 2                |
| ---------- | -------------------- | -------------------- | -------------------- |
| Briefing   | 5,432 / 16 / 454,320 | 4,008 / 16 / 302,416 | 3,142 / 15 / 188,580 |
| Relay      | 6,114 / 13 / 491,564 | 3,674 / 13 / 266,684 | 2,726 / 12 / 154,500 |
| Evacuation | 9,192 / 15 / 739,056 | 6,716 / 15 / 507,944 | 4,928 / 14 / 297,408 |
| Stairs     | 4,570 / 15 / 400,252 | 2,798 / 15 / 218,452 | 1,634 / 13 / 96,492  |
