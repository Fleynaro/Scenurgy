# Local player controls

[Browser client](../README.md) · [World editor](../generation/README.md)

These adapters consume already available physical or visual evidence.
They do not choose scene content, authorize world generation or load a
saved world from a URL. Scene entry, import and world generation belong
to the map editor.

[Walking input](walking-input.ts) samples held keyboard and pointer
actions in an existing viewport. It clears on focus loss or retirement
and supplies an observer-relative intent without moving a body.
[Grounded view](grounded-view.ts) installs a capsule over independently
validated solids and advances it under native contacts using the
[traversal controller](../physics/traversal/README.md). The projected
camera and a bookmark are consequences of an accepted pose, not a
source of collision or placement evidence. An unavailable physical scope
must not be marked as walkable.

[Flight expansion](flight-mode.ts) can lend an existing canvas its
full-screen layout. It returns focus and the former camera on exit.
The [shared flight renderer](../rendering/flight/README.md) also powers
the generation editor's streaming observer; that observer does not
simulate collisions. [Sight](perception/README.md) is a separate,
explicitly requested optical reading with its own cancellation fence.

[Walking input browser tests](../../../tests/browser/walking-input.spec.ts)
exercise the isolated sampler. Native contact and camera tests are linked
from their respective modules.
