# Yablokova public turning loop, island, and boarding edge

The intact MapToGame axis `13014616` enters and leaves the existing public
street. The original island `2296069` and footway `1793104` are already
modeled; this change adds surrounding asphalt and both source pedestrian
crossings `731967` and `4945797`, without new streets or erasing either
walkable island or the linked footway `6013005`. Geometry is partitioned
on the existing 96 m grid and doesn't overlap the existing arterial surface
or mapped lawn. See the deterministic recipe in `compile-transit.py --check`.

The public paved boarding edge is visible from both recent and archival 360
frames. Its curb and asphalt widths are approximate, reconstructed against
the known silhouette of shelter `6984818400`, not a survey of elevations.
The shelter owns its own footprint, roof and internals; this pass only places
the public surface around it. Small archival pole positions are approximate;
no legible sign text or unknown utilities are invented. No sources, image
files, vehicles or people are included.
