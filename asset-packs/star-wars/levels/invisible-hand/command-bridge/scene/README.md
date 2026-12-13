# Invisible Hand · Forward Command Bridge

[Ship interiors](../../README.md) · [Bridge shell](../README.md) · [Standalone fittings](../../../../props/invisible-hand/command-bridge-fittings/README.md)

Open **Models → Star Wars → Levels → Invisible Hand · Forward Command Bridge**, or
`/models.html?model=star-wars%2Finvisible-hand-command-bridge`.

This is the forward room where the Jedi confront General Grievous, not the observation room used for
the earlier duel. See Lucasfilm's [film excerpt](https://www.starwars.com/video/grievous-meets-anakin)
and [set construction gallery](https://www.starwars.com/revenge-of-the-sith-behind-the-scenes).
Architectural dimensions and desk placements are adjustable interpretations of the references.

![Babylon.js render looking forward through the bridge visor](forward.jpg)

[Operator stations](stations.jpg) · [Closed aft bulkhead](aft.jpg) · [Modular cutaway with corridor](survey.jpg)

## Presets and parameters

- **Episode III · Crew stations.** Slanted viewports, angular banks, green screens and the raised
  silhouette of the command chair.
- **Ship survey · Open access.** Exposes the modular layout and the real join with a transfer corridor.
- **Cold bridge · Sealed aft door.** Uses the physical closed door, fewer banks and near-dark screens.

`buildCommandBridgeScene(lod, edits)` accepts independent `shell`, `layout`, `console`, `terminal`,
`seat`, `chair`, `pendant`, `terminals`, `wingWidth`, `wingTurn` and `approach` controls. See each component for its low-level
dimensions and optical controls. The layout controls set side-bank count, aisle width, inward/outward
toe angle, distance from the aft entrance, and station offset between the centre aisle and each wall.
The independently built console wings are joined on opposed rail ports. Set their turn to zero
to remove them. The chair, ceiling displays and auxiliary floor terminals can also be disabled.

When requested, an existing transfer module fits the native aft port. A sealed opening cannot publish
a passage, and a fitted corridor is not claimed to reach any other room. Station placement checks real
floor/ceiling contact and rejects overlapping footprints or loss of minimum headroom. Inspection can
hide roof and glass surfaces without changing the construction or its collision data. Emissive strips
and displays are PBR materials; the model does not attach dynamic Babylon lights to each switch.
