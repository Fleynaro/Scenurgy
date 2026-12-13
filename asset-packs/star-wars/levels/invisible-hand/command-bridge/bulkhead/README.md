# Invisible Hand · Aft bulkhead

[Command bridge](../README.md) · [Shared controls](../README.md#parameter-reference) · [Fabrication](index.ts) · [Visor mate](../visor/README.md)

![Open crew transfer, sealed pressure door and wider vaulted transfer with extra service runs](presets.jpg)

Open `/models.html?model=star-wars%2Finvisible-hand-bridge-shell-bulkhead` or use `buildBridgeShellPart("bulkhead", lod, edits)` from the [public module](../index.ts). This is a termination plate with integral service yokes and a static optional shutter, not another complete room.

## Babylon HD inspection

![Bridge transfer bulkhead](../../../review/hand-bridge-shell-bulkhead.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

## Components and controls

The [parameter table](../README.md#parameter-reference) defines units, bounds, grid and defaults. The 29 controls are all **Passage** and **Services** choices, plus `width`, `depth`, `height`, `flaring`, `taper`, `belt`, `sill`, `paint`, `iron`, `lightMetal`, `light`, `signal`, `glow`, `bounce`, `wear`, `roughness`, `seed` and `lod`. The paired V-shaped supports and vent housings face +Z. Their normalised horizontal coordinates occupy the area **outside** the jamb margin. Projected lamp bars follow the sloped yoke faces. The exposed conduits and valve slats are individually addressable, with opaque surfaces even where an indicator emits.

The plate follows the visor’s exact folded side return at Z = −depth/2. The `star-wars:bridgeShell.bulkhead` plug is at the lintel centre, above the passage, not suspended in the hole. The wall is built **around** the [Levels contour](../../../../../levels/shell/section.ts); no rectangular collider crosses an open arch. The bearing of `room.door.socket` is −π/2 and the centre sill is at Y = 0. Setting `sealed` fills each pair of contour stations with a solid chord and removes the passage. The hub, split leaf, track, locking dogs and small fasteners are optical relief over that static backing. Changing `locks` only affects a closed gate. There is no animated transition or operational interlock.

![Open aperture in the installed room, before attaching a corridor](entry.jpg)

## Evidence

Default near/mid/far: **1,274 / 986 / 522** triangles, 7 draws per level, 151,132 / 84,124 / 28,380 mesh bytes, 116 / 92 / 52 parts, 254 invariant contact triangles. Near includes feed returns, cuffs and lamps; mid retains vents and service pipes; far retains the portal, sloped yokes and structural wing. A closed iris uses 48/32/16 segments. See the [shared test and render procedure](../README.md#cost-and-evidence).

The three LOD0 sheet views use (3.6, 3.2, 7) → (0, 2.5, −8), 0.91; (2.2, 2.87, 3) → (0, 2.47, −8.9), 0.84; and (4.6, 3.05, 10.8) → (0, 2.55, −8.9), 0.91. Installed entry looking up the ramp: (0.64, 1.03, 4.5) → (−0.2, 0.38, −2.7), 0.91. These use studio lighting, no sky, distances in metres and FOV in radians.
