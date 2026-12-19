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

### Two permanent waist hangars

The default **Republic fleet** model and the space-sim Venator carry two copies
of the procedural side room beneath the command island, between the forward
shoulder and flared aft wing. The entrances are separate from the red dorsal
shutters. Each room replaces its old shallow recess, leaving a continuous
flight opening into a full 74 m room in reference hull units.

In **Models → Venator-class Star Destroyer → Camera locations**, choose
**Port hangar** or **Starboard hangar** by **inside**, **approach**, or **hull context**.
No preset or Interiors toggle is necessary. The local +Z gate rotates outward
by −90° for port and +90° for starboard. Both transforms preserve right-handed
geometry and leave markings readable; the carrier's width scales local hangar
depth, not its cross section. Wall shapes, UVs and index buffers are shared,
while picks, poses and damage supports are separate. Each transparent atmosphere
sheet is excluded from solid contact. Near, Mid and Far keep the deck at the
same depth (4,966 / 3,624 / 720 triangles and 13 / 12 / 9 material draws per
room). The centre load-bearing span remains solid between the two crew walls.
In the measured default ship packet, both bays and their doors together bring
the complete model to 51,874 / 19,912 / 6,586 triangles in 107 / 72 / 51 draws.
These are builder counts, not frame-rate or device capability claims.

![Side entrance below the command island](side-hangar-context.jpg)
![View through the waist opening](side-hangar-approach.jpg)
![View from the fitted landing deck out into space](side-hangar-inside.jpg)
![Port-side doorway in the side armour under the command island](port-hangar-context.jpg)
![View from the port landing apron through its fitted field](port-hangar-inside.jpg)

**Generate interiors** adds the dorsal main hangar and the two detailed
command bridges on Near/Mid. These are inspection mounts, not character
boarding or traversable links to the standalone crew spine.

### Side doors in Models

In **Interact**, choose **Port hangar doors** or **Starboard hangar doors**.
Use **Closed** or **Open** to play only that side's drive, or scrub its slider.
The default is fully open on both sides. Unlike the
red dorsal shutters (**Main hangar doors**), four rigid bevelled plates in the
side frame move fore/aft on staggered tracks. The bright lips outline a diamond
mid-travel; the panels stow under the longitudinal shoulders when open. Each
leaf is opaque and solid, unlike its own transparent atmosphere sheet. Moving
either side keeps the other side and the main shutters stationary.

![Side doors open, with the original entrance clear](side-doors-open.jpg)
![Partly open side doors form a diamond](side-doors-part.jpg)
![Side doors closed with overlapping metal lips](side-doors-closed.jpg)
![Port door partly open; the blue atmosphere seal is not a moving leaf](port-hangar-diamond.jpg)

[Bilateral geometry and motion tests](../../../../../tests/integration/assets/venator-port-hangar.test.ts)
cast through the actual membranes, clearances and leaves in the open, part-open
and closed positions at every LOD. The [Models check](../../../../../tests/browser/venator-port-hangar.spec.ts)
operates both independently in the browser; it also captures the review views.

### Two surveyed command bridges

Select **Republic flight deck** or turn on **Parameters → Generate interiors**.
In **Camera locations** choose **Twin command towers · exterior**, **Port bridge**,
**Starboard bridge**, or the two **bow view** cameras. The latter stand behind
real glazing, looking along the foredeck. At Far, or with the option off, the
ship retains its compact exterior heads instead of transparent holes or rooms.

The common [standalone room](../replacement-bridge/README.md) is built once
per detail tier. [Both mounts](../../../spacecraft/ships/venator/mounts.ts)
rotate it 180° about Y so both front visors face +Z without mirroring the
equipment. The reference origins in the finished upper pods are
`(±24,159.88,−150.98)` in 1,000 m hull coordinates. Local stretches of
`(1.50,1.45,1.00)` use the available width and preserve the pits; bridge
height stretches above the same 44 m base as the towers. The new port is not
on the tower shaft beneath the upper head.

[Outer metal collars](../../../spacecraft/ships/venator/pod-bridge.ts) replace
the old bow panel and both short side segments of each head. The four returns
use the true fore and flank outlines of the room: nine panes face fore and
three on each flank. Nothing renders a second opaque visor inside the
bridge. The side hangars, door controls, dorsal shutter drive and pylon
envelope remain independent. Rooms keep independent picks and detach with
their respective supports. Their polished PBR materials are retained; the
standalone planar reflection pass is not used in the carrier projection.

The captures below document the tower installation before the bilateral
side-hangar retrofit. The statistics shown by Models are for the complete
current assembly; [the port test above](../../../../../tests/integration/assets/venator-port-hangar.test.ts)
isolates the repeatable per-room geometry and clearances.

![Towers with both fitted forward belts](twin-command-towers.jpg)
![Foredeck below the command island](twin-command-towers-context.jpg)
![View from the central walkway of the left tower](twin-port-interior.jpg)
![View from the central walkway of the right tower](twin-starboard-interior.jpg)
![Looking ahead through the left visor](twin-port-bow.jpg)
![Looking ahead through the right visor](twin-starboard-bow.jpg)

[Geometry checks](../../../../../tests/integration/assets/venator-paired-bridge.test.ts)
measure the real aft throat, all side and forward panes, and the two bow
cameras against mounted triangle streams. The
[Models browser checks](../../../../../tests/browser/venator.spec.ts)
also capture the viewpoints and require that the camera options appear
only when the corresponding rooms are generated.
