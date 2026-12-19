# Imperial command bridge

Open **Model library → Star Wars → Imperial Star Destroyer** and use
**Camera locations → Imperial bridge · outside**. The box under the central
antenna has one projecting window band, not two bridges. **Imperial command
head** shows its position between the sensor spheres.

![Single bridge beneath the antenna, in the existing command head](command-head-mounted.jpg)

![The compact metal casing and tinted panes in the native Models viewer](command-bridge-mounted.jpg)

## Fit and source stock

One mounted occurrence (prefix `imperialBridge.`) instantiates the same
[surveyed procedural builder](../../../levels/venator/replacement-bridge/index.ts)
as the standalone Venator command room. It keeps the original panels,
instruments, seats, holotable, and seeded finishes. The source credit and
license are in the [builder attribution](../../../levels/venator/replacement-bridge/ATTRIBUTION.md).
The source GLB and texture images are not distributed.

At the standard 1,600 m length, the cut in the central recessed hull plate
occupies 18.0 m in width and only 4.60 m in height. A short curved skirt below
the real apron and flat caps above and below the room form a compact casing.
They terminate exactly against the original plate. There are no tall funnel
faces or opaque fake panes behind the real glass. The two overhead service
trunks are capped 13 cm behind the host's outer plane at their widest point;
the standalone room and aft service positions remain unchanged. The nine panes, lining and
deck are placed together by one Y half-turn and the same uniform scale as the
ship. The old archived World pin and both ventral MB2 hangars are independent
of the bridge fitting.

## Views and limits

**Imperial bridge · inside** looks along the centre walkway into the operator
pits. **Imperial bridge · through the glass** looks out from the actual forward
sill: the small triangle against the stars is the ship's physical prow.
**Imperial bridge · holotable** shows the aft compartment.

![Interior and operating stations under the original canopy](command-bridge-interior.jpg)

![Through the glass: the real bow visible beyond the sill](command-bridge-through-glass.jpg)

Near and Mid build the complete room. Far keeps the same surveyed outer glazing,
casing and silhouette but omits the room and its three inspection positions.
The donor's polished finish remains ordinary procedural PBR aboard the ship;
it does not attach the standalone viewer's floor mirror at the wrong altitude.
Silent running extinguishes the room lights without changing its layout.
The cameras above are inspection viewpoints, not gameplay spawns, boarding
or docking connections.

The screenshots are native Babylon HD captures from the Windows Models route.
[Geometry checks](../../../../../tests/integration/assets/imperial-command-bridge.test.ts)
verify all three distance LODs, the restored flat fascia above and below the
viewport, the actual pressure-glass hits and forward view to the hull, the
interior floor, the original donor's unchanged UV and shape after mounting,
and the archived ship. The [browser check](../../../../../tests/browser/imperial-command-bridge.spec.ts)
opens the real ship and records both exterior and interior viewpoints.
