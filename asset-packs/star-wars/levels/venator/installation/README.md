# Venator exterior installation

[Venator levels](../README.md)

Ship-display projection mates independently built architectural modules to
measured exterior datums. It does not replace the exact local collision data
used by the standalone walkable interior. The pose is absolute in ship metres;
positive local-axis factors are applied before rotation and translation.
Normals use the inverse transpose, while local UVs, pigments, and triangle
ownership retain their original witnesses.

The [paired shutter drive](shutters.ts) references only the physical leaf,
rolling panel and rib owners of the inspection hull. It is present even
when the flight rooms are omitted. The mounted forebay is built without
its standalone shutters so the two builders do not cover the same slot.
See [the ship guide and live motion frames](../../../spacecraft/ships/venator/README.md#main-hangar-doors-in-models)
and the [three-LOD pose tests](../../../../../tests/integration/assets/venator-mechanisms.test.ts).
