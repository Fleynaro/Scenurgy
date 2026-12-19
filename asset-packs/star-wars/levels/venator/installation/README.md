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

### Permanent starboard waist hangar

The default **Republic fleet** model and the space-sim Venator now carry the
same procedural side hangar. The entrance is in the side of the notch beneath
the command island, between the forward shoulder and flared aft wing. It is
not the red dorsal shutter. The opposite flank keeps its shallow service recess.

In **Models → Venator-class Star Destroyer → Camera locations**, select
**Starboard hangar · hull context**, **Starboard hangar approach**, or
**Starboard hangar · inside**. No preset or Interiors toggle is necessary.
All three cameras are fitted to the same scaled opening as the room itself.
The transparent atmosphere sheet is visible but excluded from solid contact.
Near, Mid and Far keep the deck at the same depth and progressively omit
small fittings (4,966 / 3,624 / 720 room triangles; 13 / 12 / 9 material draws); there is no second false wall behind the entrance.

![Side entrance below the command island](side-hangar-context.jpg)
![View through the waist opening](side-hangar-approach.jpg)
![View from the fitted landing deck out into space](side-hangar-inside.jpg)

**Generate interiors** adds the dorsal main hangar and the two detailed
command bridges on Near/Mid. These are inspection mounts, not character
boarding or traversable links to the standalone crew spine.

### Side doors in Models

In **Interact**, choose **Starboard hangar doors**. Use **Closed** or **Open**
to play the drive, or scrub its slider. The default is fully open. Unlike the
red dorsal shutters (**Main hangar doors**), four rigid bevelled plates in the
side frame move fore/aft on staggered tracks. The bright lips outline a diamond
mid-travel; the panels stow under the longitudinal shoulders when open. Each
leaf is opaque and solid, unlike the independent transparent atmosphere sheet.
For the three views below the camera stayed at **Starboard hangar approach**.

![Side doors open, with the original entrance clear](side-doors-open.jpg)
![Partly open side doors form a diamond](side-doors-part.jpg)
![Side doors closed with overlapping metal lips](side-doors-closed.jpg)

The [side-doors tests](../../../../../tests/integration/assets/venator-side-doors.test.ts)
cast through the actual triangles in the open, part-open and closed positions at
every LOD and check that reversal returns each plate to its exact starting pose.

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
bridge. The side hangar, door controls, dorsal shutter drive and pylon
envelope remain independent. Rooms keep independent picks and detach with
their respective supports. Their polished PBR materials are retained; the
standalone planar reflection pass is not used in the carrier projection.

At the default dimensions with interiors, the Windows Babylon model used
141,262 triangles and 123 draws (Near), 77,844 / 88 (Mid). Far stayed 5,768
triangles and 38 draws, with its permanent starboard bay and exterior heads.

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
